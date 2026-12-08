import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, DocumentPermission } from "@/types/database";
import type { CollaboratorItem } from "@/types/document";
import { documentIdSchema } from "@/lib/validations/document";
import {
  revokeShareSchema,
  shareDocumentSchema,
  updateShareSchema,
} from "@/lib/validations/share";
import type { ServiceResult } from "@/services/documents/document-service";

type AppSupabaseClient = SupabaseClient<Database>;

interface ProfileSnippet {
  email: string;
  full_name: string | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

async function assertDocumentOwner(
  supabase: AppSupabaseClient,
  userId: string,
  documentId: string,
): Promise<ServiceResult<{ id: string }>> {
  const { data: doc, error } = await supabase
    .from("documents")
    .select("id, owner_id")
    .eq("id", documentId)
    .maybeSingle();

  if (error) {
    return { ok: false, code: "DATABASE_ERROR", error: error.message };
  }

  if (!doc) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Document not found or you do not have access.",
    };
  }

  if (doc.owner_id !== userId) {
    return {
      ok: false,
      code: "FORBIDDEN",
      error: "Only the document owner can manage sharing permissions.",
    };
  }

  return { ok: true, data: { id: doc.id } };
}

export async function listDocumentCollaborators(
  supabase: AppSupabaseClient,
  userId: string,
  documentId: string,
): Promise<ServiceResult<CollaboratorItem[]>> {
  const idCheck = documentIdSchema.safeParse(documentId);
  if (!idCheck.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: idCheck.error.issues[0]?.message ?? "Invalid document ID.",
    };
  }

  const ownerCheck = await assertDocumentOwner(supabase, userId, idCheck.data);
  if (!ownerCheck.ok) {
    return ownerCheck;
  }

  const { data, error } = await supabase
    .from("document_shares")
    .select(
      "id, document_id, shared_with, permission, created_at, profile:profiles!document_shares_shared_with_fkey(email, full_name)",
    )
    .eq("document_id", idCheck.data)
    .order("created_at", { ascending: true });

  if (error) {
    return { ok: false, code: "DATABASE_ERROR", error: error.message };
  }

  const collaborators: CollaboratorItem[] = (data ?? []).map((row) => {
    const profile = unwrapSingle(
      row.profile as ProfileSnippet | ProfileSnippet[] | null,
    );

    return {
      id: row.id,
      documentId: row.document_id,
      sharedWith: row.shared_with,
      email: profile?.email ?? "Unknown user",
      fullName: profile?.full_name ?? null,
      permission: row.permission === "editor" ? "editor" : "viewer",
      createdAt: row.created_at,
    };
  });

  return { ok: true, data: collaborators };
}

export async function shareDocumentByEmail(
  supabase: AppSupabaseClient,
  userId: string,
  input: { documentId: string; email: string; permission: DocumentPermission },
): Promise<ServiceResult<CollaboratorItem>> {
  const parsed = shareDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid sharing input.",
    };
  }

  const ownerCheck = await assertDocumentOwner(
    supabase,
    userId,
    parsed.data.documentId,
  );
  if (!ownerCheck.ok) {
    return ownerCheck;
  }

  const { data: matches, error: lookupError } = await supabase.rpc(
    "lookup_profile_by_email",
    {
      p_document_id: parsed.data.documentId,
      p_email: parsed.data.email,
    },
  );

  if (lookupError) {
    const isForbidden = lookupError.code === "42501";
    return {
      ok: false,
      code: isForbidden ? "FORBIDDEN" : "DATABASE_ERROR",
      error: lookupError.message,
    };
  }

  const targetProfile = matches?.[0];
  if (!targetProfile) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error:
        "No registered user found with that exact email address. Ask them to sign up first.",
    };
  }

  if (targetProfile.id === userId) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: "You already own this document.",
    };
  }

  const { data: share, error: upsertError } = await supabase
    .from("document_shares")
    .upsert(
      {
        document_id: parsed.data.documentId,
        shared_with: targetProfile.id,
        permission: parsed.data.permission,
      },
      { onConflict: "document_id,shared_with" },
    )
    .select("id, document_id, shared_with, permission, created_at")
    .single();

  if (upsertError || !share) {
    return {
      ok: false,
      code: upsertError?.code === "42501" ? "FORBIDDEN" : "DATABASE_ERROR",
      error: upsertError?.message ?? "Failed to share document.",
    };
  }

  return {
    ok: true,
    data: {
      id: share.id,
      documentId: share.document_id,
      sharedWith: share.shared_with,
      email: targetProfile.email,
      fullName: targetProfile.full_name,
      permission: share.permission === "editor" ? "editor" : "viewer",
      createdAt: share.created_at,
    },
  };
}

export async function updateSharePermission(
  supabase: AppSupabaseClient,
  userId: string,
  input: {
    documentId: string;
    shareId: string;
    permission: DocumentPermission;
  },
): Promise<ServiceResult<{ id: string; permission: DocumentPermission }>> {
  const parsed = updateShareSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid share update.",
    };
  }

  const ownerCheck = await assertDocumentOwner(
    supabase,
    userId,
    parsed.data.documentId,
  );
  if (!ownerCheck.ok) {
    return ownerCheck;
  }

  const { data: updated, error } = await supabase
    .from("document_shares")
    .update({ permission: parsed.data.permission })
    .eq("id", parsed.data.shareId)
    .eq("document_id", parsed.data.documentId)
    .select("id, permission")
    .maybeSingle();

  if (error) {
    return { ok: false, code: "DATABASE_ERROR", error: error.message };
  }

  if (!updated) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Collaborator entry not found.",
    };
  }

  return {
    ok: true,
    data: {
      id: updated.id,
      permission: updated.permission === "editor" ? "editor" : "viewer",
    },
  };
}

export async function revokeDocumentShare(
  supabase: AppSupabaseClient,
  userId: string,
  input: { documentId: string; shareId: string },
): Promise<ServiceResult<{ id: string }>> {
  const parsed = revokeShareSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid revoke request.",
    };
  }

  const ownerCheck = await assertDocumentOwner(
    supabase,
    userId,
    parsed.data.documentId,
  );
  if (!ownerCheck.ok) {
    return ownerCheck;
  }

  const { data: deleted, error } = await supabase
    .from("document_shares")
    .delete()
    .eq("id", parsed.data.shareId)
    .eq("document_id", parsed.data.documentId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, code: "DATABASE_ERROR", error: error.message };
  }

  if (!deleted) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Collaborator entry not found.",
    };
  }

  return { ok: true, data: { id: deleted.id } };
}
