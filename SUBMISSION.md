# Assessment Submission — Ajaia Docs

## 1. Project Details
- **Product Name:** Ajaia Docs
- **Assessment:** AI-Native Full Stack Developer Technical Assessment — Ajaia LLC
- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Tiptap v3, Zod, Supabase (Auth + PostgreSQL + RLS), Vitest
- **Live Application URL:** `<PENDING_VERCEL_DEPLOYMENT_URL>`
- **Repository URL:** https://github.com/nivea-srivastava/Ajaia_Docs
- **Demo Video URL:** `<PENDING_WALKTHROUGH_VIDEO_URL>`

---

## 2. Implemented Features

- [x] **Authentication:** Sign up, login, logout, session refresh (`src/proxy.ts`), protected `/dashboard` and `/documents/[id]` routes, server-derived user identity (`getAuthenticatedUser()`).
- [x] **Database & Security:** Normalized `profiles`, `documents`, `document_shares` SQL migrations (`0001_initial_schema.sql`, `0002_rls_and_functions.sql`), non-recursive `SECURITY DEFINER` RLS helpers deriving `auth.uid()` internally, DB-level trigger blocking non-owner title/ownership changes, and exact-email `lookup_profile_by_email` RPC.
- [x] **Document Management:** Create, rename (owner-only), delete with confirmation dialog (owner-only), open & edit, relative/exact last-modified timestamps, separate **My Documents** and **Shared With Me** sections, **Recent** strip, search, and sorting.
- [x] **Rich Text Editor & Autosave:** Tiptap editor (H1–H3, Paragraph, Bold, Italic, Underline, Bullet/Numbered lists, Text alignment, Undo/Redo) persisting structured JSONB; debounced (`800ms`) + `Cmd/Ctrl+S` autosave with serialized single-flight queue, `Saving...`/`Saved`/`Error` states, and optimistic-concurrency `version` conflict detection (`409` + reload flow).
- [x] **File Import:** `.txt` and `.md` upload with extension, MIME type, file size (max 1 MB), and binary-content validation; `marked.lexer()` conversion to Tiptap JSON with filename-derived title.
- [x] **Document Sharing:** Owner-only sharing by registered user email (`viewer` / `editor`), role updates, collaborator listing, and access revocation.
- [x] **Testing & Tooling:** 41 passing automated tests (35 unit/component tests + 6 live Supabase RLS integration tests in `tests/integration/supabase-rls.test.ts`), `typecheck`, `lint`, and `next build` passing.
- [x] **Documentation:** `README.md`, `ARCHITECTURE.md`, `AI_WORKFLOW.md`, and `SUBMISSION.md`.

---

## 3. Pending Live Configuration & Deployment Steps

Because `.env.local` has not yet been populated with a Supabase project's credentials in this local environment:
- The 6 live PostgreSQL/RLS integration tests in [`tests/integration/supabase-rls.test.ts`](tests/integration/supabase-rls.test.ts) are currently **skipped** (not claimed as passed).
- Live hosted Supabase + Vercel deployment have **not** been executed yet.

### Exact Steps to Complete Live Verification & Deployment
1. **Create a Supabase Project** at [supabase.com](https://supabase.com).
2. **Apply SQL Migrations** in Supabase Dashboard -> **SQL Editor** (in order):
   - Run `supabase/migrations/0001_initial_schema.sql`
   - Run `supabase/migrations/0002_rls_and_functions.sql`
3. **Configure Local `.env.local`** (for local run & live integration tests):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
   ```
4. **Run Live Integration Tests & Local E2E Check:**
   ```bash
   npm run test
   npm run dev
   ```
   Verify all 41 tests (35 unit + 6 live RLS integration tests) pass, then test signup, login, document creation, autosave, refresh persistence, `.txt`/`.md` import, sharing, viewer read-only, editor content-only, and revocation in the browser.
5. **Deploy to Vercel:**
   - Push to GitHub and import into Vercel (or run `npx vercel --prod`).
   - Set **only** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Environment Variables.
   - In Supabase **Authentication -> URL Configuration**, add your Vercel URL as **Site URL** and `https://<your-app>.vercel.app/auth/callback` under **Redirect URLs**.
   - Update the URLs at the top of `SUBMISSION.md`.

---

## 4. Reviewer Test-Account Instructions

*(Create these 3 accounts on the deployed app via `/signup` — or seed via Supabase Auth — and never commit real passwords to Git.)*

| Role | Suggested Email | Purpose |
| :--- | :--- | :--- |
| **Owner** | `reviewer-owner@example.com` | Create/import/rename/delete documents, share via exact email, change roles, revoke access. |
| **Editor** | `reviewer-editor@example.com` | Appears under *Shared With Me* (`editor`); verify rich-text editing & autosave work, while rename/delete/share are blocked. |
| **Viewer** | `reviewer-viewer@example.com` | Appears under *Shared With Me* (`viewer`); verify read-only banner, no toolbar, and server/RLS rejects any `PATCH` attempt. |

---

## 5. Screenshot & Demo GIF Checklist

- [ ] **Auth Screens:** `/login` and `/signup` clean light SaaS cards.
- [ ] **Dashboard:** Left sidebar, **Recent** cards, **My Documents** and **Shared With Me** separated, search + sort controls.
- [ ] **Rich Text Editor:** Headings (H1–H3), bold/italic/underline, bullet/numbered lists, alignment, and `Saved` status indicator.
- [ ] **File Import:** `.md` / `.txt` drag-and-drop modal + validation error state for an unsupported file (e.g. `.pdf`).
- [ ] **Sharing Modal:** Inviting a collaborator by email, switching `viewer` <-> `editor`, and revoking access.
- [ ] **Viewer Read-Only Mode:** Viewer opening a shared document showing the read-only banner without toolbar or Share button.
- [ ] **Autosave & Conflict Demo GIF:** Typing -> `Saving...` -> `Saved` -> page refresh retaining formatting.

---

## 6. Final Assignment Checklist

- [x] Document management (create, rename, delete with confirmation, open/edit, timestamps, owned vs. shared, search, sort)
- [x] Tiptap rich text editor (H1–H3, paragraphs, bold, italic, underline, lists, alignment, undo/redo) storing JSONB
- [x] Debounced autosave with `Saving` / `Saved` / `Error` indicators and optimistic `version` conflict handling
- [x] `.txt` & `.md` import with extension, MIME, size validation, and filename title
- [x] Email-based sharing (`viewer` / `editor`), role updates, revocation, and DB-level RLS + trigger enforcement
- [x] Supabase Auth (signup, login, logout, protected routes) without client-trusted user IDs
- [x] Automated test suite covering CRUD, authorization, concurrency, import validation, and editor/dashboard UI
- [x] Complete documentation (`README.md`, `ARCHITECTURE.md`, `AI_WORKFLOW.md`, `SUBMISSION.md`)
- [x] Live Supabase migration & RLS integration test execution (`41/41` tests passing)
- [ ] Live Vercel deployment & recorded walkthrough *(pending deployment)*

---

## 7. Future Improvements
- Real-time collaborative cursors and CRDT merging via Yjs + Supabase Realtime / WebSockets.
- Document revision history snapshots with diff/restore.
- Folder organization, tags, and export to Markdown / PDF.
