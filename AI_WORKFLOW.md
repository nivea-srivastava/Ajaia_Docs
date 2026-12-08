# AI-Native Workflow Note — Ajaia Docs

## 1. AI Tools Used
- **Antigravity AI Coding Agent (Gemini):** Used as a pair-programming and architecture assistant across planning, SQL migration authoring, Next.js App Router implementation, Tiptap integration, Vitest/React Testing Library test authoring, and documentation.

---

## 2. Where AI Materially Sped Up My Work
1. **Upfront Architecture & Schema Planning:** Rapidly structured the modular monolith boundaries, normalized PostgreSQL schema (`profiles`, `documents`, `document_shares`), and non-recursive `SECURITY DEFINER` RLS helper design before writing code.
2. **Boilerplate & UI Primitives:** Accelerated scaffolding of Next.js App Router pages, Zod validation schemas, accessible shadcn-style UI primitives (`Dialog`, `ConfirmDialog`, `Toaster`, loading skeletons), and responsive Dashboard/Editor layouts.
3. **Test Suite Coverage:** Helped quickly build 41 automated tests (35 unit/component tests + 6 live Supabase PostgreSQL RLS integration tests) covering auth validation, optimistic concurrency, XSS-safe Markdown import, and role isolation.

---

## 3. What AI-Generated Output I Changed or Rejected
Rather than accepting generated code blindly, several issues were caught, modified, or rejected during review and testing:

1. **Rejected Naive `middleware.ts` & Default Next.js 16 Caching:**
   - `create-next-app` installed Next.js `16.5.1`, which deprecated `middleware.ts` in favor of `src/proxy.ts` and turned on `cacheComponents: true`. Inspecting the installed Next.js 16 docs and build output showed `/dashboard` was statically prerendered when `.env.local` was missing. I switched to `src/proxy.ts`, removed `cacheComponents`, and added `export const dynamic = "force-dynamic"` on auth-gated pages.
2. **Hardened RLS Helper Signatures:**
   - Rejected passing client-supplied `p_user_id` parameters into `SECURITY DEFINER` SQL functions. Changed all helpers (`is_document_owner`, `has_document_access`, `can_view_profile`) to derive `auth.uid()` internally, locked `SET search_path = public, pg_temp`, and restricted `EXECUTE` grants from `PUBLIC` and `anon`.
3. **Rejected UI-Only Editor Restrictions:**
   - Added a PostgreSQL `BEFORE UPDATE` trigger (`trg_documents_before_update`) so non-owner editors are blocked at the database layer from renaming `title` or altering `owner_id`, even if someone calls PostgREST directly.
4. **Fixed Supabase v2.120 TypeScript `never` Resolution:**
   - Initial `interface`-based table types caused PostgREST queries to resolve to `never`. Replaced them with `type` aliases and `__InternalSupabase: { PostgrestVersion: "12" }` for strict end-to-end typing with zero `any` casts.
5. **Fixed Subtle Editor & Concurrency Bugs:**
   - Removed duplicate `Underline` registration after verifying Tiptap v3 `StarterKit` already bundles `Underline` and `UndoRedo`.
   - Fixed an `Escape`-key blur bug where canceling an inline title edit still committed the rename on blur.
   - Fixed a potential data-loss bug where renaming a document cleared queued body edits in `useAutosave`; added `syncVersion()` and flushed pending edits prior to rename.
   - Replaced `useEffect` state resets in dialogs and self-referential `useCallback` recursion in `useAutosave` to satisfy React 19 Compiler ESLint rules.
6. **Fixed Windows Node.js `undici` Connect Timeout:**
   - Diagnosed `TypeError: fetch failed` (`UND_ERR_CONNECT_TIMEOUT`) on local Windows Node.js 26 `fetch` against Supabase Auth and added a lightweight `node:https` server transport (`src/lib/supabase/server-fetch.ts`) for reliable SSR/Server Action connectivity.

---

## 4. How I Verified Correctness, UX Quality, and Reliability
- **Static & Build Verification:** Ran `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`eslint`), and `npm run build` (`next build`) after every milestone — all passing with 0 errors.
- **Automated Unit & Component Tests:** Verified 35 Vitest + React Testing Library tests covering auth schemas, SQL security invariants, service authorization, `useAutosave` debouncing/queueing/`409` conflicts, Tiptap formatting & viewer read-only UI, Dashboard filtering/dialogs, and `.txt`/`.md` validation + XSS neutralization.
- **Live Database RLS Verification:** Executed all 6 live Supabase integration tests (`tests/integration/supabase-rls.test.ts`) against a real hosted Supabase PostgreSQL instance, verifying anonymous isolation, private document isolation, exact-email owner lookup, viewer write blocking, editor content-only updates with atomic version increments, and access revocation (`41/41` tests passing).
- **Manual End-to-End Flow Verification:** Tested signup, login, document creation, inline rename, rich-text formatting persistence across refresh, file import validation, and multi-user sharing flows in the browser.
