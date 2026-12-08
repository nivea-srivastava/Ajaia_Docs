# Assessment Submission — Ajaia Docs

## 1. Candidate & Project Details
- **Candidate:** Nivedita Srivastava (`srivastavanidhi2001@gmail.com`)
- **Assessment:** Ajaia LLC — AI-Native Full Stack Developer Assignment
- **Product Name:** Ajaia Docs
- **Tech Stack:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Tiptap v3, Zod, Supabase (Auth + PostgreSQL + RLS), Vitest
- **Live Application URL:** `<PASTE_VERCEL_URL_HERE>`
- **Repository URL:** https://github.com/nivea-srivastava/Ajaia_Docs
- **Walkthrough Video URL (3–5 min):** `<PASTE_LOOM_OR_YOUTUBE_URL_HERE>`

---

## 2. What Is Included in This Submission
- **Source Code:** Complete Next.js + Supabase full-stack application (`src/`, `supabase/migrations/`, `tests/`).
- **[README.md](README.md):** Local setup, environment variables, Supabase migration steps, supported file upload types (`.txt`, `.md`), testing, and Vercel deployment instructions.
- **[ARCHITECTURE.md](ARCHITECTURE.md):** System architecture, prioritization & scope tradeoffs, database schema, non-recursive RLS, optimistic-concurrency autosave, and sharing model.
- **[AI_WORKFLOW.md](AI_WORKFLOW.md):** AI tools used, where AI sped up delivery, what AI output was modified/rejected, and how correctness and UX were verified.
- **[SUBMISSION.md](SUBMISSION.md):** This summary, reviewer test-account guide, and next-step roadmap.
- **Walkthrough Video Link:** Included in the assessment portal and `walkthrough-video-url.txt` inside the submission folder.

---

## 3. What Is Working End-to-End
- **Document Creation & Rich Text Editing:** Create, inline/modal rename, delete with confirmation, open, and persist structured Tiptap JSONB formatting (H1–H3, paragraphs, bold, italic, underline, bullet/numbered lists, text alignment, undo/redo) across refreshes.
- **Optimistic-Concurrency Autosave:** Debounced (`800ms`) + `Cmd/Ctrl+S` saving with single-flight request serialization, `Saving...` / `Saved` / `Save error · Retry` states, and atomic `version` conflict detection (`409 Conflict` with one-click reload).
- **File Upload & Import:** `.txt` and `.md` upload (up to 1 MB) with extension, MIME type, size, and binary-byte validation; Markdown parsed via `marked.lexer()` into safe Tiptap JSON nodes titled from the filename.
- **Role-Based Sharing (Core + Optional Stretch):** Owner-only exact-email sharing (`viewer` and `editor` roles), role switching, collaborator list, and access revocation—visibly separated into **My Documents** and **Shared With Me** on the dashboard and enforced at the PostgreSQL RLS + `BEFORE UPDATE` trigger levels.
- **Authentication & Route Protection:** Real Supabase Auth (`signup`, `login`, `logout`) with `src/proxy.ts` and server-side session verification.
- **Automated Verification:** `41/41` Vitest tests passing (35 unit/component + 6 live Supabase RLS integration tests), plus `npm run typecheck`, `npm run lint`, and `npm run build` passing with 0 errors.

---

## 4. What Is Incomplete / Deliberately Out of Scope
- Real-time simultaneous multi-cursor editing (CRDTs/WebSockets) — concurrent edits are handled safely via optimistic locking (`409` reload prompt) rather than live cursor merging.
- `.docx` / `.pdf` file import and document export (PDF/Markdown).
- Inline comments/suggestions and full visual revision history timeline.

---

## 5. What I Would Build Next With Another 2–4 Hours
1. **Export to Markdown & PDF** from the Tiptap JSON document tree.
2. **Lightweight Revision History:** Store periodic document snapshots on significant saves with a restore drawer.
3. **Real-Time Presence & Collaboration Indicators:** Use Supabase Realtime Presence to show active viewers/editors on the same document (and upgrade to Yjs CRDTs for true simultaneous editing).
4. **Playwright E2E Browser Suite:** Automated multi-browser E2E tests covering Owner/Editor/Viewer flows in CI.

---

## 6. Reviewer Test Accounts
*(Fill in the 2–3 test accounts created on the live Vercel deployment before submitting; never commit real production admin secrets.)*

| Role | Email | Password | What to Test |
| :--- | :--- | :--- | :--- |
| **Owner** | `<owner-email>` | `<owner-password>` | Create, rename, delete, import `.txt`/`.md`, share by exact email, change roles, revoke access. |
| **Editor** | `<editor-email>` | `<editor-password>` | Open from *Shared With Me* (`editor`); verify body editing & autosave work while rename/delete/share are blocked. |
| **Viewer** | `<viewer-email>` | `<viewer-password>` | Open from *Shared With Me* (`viewer`); verify read-only banner, no toolbar, and server/RLS write blocking. |

*(Reviewers can also create fresh accounts directly at `/signup`.)*
