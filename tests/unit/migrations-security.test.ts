import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
const schemaSql = fs.readFileSync(
  path.join(migrationsDir, "0001_initial_schema.sql"),
  "utf8",
);
const rlsSql = fs.readFileSync(
  path.join(migrationsDir, "0002_rls_and_functions.sql"),
  "utf8",
);

describe("SQL migrations security invariants", () => {
  it("creates normalized profiles, documents, and document_shares tables with UUIDs", () => {
    expect(schemaSql).toContain("CREATE TABLE IF NOT EXISTS public.profiles");
    expect(schemaSql).toContain("CREATE TABLE IF NOT EXISTS public.documents");
    expect(schemaSql).toContain(
      "CREATE TABLE IF NOT EXISTS public.document_shares",
    );
    expect(schemaSql).toContain("version integer NOT NULL DEFAULT 1");
    expect(schemaSql).toContain(
      "CONSTRAINT document_shares_unique_doc_user UNIQUE (document_id, shared_with)",
    );
  });

  it("enforces DB-level content-only editor updates and version increment in trigger", () => {
    expect(schemaSql).toContain("handle_document_before_update");
    expect(schemaSql).toContain(
      "Editors can only update document content",
    );
    expect(schemaSql).toContain(
      "Document ownership cannot be transferred",
    );
    expect(schemaSql).toContain("NEW.version := OLD.version + 1;");
  });

  it("uses SECURITY DEFINER helpers deriving auth.uid() internally with safe search_path", () => {
    expect(rlsSql).toContain(
      "CREATE OR REPLACE FUNCTION public.is_document_owner(p_document_id uuid)",
    );
    expect(rlsSql).toContain(
      "CREATE OR REPLACE FUNCTION public.has_document_access(",
    );
    expect(rlsSql).not.toContain("p_user_id");
    expect(rlsSql).toContain("SET search_path = public, pg_temp");
    expect(rlsSql).toContain(
      "REVOKE ALL ON FUNCTION public.is_document_owner(uuid) FROM PUBLIC, anon;",
    );
    expect(rlsSql).toContain(
      "GRANT EXECUTE ON FUNCTION public.is_document_owner(uuid) TO authenticated, service_role;",
    );
  });

  it("enables RLS on all core tables and restricts profile enumeration", () => {
    expect(rlsSql).toContain(
      "ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;",
    );
    expect(rlsSql).toContain(
      "ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;",
    );
    expect(rlsSql).toContain(
      "ALTER TABLE public.document_shares ENABLE ROW LEVEL SECURITY;",
    );
    expect(rlsSql).toContain("public.lookup_profile_by_email");
    expect(rlsSql).toContain("Only document owners can look up collaborators");
  });
});
