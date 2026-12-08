# Architecture Note — Ajaia Docs

## 0. What I Prioritized & Why (Timebox Tradeoffs)

Within the 4–6 hour assessment timebox, I prioritized **depth and production reliability** in five core areas rather than shallow coverage of every Google Docs feature:

1. **Real Authentication & Database-Level Authorization (Bonus Stretch: Role-Based Sharing):** Instead of mocked auth or UI-only checks, all access control (`owner`, `editor`, `viewer`) is enforced in PostgreSQL via non-recursive `SECURITY DEFINER` RLS policies and a `BEFORE UPDATE` trigger restricting editors to content-only updates.
2. **Structured JSON Persistence & Optimistic-Concurrency Autosave:** Tiptap JSONB persistence paired with a debounced single-flight save queue and atomic `version` checking (`WHERE id = $1 AND version = $2`) prevents out-of-order overwrites and surfaces `409 Conflict` reloads cleanly.
3. **Safe File Import:** Client-side validation (extension, MIME, 1 MB cap, binary null-byte check) and `marked` AST-to-Tiptap JSON conversion ensure `.txt` and `.md` uploads become clean editable documents without raw HTML/XSS injection.
4. **Deliberate Scope Cuts:** Intentionally deferred real-time multi-cursor CRDTs (Yjs/WebSockets), comment threads, full revision history diffs, and `.docx`/`.pdf` parsing to keep the core product rock-solid, tested, and deployable.

---

## 1. System Architecture

Ajaia Docs uses a **modular monolithic architecture** built on Next.js 16 (App Router) and Supabase:

```text
Browser (React 19 + Tiptap Editor + useAutosave)
  ├── Server Actions (Auth, Create, Rename, Delete, Share, Revoke)
  ├── Route Handlers (PATCH/GET /api/documents/[id], /api/health, /auth/*)
  └── Next.js Proxy (src/proxy.ts -> session refresh + route redirects)
          │
          ▼
Service Layer (src/services/documents/, src/services/sharing/)
  ├── Zod input validation (src/lib/validations/)
  └── Supabase SSR Client (@supabase/ssr, user JWT session only)
          │
          ▼
Supabase PostgreSQL + Auth + RLS + Triggers
```

### Module Boundaries
- **Authentication (`src/app/(auth)/`, `src/app/auth/`, `src/lib/supabase/proxy.ts`, `src/proxy.ts`)**
  - Handles signup, login, logout, OAuth/email code exchange (`/auth/callback`), and cookie-based session refresh.
- **Documents Service (`src/services/documents/document-service.ts`)**
  - Encapsulates document listing (owned vs. shared separately), fetching with role derivation, creation, owner-only renaming/deletion, and versioned content updates.
- **Sharing Service (`src/services/sharing/sharing-service.ts`)**
  - Encapsulates owner-only collaborator listing, exact-email user lookup, share upsert (`viewer`/`editor`), role updates, and access revocation.
- **Editor & Autosave (`src/components/editor/`, `src/hooks/use-autosave.ts`)**
  - Manages Tiptap JSON state, formatting toolbar, read-only enforcement for viewers, debounced autosave, single-flight save queue, and version-conflict recovery.
- **File Import (`src/lib/validations/import.ts`, `src/lib/utils/file-import.ts`)**
  - Validates `.txt` and `.md` files client-side and parses Markdown via `marked.lexer()` into sanitized Tiptap JSON nodes.

---

## 2. Database Schema

Defined in [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql):

### `public.profiles`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` |
| `email` | `text` | `NOT NULL UNIQUE` |
| `full_name` | `text` | Nullable |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

- Indexed on `(lower(email))`.
- Automatically populated on signup via `on_auth_user_created` (`AFTER INSERT ON auth.users`).

### `public.documents`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `title` | `text` | `NOT NULL DEFAULT 'Untitled Document'`, trimmed length 1–255 |
| `content` | `jsonb` | `NOT NULL`, validated as JSON object containing `'type'` |
| `owner_id` | `uuid` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` |
| `version` | `integer` | `NOT NULL DEFAULT 1`, `CHECK (version >= 1)` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

- Indexed on `(owner_id, updated_at DESC)` and `(updated_at DESC)`.

### `public.document_shares`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `document_id` | `uuid` | `NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE` |
| `shared_with` | `uuid` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` |
| `permission` | `text` | `NOT NULL CHECK (permission IN ('viewer', 'editor'))` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

- `UNIQUE (document_id, shared_with)` prevents duplicate sharing rows.
- Indexed on `(shared_with, document_id)` and `(document_id)`.

---

## 3. Authentication & Route Protection

