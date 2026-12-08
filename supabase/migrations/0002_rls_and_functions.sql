-- 0002_rls_and_functions.sql
-- Non-recursive Row Level Security policies and SECURITY DEFINER helpers

-- Helper: derive authenticated user internally via auth.uid() to check ownership
CREATE OR REPLACE FUNCTION public.is_document_owner(p_document_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = p_document_id
      AND d.owner_id = auth.uid()
  );
$$;

-- Helper: derive authenticated user internally via auth.uid() to check share permission
CREATE OR REPLACE FUNCTION public.has_document_access(
  p_document_id uuid,
  p_min_permission text DEFAULT 'viewer'
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.document_shares ds
    WHERE ds.document_id = p_document_id
      AND ds.shared_with = auth.uid()
      AND (
        (p_min_permission = 'viewer' AND ds.permission IN ('viewer', 'editor'))
        OR (p_min_permission = 'editor' AND ds.permission = 'editor')
      )
  );
$$;

-- Helper: restrict profile visibility to self and active document collaborators
CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    p_profile_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.document_shares ds
      JOIN public.documents d ON d.id = ds.document_id
      WHERE (d.owner_id = auth.uid() AND ds.shared_with = p_profile_id)
         OR (ds.shared_with = auth.uid() AND d.owner_id = p_profile_id)
    )
  );
$$;

-- Exact-email lookup RPC restricted to document owners so profiles cannot be enumerated
CREATE OR REPLACE FUNCTION public.lookup_profile_by_email(
  p_document_id uuid,
  p_email text
)
RETURNS TABLE (
  id uuid,
  email text,
  full_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_document_owner(p_document_id) THEN
    RAISE EXCEPTION 'Only document owners can look up collaborators' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT p.id, p.email, p.full_name
  FROM public.profiles p
  WHERE lower(p.email) = lower(trim(p_email))
  LIMIT 1;
END;
$$;

-- Lock down function execution permissions
REVOKE ALL ON FUNCTION public.is_document_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_document_owner(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_document_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_document_access(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.can_view_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.lookup_profile_by_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_profile_by_email(uuid, text) TO authenticated, service_role;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_shares ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
DROP POLICY IF EXISTS "profiles_select_authorized" ON public.profiles;
CREATE POLICY "profiles_select_authorized"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.can_view_profile(id));

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- DOCUMENTS POLICIES
DROP POLICY IF EXISTS "documents_select_authorized" ON public.documents;
CREATE POLICY "documents_select_authorized"
  ON public.documents
  FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.has_document_access(id, 'viewer')
  );

DROP POLICY IF EXISTS "documents_insert_owner" ON public.documents;
CREATE POLICY "documents_insert_owner"
  ON public.documents
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "documents_update_owner_or_editor" ON public.documents;
CREATE POLICY "documents_update_owner_or_editor"
  ON public.documents
  FOR UPDATE
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.has_document_access(id, 'editor')
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR public.has_document_access(id, 'editor')
  );

DROP POLICY IF EXISTS "documents_delete_owner_only" ON public.documents;
CREATE POLICY "documents_delete_owner_only"
  ON public.documents
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- DOCUMENT_SHARES POLICIES
DROP POLICY IF EXISTS "document_shares_select_authorized" ON public.document_shares;
CREATE POLICY "document_shares_select_authorized"
  ON public.document_shares
  FOR SELECT
  TO authenticated
  USING (
    shared_with = auth.uid()
    OR public.is_document_owner(document_id)
  );

DROP POLICY IF EXISTS "document_shares_insert_owner_only" ON public.document_shares;
CREATE POLICY "document_shares_insert_owner_only"
  ON public.document_shares
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_document_owner(document_id)
    AND shared_with <> auth.uid()
  );

DROP POLICY IF EXISTS "document_shares_update_owner_only" ON public.document_shares;
CREATE POLICY "document_shares_update_owner_only"
  ON public.document_shares
  FOR UPDATE
  TO authenticated
  USING (public.is_document_owner(document_id))
  WITH CHECK (
    public.is_document_owner(document_id)
    AND shared_with <> auth.uid()
  );

DROP POLICY IF EXISTS "document_shares_delete_owner_only" ON public.document_shares;
CREATE POLICY "document_shares_delete_owner_only"
  ON public.document_shares
  FOR DELETE
  TO authenticated
  USING (public.is_document_owner(document_id));
