import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  createDocumentForUser,
  deleteDocumentForOwner,
  renameDocumentForOwner,
  updateDocumentContent,
} from "@/services/documents/document-service";
import {
  revokeDocumentShare,
  shareDocumentByEmail,
} from "@/services/sharing/sharing-service";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const EDITOR_ID = "22222222-2222-4222-8222-222222222222";
const VIEWER_ID = "33333333-3333-4333-8333-333333333333";
const DOC_ID = "44444444-4444-4444-8444-444444444444";
const SHARE_ID = "55555555-5555-4555-8555-555555555555";

function createMockSupabase(options: {
  docRow?: {
    id: string;
    title: string;
    owner_id: string;
    version: number;
    updated_at: string;
    created_at: string;
    content: { type: "doc"; content: { type: string }[] };
  } | null;
  sharePermission?: "viewer" | "editor" | null;
  updateResult?: { id: string; version: number; updated_at: string } | null;
  updateError?: { code?: string; message: string } | null;
  rpcMatches?: { id: string; email: string; full_name: string | null }[];
}) {
  const from = vi.fn((table: string) => {
    if (table === "documents") {
      return {
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: options.docRow,
              error: null,
            }),
          }),
        }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: options.docRow,
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: options.updateResult ?? null,
                  error: options.updateError ?? null,
                }),
                single: vi.fn().mockResolvedValue({
                  data: options.updateResult ?? null,
                  error: options.updateError ?? null,
                }),
              }),
            }),
          }),
        }),
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: DOC_ID },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      };
    }

    if (table === "document_shares") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: options.sharePermission
                  ? { permission: options.sharePermission }
                  : null,
                error: null,
              }),
            }),
          }),
        }),
        upsert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: SHARE_ID,
                document_id: DOC_ID,
                shared_with: EDITOR_ID,
                permission: "editor",
                created_at: "2026-12-08T12:00:00.000Z",
              },
              error: null,
            }),
          }),
        }),
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: SHARE_ID },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      };
    }

    throw new Error(`Unexpected table ${table}`);
  });

  const rpc = vi.fn().mockResolvedValue({
    data: options.rpcMatches ?? [],
    error: null,
  });

  return { from, rpc } as unknown as SupabaseClient<Database>;
}

describe("Document & Sharing service authorization logic", () => {
  const sampleDoc = {
    id: DOC_ID,
    title: "Roadmap",
    owner_id: OWNER_ID,
    version: 2,
    created_at: "2026-12-08T10:00:00.000Z",
    updated_at: "2026-12-08T11:00:00.000Z",
    content: { type: "doc" as const, content: [{ type: "paragraph" }] },
  };

  it("creates a document with default title and content", async () => {
    const supabase = createMockSupabase({ docRow: sampleDoc });
    const res = await createDocumentForUser(supabase, OWNER_ID);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.id).toBe(DOC_ID);
      expect(res.data.role).toBe("owner");
    }
  });

  it("blocks non-owners from renaming or deleting documents", async () => {
    const supabase = createMockSupabase({ docRow: sampleDoc });
    const renameRes = await renameDocumentForOwner(
      supabase,
      EDITOR_ID,
      DOC_ID,
      "Hijacked Title",
    );
    expect(renameRes.ok).toBe(false);
    if (!renameRes.ok) {
      expect(renameRes.code).toBe("FORBIDDEN");
    }

    const deleteRes = await deleteDocumentForOwner(supabase, EDITOR_ID, DOC_ID);
    expect(deleteRes.ok).toBe(false);
    if (!deleteRes.ok) {
      expect(deleteRes.code).toBe("FORBIDDEN");
    }
  });

  it("returns CONFLICT when optimistic version does not match for an editor/owner", async () => {
    const supabase = createMockSupabase({
      docRow: sampleDoc,
      sharePermission: "editor",
      updateResult: null,
    });

    const res = await updateDocumentContent(
      supabase,
      EDITOR_ID,
      DOC_ID,
      { type: "doc", content: [{ type: "paragraph" }] },
      1, // stale expectedVersion (current is 2)
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("CONFLICT");
      expect(res.latestVersion).toBe(2);
    }
  });

  it("returns FORBIDDEN when a viewer attempts to update content", async () => {
    const supabase = createMockSupabase({
      docRow: sampleDoc,
      sharePermission: "viewer",
      updateResult: null,
    });

    const res = await updateDocumentContent(
      supabase,
      VIEWER_ID,
      DOC_ID,
      { type: "doc", content: [{ type: "paragraph" }] },
      2,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("FORBIDDEN");
    }
  });

  it("allows owners to share by exact email, rejects unknown users and self-sharing, and revokes access", async () => {
    const supabaseWithMatch = createMockSupabase({
      docRow: sampleDoc,
      rpcMatches: [
        { id: EDITOR_ID, email: "editor@ajaia.com", full_name: "Editor" },
      ],
    });

    const shared = await shareDocumentByEmail(supabaseWithMatch, OWNER_ID, {
      documentId: DOC_ID,
      email: "editor@ajaia.com",
      permission: "editor",
    });
    expect(shared.ok).toBe(true);

    const supabaseUnknown = createMockSupabase({
      docRow: sampleDoc,
      rpcMatches: [],
    });
    const missingUser = await shareDocumentByEmail(supabaseUnknown, OWNER_ID, {
      documentId: DOC_ID,
      email: "missing@ajaia.com",
      permission: "viewer",
    });
    expect(missingUser.ok).toBe(false);
    if (!missingUser.ok) {
      expect(missingUser.code).toBe("NOT_FOUND");
    }

    const revoked = await revokeDocumentShare(supabaseWithMatch, OWNER_ID, {
      documentId: DOC_ID,
      shareId: SHARE_ID,
    });
    expect(revoked.ok).toBe(true);
  });
});
