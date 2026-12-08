# Ajaia Docs

A lightweight collaborative rich-text document editor inspired by Google Docs, Notion, and Linear — built for the Ajaia LLC AI-Native Full Stack Developer technical assessment.

---

## Features

- **Authentication & Route Protection:** Supabase Auth (sign up, login, logout) with Next.js 16 Proxy (`src/proxy.ts`) and server-side session checks.
- **Document Management Dashboard:** Create, rename, and delete documents (with confirmation), search by title or owner, sort (`Last modified`, `Title A–Z`, `Newest created`), view relative/exact timestamps, and browse **Recent**, **My Documents**, and **Shared With Me** separately.
- **Tiptap Rich Text Editor:** Headings (`H1`–`H3`), Paragraphs, Bold, Italic, Underline, Bullet & Numbered Lists, Text Alignment (`left`, `center`, `right`), and Undo/Redo. Persists structured Tiptap JSON (`JSONB`) in PostgreSQL.
- **Optimistic-Concurrency Autosave:** Debounced (`800ms`) + `Cmd/Ctrl+S` saving with serialized single-flight queueing, atomic `version` checking, `Saving...` / `Saved` / `Save error · Retry` indicators, and `409 Conflict` detection with one-click reload.
- **Safe File Import (`.txt` & `.md`):** Clearly states supported formats in the UI and validates extension, MIME type, file size (max 1 MB), and binary null bytes; converts Markdown via `marked` AST tokens into Tiptap JSON using the filename as the initial title. *(Unsupported formats such as `.pdf` or `.docx` are rejected with a clear validation message.)*
- **Role-Based Document Sharing:** Owners can share documents by exact registered user email (`viewer` or `editor`), update roles, and revoke access. Enforced at the UI, Next.js server, and PostgreSQL RLS + trigger levels.

---

## Technology Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript strict mode)
- **Styling & UI:** Tailwind CSS v4, shadcn-style UI components, Lucide icons
- **Rich Text & Parsing:** Tiptap v3 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-text-align`, `@tiptap/extension-placeholder`), `marked`
- **Backend & Validation:** Next.js Server Actions, Route Handlers, Zod
- **Database & Auth:** Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Row Level Security (RLS)
- **Testing:** Vitest, React Testing Library, jsdom

---

## Prerequisites

- **Node.js:** `v20+` (developed and verified on Node `v26.13.1` and npm `11.20.0`)
- **Supabase Project:** Free or Pro project at [supabase.com](https://supabase.com)
- **Vercel Account:** For production deployment at [vercel.com](https://vercel.com)

---

## Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project values:

```bash
cp .env.example .env.local
```

| Variable | Required | Scope | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Client & Server | Your Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Client & Server | Your Supabase project `anon` / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (tests only) | Local test runner only | Used exclusively by `tests/integration/supabase-rls.test.ts` to create/clean up ephemeral test users. Never exposed to `src/` or deployed to the browser. |

> **Security:** Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` in client code or `NEXT_PUBLIC_*` variables.

---

## Installation & Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase credentials

# 3. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Database Setup (Supabase)

Apply the two SQL migration files in order before running authenticated flows:

### Option A: Supabase Dashboard SQL Editor
1. Open your Supabase project -> **SQL Editor**.
2. Paste and run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql).
3. Paste and run [`supabase/migrations/0002_rls_and_functions.sql`](supabase/migrations/0002_rls_and_functions.sql).

### Option B: Supabase CLI
```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

See [`supabase/README.md`](supabase/README.md) for migration and trigger details.

### Supabase Auth Settings
- Under **Authentication -> Providers -> Email**, keep Email Auth enabled.
- For quick local/assessment testing without SMTP delays, you may disable **Confirm email** (or configure SMTP and add `<SITE_URL>/auth/callback` under **Authentication -> URL Configuration -> Redirect URLs**).

---

## Testing & Quality Checks

```bash
# TypeScript strict check
npm run typecheck

# ESLint check
npm run lint

# Automated unit + integration tests
npm run test

# Production build
npm run build
```

> **Note on live RLS integration tests:** [`tests/integration/supabase-rls.test.ts`](tests/integration/supabase-rls.test.ts) tests real PostgreSQL RLS, triggers, optimistic versioning, and sharing policies against Supabase when `.env.local` includes `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. If those variables are absent, that test file is automatically skipped.

---

## Deployment (Vercel + Supabase)

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in **Vercel** (Framework Preset: **Next.js**).
3. Configure Production Environment Variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   *(Do **not** add `SUPABASE_SERVICE_ROLE_KEY` to Vercel—the application does not use it.)*
4. Ensure both SQL migrations (`0001` and `0002`) have been applied to your production Supabase database.
5. In Supabase **Authentication -> URL Configuration**, set:
   - **Site URL:** `https://<your-vercel-domain>.vercel.app`
   - **Redirect URLs:** `https://<your-vercel-domain>.vercel.app/auth/callback`
6. Deploy and verify `/api/health`, `/signup`, `/login`, `/dashboard`, document creation, autosave, file import, and sharing.
