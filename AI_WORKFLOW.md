# AI Workflow & Engineering Log — Ajaia Docs

## 1. AI Tools Used
- **Antigravity AI Coding Agent (Gemini):** Used across architecture design, database schema & RLS authoring, Next.js App Router implementation, Tiptap integration, Vitest/RTL test creation, and documentation.

---

## 2. Tasks AI Assisted With
1. **System Architecture & Planning:** Designed the modular monolith layout, PostgreSQL schema, non-recursive RLS strategy, and optimistic concurrency flow before writing implementation code.
2. **Database & Security Migrations:** Generated [`0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) and [`0002_rls_and_functions.sql`](supabase/migrations/0002_rls_and_functions.sql) with `SECURITY DEFINER` helpers, `search_path` hardening, and trigger-based DB enforcement.
3. **Full-Stack Implementation:** Built Supabase SSR auth, Next.js 16 `proxy.ts`, Server Actions, `PATCH/GET /api/documents/[id]`, Tiptap editor + toolbar, `useAutosave` hook, `marked`-based `.txt`/`.md` importer, Dashboard UI, and Share modal.
4. **Testing & Verification:** Authored 7 unit test files (35 unit tests) and 1 live Supabase RLS integration test suite (6 tests), and ran `tsc --noEmit`, `eslint`, `vitest run`, `next build`, and live `next start` HTTP verification.

---

## 3. Important Changes & Engineering Decisions Caught During Review

Several subtle framework and concurrency bugs were identified and corrected through code inspection, compiler checks, and testing rather than accepted blindly:

1. **Next.js 16 Breaking Conventions (`AGENTS.md` check):**
   - `create-next-app` installed Next.js `16.5.1`, which deprecates `middleware.ts` in favor of `src/proxy.ts` (`export async function proxy(...)`) and enabled `cacheComponents: true` by default. We inspected `node_modules/next/dist/docs/` and migrated to `src/proxy.ts`, adjusted `next.config.ts`, and added `export const dynamic = "force-dynamic"` on auth-gated pages after noticing `next build` statically prerendered `/dashboard` when `.env.local` was absent.
2. **`@supabase/supabase-js` v2.120 Type Inference Fix:**
   - Initial `interface` definitions in `src/types/database.ts` caused PostgREST client queries to resolve table rows to `never`. Converting row/schema types to TypeScript `type` aliases with `__InternalSupabase: { PostgrestVersion: "12" }` restored full strict end-to-end typing with zero `any` casts.
3. **Tiptap v3 `StarterKit` Extension Overlap:**
   - Checking `node_modules/@tiptap/starter-kit/dist/index.d.ts` revealed that Tiptap v3's `StarterKit` already bundles `Underline` and `UndoRedo`. Avoiding duplicate extension registration prevented runtime extension collision warnings.
4. **Editor Rename vs. Pending Autosave & `Escape` Blur Bug:**
   - During Phase 5 review, two subtle bugs were caught in `document-editor.tsx`:
     - Pressing `Escape` in the title input blurred the input before React state settled, which could still invoke `commitRename()`. Fixed with `skipNextBlurCommitRef`.
     - Calling `resetVersion()` after a rename cleared queued body edits in `useAutosave`. Added `syncVersion()` and flushed pending body edits before renaming.
5. **React 19 Compiler ESLint Rules:**
   - Replaced `useEffect` state resets in dialogs and self-referential `useCallback` recursion in `useAutosave` with `onOpenChange` handlers, `key` resets, and a clean `while` loop drain.

---

## 4. Verification Approach

- **Static Analysis:** `npm run typecheck` (`tsc --noEmit`) and `npm run lint` (`eslint`) enforced after every phase.
- **Automated Tests (`npm run test`):**
  - 35 unit & component tests passing across validation, SQL security invariants, service-layer authorization, `useAutosave` concurrency/conflicts, Tiptap formatting & viewer restrictions, `.txt`/`.md` import + XSS neutralization, and Dashboard UI.
  - 6 live Supabase RLS integration tests (`tests/integration/supabase-rls.test.ts`) ready to run against a real Supabase project once `.env.local` credentials are supplied (honestly reported as skipped while `.env.local` is unconfigured).
- **Build & Runtime:** Verified `npm run build` and started `npx next start` to test HTTP status codes and unauthenticated redirects on `/api/health`, `/login`, `/signup`, `/dashboard`, `/documents/[id]`, and `/api/documents/[id]`.
