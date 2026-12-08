-- 0001_initial_schema.sql
-- Core normalized PostgreSQL schema for Ajaia Docs

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User profiles synced from auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email_lower
  ON public.profiles (lower(email));

-- 2. Documents with structured Tiptap JSONB content and optimistic locking version
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT 'Untitled Document',
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_title_length_check CHECK (char_length(trim(title)) BETWEEN 1 AND 255),
  CONSTRAINT documents_content_object_check CHECK (
    jsonb_typeof(content) = 'object' AND content ? 'type'
  ),
  CONSTRAINT documents_version_positive_check CHECK (version >= 1)
);

CREATE INDEX IF NOT EXISTS idx_documents_owner_updated
  ON public.documents (owner_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_documents_updated
  ON public.documents (updated_at DESC);

-- 3. Document sharing permissions
CREATE TABLE IF NOT EXISTS public.document_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  shared_with uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  permission text NOT NULL CHECK (permission IN ('viewer', 'editor')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_shares_unique_doc_user UNIQUE (document_id, shared_with)
);

CREATE INDEX IF NOT EXISTS idx_document_shares_shared_with_doc
  ON public.document_shares (shared_with, document_id);

CREATE INDEX IF NOT EXISTS idx_document_shares_document_id
  ON public.document_shares (document_id);

-- 4. Automatically provision profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '')
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5. Enforce DB-level immutability, content-only editor updates, and version bumping
CREATE OR REPLACE FUNCTION public.handle_document_before_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := auth.role();
BEGIN
  -- Immutable fields cannot be altered
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Document id cannot be modified' USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Document created_at cannot be modified' USING ERRCODE = '42501';
  END IF;

  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Document ownership cannot be transferred' USING ERRCODE = '42501';
  END IF;

  -- Non-owner authenticated users (editors) may only update document content
  IF v_role IS DISTINCT FROM 'service_role'
     AND v_uid IS NOT NULL
     AND v_uid IS DISTINCT FROM OLD.owner_id THEN
    IF NEW.title IS DISTINCT FROM OLD.title THEN
      RAISE EXCEPTION 'Editors can only update document content' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Increment version & update timestamp atomically
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_documents_before_update ON public.documents;
CREATE TRIGGER trg_documents_before_update
  BEFORE UPDATE ON public.documents
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_document_before_update();
