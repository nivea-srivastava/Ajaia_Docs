import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database";
import {
  listDocumentsForUser,
  renameDocumentForOwner,
  updateDocumentContent,
} from "@/services/documents/document-service";
import {
  revokeDocumentShare,
  shareDocumentByEmail,
} from "@/services/sharing/sharing-service";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasLiveSupabaseConfig = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    serviceRoleKey &&
    !supabaseUrl.includes("your-project-ref") &&
    !serviceRoleKey.includes("your-supabase-service-role-key") &&
    !serviceRoleKey.includes("paste-your"),
);

async function createTestUserClient(
  admin: SupabaseClient<Database>,
  email: string,
  password: string,
  fullName: string,
) {
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

  if (createError || !created.user) {
    throw new Error(`Failed creating test user ${email}: ${createError?.message}`);
  }

  const client = createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      storageKey: `test-${email}`,
    },
  });

  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    throw new Error(`Failed signing in test user ${email}: ${signInError.message}`);
  }

  return { userId: created.user.id, client };
}

describe.skipIf(!hasLiveSupabaseConfig)(
  "Live Supabase RLS & Authorization Policies",
  () => {
    let admin: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let ownerClient: SupabaseClient<Database>;
    let editorClient: SupabaseClient<Database>;
    let viewerClient: SupabaseClient<Database>;
    let outsiderClient: SupabaseClient<Database>;

    let ownerId = "";
    let editorId = "";
    let viewerId = "";
    let outsiderId = "";
    let docId = "";

    const runId = Date.now();
    const testPassword = `TestPass!${runId}`;

    beforeAll(async () => {
      admin = createClient<Database>(supabaseUrl!, serviceRoleKey!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      anonClient = createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const [owner, editor, viewer, outsider] = await Promise.all([
        createTestUserClient(
          admin,
          `owner-${runId}@example.test`,
          testPassword,
          "Owner User",
        ),
        createTestUserClient(
          admin,
          `editor-${runId}@example.test`,
          testPassword,
          "Editor User",
        ),
        createTestUserClient(
          admin,
          `viewer-${runId}@example.test`,
          testPassword,
          "Viewer User",
        ),
        createTestUserClient(
          admin,
          `outsider-${runId}@example.test`,
          testPassword,
          "Outsider User",
        ),
      ]);

      ownerId = owner.userId;
      ownerClient = owner.client;
      editorId = editor.userId;
      editorClient = editor.client;
      viewerId = viewer.userId;
      viewerClient = viewer.client;
      outsiderId = outsider.userId;
      outsiderClient = outsider.client;

      const { data: doc, error: docError } = await ownerClient
        .from("documents")
        .insert({
          title: "Private Security Spec",
          owner_id: ownerId,
        })
        .select("id, version")
        .single();

      if (docError || !doc) {
        throw new Error(`Owner document creation failed: ${docError?.message}`);
      }
      docId = doc.id;
    }, 45000);

    afterAll(async () => {
      if (!admin) return;
      if (docId) {
        await admin.from("documents").delete().eq("id", docId);
      }
      await Promise.allSettled(
        [ownerId, editorId, viewerId, outsiderId]
          .filter(Boolean)
          .map((uid) => admin.auth.admin.deleteUser(uid)),
      );
    }, 30000);

    it("blocks unauthenticated anon reads on documents and profiles", async () => {
      const { data: docs } = await anonClient
        .from("documents")
        .select("id")
        .eq("id", docId);
      expect(docs ?? []).toHaveLength(0);

      const { data: profiles } = await anonClient.from("profiles").select("id");
      expect(profiles ?? []).toHaveLength(0);
    });

    it("blocks unauthorized users from reading or modifying private documents", async () => {
      const { data: fetched } = await outsiderClient
        .from("documents")
        .select("id, title")
        .eq("id", docId)
        .maybeSingle();
      expect(fetched).toBeNull();

      const { data: updated } = await outsiderClient
        .from("documents")
        .update({ title: "Hijacked" })
        .eq("id", docId)
        .select("id");
      expect(updated ?? []).toHaveLength(0);
    });

    it("allows owner to look up collaborators by exact email and share permissions", async () => {
      const { data: lookup, error: lookupError } = await ownerClient.rpc(
        "lookup_profile_by_email",
        {
          p_document_id: docId,
          p_email: `editor-${runId}@example.test`,
        },
      );
      expect(lookupError).toBeNull();
      expect(lookup?.[0]?.id).toBe(editorId);

      // Outsider cannot use lookup_profile_by_email
      const { error: outsiderLookupError } = await outsiderClient.rpc(
        "lookup_profile_by_email",
        {
          p_document_id: docId,
          p_email: `viewer-${runId}@example.test`,
        },
      );
      expect(outsiderLookupError).not.toBeNull();

      const { error: shareErr1 } = await ownerClient
        .from("document_shares")
        .insert({
          document_id: docId,
          shared_with: editorId,
          permission: "editor",
        });
      expect(shareErr1).toBeNull();

      const { error: shareErr2 } = await ownerClient
        .from("document_shares")
        .insert({
          document_id: docId,
          shared_with: viewerId,
          permission: "viewer",
        });
      expect(shareErr2).toBeNull();
    });

    it("prevents viewers from modifying documents", async () => {
      const { data: canRead } = await viewerClient
        .from("documents")
        .select("id, title")
        .eq("id", docId)
        .maybeSingle();
      expect(canRead?.id).toBe(docId);

      const { data: updateRows } = await viewerClient
        .from("documents")
        .update({
          content: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Viewer tamper" }],
              },
            ],
          },
        })
        .eq("id", docId)
        .select("id");
      expect(updateRows ?? []).toHaveLength(0);
    });

    it(
      "allows editors to update content with version bump, but blocks title/owner/share changes",
      async () => {
      const { data: current } = await editorClient
        .from("documents")
        .select("version")
        .eq("id", docId)
        .single();

      const { data: updated, error: updateErr } = await editorClient
        .from("documents")
        .update({
          content: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Editor update" }],
              },
            ],
          },
        })
        .eq("id", docId)
        .eq("version", current!.version)
        .select("id, version")
        .single();

      expect(updateErr).toBeNull();
      expect(updated?.version).toBe(current!.version + 1);

      // Optimistic concurrency check: stale version updates 0 rows
      const { data: staleRows } = await editorClient
        .from("documents")
        .update({
          content: { type: "doc", content: [{ type: "paragraph" }] },
        })
        .eq("id", docId)
        .eq("version", current!.version)
        .select("id");
      expect(staleRows ?? []).toHaveLength(0);

      // Editor CANNOT rename document (DB trigger blocks it)
      const { error: renameErr } = await editorClient
        .from("documents")
        .update({ title: "Editor Renamed" })
        .eq("id", docId);
      expect(renameErr).not.toBeNull();

      // Editor CANNOT manage shares
      const { error: shareManageErr } = await editorClient
        .from("document_shares")
        .insert({
          document_id: docId,
          shared_with: outsiderId,
          permission: "viewer",
        });
      expect(shareManageErr).not.toBeNull();

      // Editor CANNOT delete document
      const { data: deletedRows } = await editorClient
        .from("documents")
        .delete()
        .eq("id", docId)
        .select("id");
      expect(deletedRows ?? []).toHaveLength(0);
    },
    20000,
  );

    it(
      "enforces service-layer rename, separate owned/shared listing, and share revocation",
      async () => {
      const listedForOwner = await listDocumentsForUser(ownerClient, ownerId);
      expect(listedForOwner.ok).toBe(true);
      if (listedForOwner.ok) {
        expect(listedForOwner.data.owned.some((d) => d.id === docId)).toBe(true);
      }

      const listedForViewer = await listDocumentsForUser(viewerClient, viewerId);
      expect(listedForViewer.ok).toBe(true);
      if (listedForViewer.ok) {
        expect(listedForViewer.data.shared.some((d) => d.id === docId)).toBe(
          true,
        );
      }

      const editorRename = await renameDocumentForOwner(
        editorClient,
        editorId,
        docId,
        "Blocked Rename",
      );
      expect(editorRename.ok).toBe(false);

      const ownerRename = await renameDocumentForOwner(
        ownerClient,
        ownerId,
        docId,
        "Updated Security Spec",
      );
      expect(ownerRename.ok).toBe(true);

      // Re-share and then revoke viewer access via sharing service
      const shared = await shareDocumentByEmail(ownerClient, ownerId, {
        documentId: docId,
        email: `viewer-${runId}@example.test`,
        permission: "viewer",
      });
      expect(shared.ok).toBe(true);
      if (shared.ok) {
        const revoked = await revokeDocumentShare(ownerClient, ownerId, {
          documentId: docId,
          shareId: shared.data.id,
        });
        expect(revoked.ok).toBe(true);

        const viewerWrite = await updateDocumentContent(
          viewerClient,
          viewerId,
          docId,
          { type: "doc", content: [{ type: "paragraph" }] },
          1,
        );
        expect(viewerWrite.ok).toBe(false);
      }
    },
    20000,
  );
  },
);
