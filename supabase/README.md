# Supabase Database Setup

## Applying Migrations

### Option 1: Supabase Dashboard (SQL Editor)
1. Open your Supabase project -> **SQL Editor**.
2. Run `supabase/migrations/0001_initial_schema.sql` in full.
3. Run `supabase/migrations/0002_rls_and_functions.sql` in full.

### Option 2: Supabase CLI
```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

## Security Design Notes
- **Non-recursive RLS:** `documents` and `document_shares` policies call `SECURITY DEFINER` helpers (`is_document_owner`, `has_document_access`, `can_view_profile`) with locked `search_path = public, pg_temp`.
- **Server-derived identity:** Helper functions derive the user internally using `auth.uid()` and never accept a client-supplied user ID.
- **Database-level editor restriction:** `trg_documents_before_update` blocks non-owners from changing `title`, `owner_id`, `id`, or `created_at`, enforcing content-only updates for editors at the PostgreSQL layer.
- **Optimistic concurrency:** Every update increments `documents.version` and `documents.updated_at` atomically.