1. **Identity Source:** Supabase Auth issues HTTP-only session cookies via `@supabase/ssr`. Server Actions, Route Handlers, and Server Components always verify identity with `supabase.auth.getUser()` and never trust client-supplied user IDs.
2. **Next.js 16 Proxy (`src/proxy.ts`):** Refreshes Supabase session cookies and redirects unauthenticated requests on `/dashboard` and `/documents/*` to `/login`, while redirecting authenticated users on `/login` and `/signup` to `/dashboard`.
3. **Defense-in-Depth:** Every protected Server Component, Server Action, and API route re-checks `getAuthenticatedUser()` independently and fails closed (`401` on API routes, redirect on pages).

---

## 4. Non-Recursive RLS & Database-Level Authorization

Defined in [`supabase/migrations/0002_rls_and_functions.sql`](supabase/migrations/0002_rls_and_functions.sql):

### Avoiding RLS Recursion
Direct cross-table RLS checks (`documents` querying `document_shares` while `document_shares` queries `documents`) cause PostgreSQL infinite RLS recursion. To avoid this cleanly while keeping the schema normalized:
- `public.is_document_owner(p_document_id uuid)`
- `public.has_document_access(p_document_id uuid, p_min_permission text)`
- `public.can_view_profile(p_profile_id uuid)`

All three helpers:
- Derive the caller internally using `auth.uid()` (no user ID argument accepted from callers).
- Are declared `STABLE SECURITY DEFINER` with `SET search_path = public, pg_temp`.
- Have `EXECUTE` revoked from `PUBLIC` and `anon` and granted only to `authenticated` and `service_role`.

### Policies & Triggers
- **Documents:**
  - `SELECT`: Owner or shared (`viewer` / `editor`).
  - `INSERT`: `owner_id = auth.uid()`.
  - `UPDATE`: Owner or shared `editor`.
  - `DELETE`: Owner only (`owner_id = auth.uid()`).
  - **`trg_documents_before_update` (`BEFORE UPDATE`):** Enforces at the PostgreSQL layer that `id`, `created_at`, and `owner_id` cannot be mutated, **blocks non-owner editors from changing `title`** (`SQLSTATE 42501`), and atomically sets `NEW.version := OLD.version + 1` and `NEW.updated_at := now()`.
- **Document Shares:**
  - `SELECT`: Recipient (`shared_with = auth.uid()`) or document owner.
  - `INSERT` / `UPDATE` / `DELETE`: Document owner only (and prevents sharing with oneself).
- **Profiles:**
  - Users can view only their own profile and profiles of active document collaborators (`can_view_profile`).

---

## 5. Autosave & Optimistic Concurrency

1. **Client Single-Flight Queue (`useAutosave`):**
   - Edits are debounced (`800ms`) and stored in `queuedContentRef`.
   - If a `PATCH /api/documents/[id]` request is already in flight, new edits stay queued and flush sequentially inside a `while` loop once the in-flight request resolves with the incremented `version`. Older saves cannot overtake newer edits.
   - `beforeunload` warns the user if unsaved changes are pending.
2. **Server & DB Atomic Version Check:**
   - `PATCH /api/documents/[id]` executes `UPDATE documents SET content = ... WHERE id = $1 AND version = $2`.
   - If 0 rows are updated, the service distinguishes between `NOT_FOUND` (`404`), `FORBIDDEN` (`403` for viewers), and `CONFLICT` (`409` with `latestVersion` and `updatedAt`).
   - On `409 Conflict`, the editor locks further autosaves and prompts the user to **Reload latest**, preventing silent overwrites.

---

## 6. Sharing Model

- Collaborator lookup uses the `lookup_profile_by_email(p_document_id, p_email)` `SECURITY DEFINER` RPC, which:
  1. Verifies `auth.uid()` is authenticated and owns `p_document_id`.
  2. Performs an exact case-insensitive email match (`lower(p.email) = lower(trim(p_email))`).
  3. Never exposes the full `profiles` table for directory enumeration.
- Owners can invite registered users as `viewer` or `editor`, switch roles via `upsert`/`update`, or revoke access immediately.

---

## 7. Key Tradeoffs & Known Limitations

| Area | Decision / Tradeoff | Limitation / Future Upgrade |
| :--- | :--- | :--- |
| **Concurrency** | Optimistic locking (`version` column + single-flight queue) instead of WebSockets/CRDTs. | Simultaneous edits by two users on the same document trigger a `409` reload prompt rather than live multi-cursor merging (upgradable to Yjs + Hocuspocus). |
| **User Discovery** | Exact-email RPC lookup restricted to document owners. | Non-registered users cannot receive pending invites before signing up; no organization-wide autocomplete directory. |
| **File Import** | Client-side `.txt`/`.md` parsing via `marked.lexer()` up to 1 MB. | Images/tables in Markdown fall back cleanly to text/paragraphs; `.docx`/`.pdf` are intentionally out of scope. |
| **Versioning** | Monotonic `version` integer for concurrency control. | Full snapshot/revision history UI was intentionally excluded per MVP scope. |
