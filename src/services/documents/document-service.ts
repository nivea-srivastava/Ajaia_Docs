import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  DocumentPermission,
  DocumentRole,
  TiptapDocumentContent,
} from "@/types/database";
import type {
  DashboardDocumentsResult,
  DocumentDetail,
  DocumentListItem,
} from "@/types/document";
import {
  DEFAULT_DOCUMENT_CONTENT,
  DEFAULT_DOCUMENT_TITLE,
  autosaveDocumentSchema,
  createDocumentSchema,
  documentIdSchema,
  renameDocumentSchema,
} from "@/lib/validations/document";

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

export type ServiceErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "DATABASE_ERROR";

export type ServiceResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ServiceErrorCode;
      error: string;
      latestVersion?: number;
      updatedAt?: string;
    };

export async function listDocumentsForUser(
  supabase: AppSupabaseClient,
  userId: string,
): Promise<ServiceResult<DashboardDocumentsResult>> {
  const [ownedRes, sharedRes] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, owner_id, version, created_at, updated_at")
      .eq("owner_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("document_shares")
      .select(
        "permission, created_at, document:documents!document_shares_document_id_fkey(id, title, owner_id, version, created_at, updated_at, owner:profiles!documents_owner_id_fkey(email, full_name))",
      )
      .eq("shared_with", userId)
      .order("created_at", { ascending: false }),
  ]);

  if (ownedRes.error) {
    return {
      ok: false,
      code: "DATABASE_ERROR",
      error: ownedRes.error.message,
    };
  }

  if (sharedRes.error) {
    return {
      ok: false,
      code: "DATABASE_ERROR",
      error: sharedRes.error.message,
    };
  }

  const owned: DocumentListItem[] = (ownedRes.data ?? []).map((doc) => ({
    id: doc.id,
    title: doc.title,
    ownerId: doc.owner_id,
    ownerEmail: null,
    ownerName: null,
    version: doc.version,
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
    role: "owner",
  }));

  const shared: DocumentListItem[] = [];
  for (const row of sharedRes.data ?? []) {
    const rawDoc = unwrapSingle(
      row.document as
        | {
            id: string;
            title: string;
            owner_id: string;
            version: number;
            created_at: string;
            updated_at: string;
            owner: ProfileSnippet | ProfileSnippet[] | null;
          }
        | {
            id: string;
            title: string;
            owner_id: string;
            version: number;
            created_at: string;
            updated_at: string;
            owner: ProfileSnippet | ProfileSnippet[] | null;
          }[]
        | null,
    );

    if (!rawDoc) continue;
    const owner = unwrapSingle(rawDoc.owner);
    const role: DocumentPermission =
      row.permission === "editor" ? "editor" : "viewer";

    shared.push({
      id: rawDoc.id,
      title: rawDoc.title,
      ownerId: rawDoc.owner_id,
      ownerEmail: owner?.email ?? null,
      ownerName: owner?.full_name ?? null,
      version: rawDoc.version,
      createdAt: rawDoc.created_at,
      updatedAt: rawDoc.updated_at,
      role,
    });
  }

  shared.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );

  return { ok: true, data: { owned, shared } };
}

export async function getDocumentForUser(
  supabase: AppSupabaseClient,
  userId: string,
  documentId: string,
): Promise<ServiceResult<DocumentDetail>> {
  const idCheck = documentIdSchema.safeParse(documentId);
  if (!idCheck.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: idCheck.error.issues[0]?.message ?? "Invalid document ID.",
    };
  }

  const { data: doc, error } = await supabase
    .from("documents")
    .select(
      "id, title, content, owner_id, version, created_at, updated_at, owner:profiles!documents_owner_id_fkey(email, full_name)",
    )
    .eq("id", idCheck.data)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      code: "DATABASE_ERROR",
      error: error.message,
    };
  }

  if (!doc) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Document not found or you do not have access to it.",
    };
  }

  let role: DocumentRole = "viewer";
  if (doc.owner_id === userId) {
    role = "owner";
  } else {
    const { data: share, error: shareError } = await supabase
      .from("document_shares")
      .select("permission")
      .eq("document_id", doc.id)
      .eq("shared_with", userId)
      .maybeSingle();

    if (shareError || !share) {
      return {
        ok: false,
        code: "FORBIDDEN",
        error: "You do not have permission to view this document.",
      };
    }

    role = share.permission === "editor" ? "editor" : "viewer";
  }

  const owner = unwrapSingle(
    doc.owner as ProfileSnippet | ProfileSnippet[] | null,
  );

  return {
    ok: true,
    data: {
      id: doc.id,
      title: doc.title,
      content: doc.content ?? DEFAULT_DOCUMENT_CONTENT,
      ownerId: doc.owner_id,
      ownerEmail: owner?.email ?? null,
      ownerName: owner?.full_name ?? null,
      version: doc.version,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      role,
    },
  };
}

export async function createDocumentForUser(
  supabase: AppSupabaseClient,
  userId: string,
  input?: { title?: string; content?: TiptapDocumentContent },
): Promise<ServiceResult<DocumentDetail>> {
  const parsed = createDocumentSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid document payload.",
    };
  }

  const title = parsed.data.title ?? DEFAULT_DOCUMENT_TITLE;
  const content = parsed.data.content ?? DEFAULT_DOCUMENT_CONTENT;

  const { data: doc, error } = await supabase
    .from("documents")
    .insert({
      title,
      content,
      owner_id: userId,
    })
    .select("id, title, content, owner_id, version, created_at, updated_at")
    .single();

  if (error || !doc) {
    return {
      ok: false,
      code: "DATABASE_ERROR",
      error: error?.message ?? "Failed to create document.",
    };
  }

  return {
    ok: true,
    data: {
      id: doc.id,
      title: doc.title,
      content: doc.content,
      ownerId: doc.owner_id,
      ownerEmail: null,
      ownerName: null,
      version: doc.version,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      role: "owner",
    },
  };
}

export async function renameDocumentForOwner(
  supabase: AppSupabaseClient,
  userId: string,
  documentId: string,
  title: string,
): Promise<ServiceResult<{ id: string; title: string; version: number; updatedAt: string }>> {
  const parsed = renameDocumentSchema.safeParse({ documentId, title });
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: parsed.error.issues[0]?.message ?? "Invalid document title.",
    };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("documents")
    .select("id, owner_id")
    .eq("id", parsed.data.documentId)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, code: "DATABASE_ERROR", error: fetchError.message };
  }

  if (!existing) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Document not found or inaccessible.",
    };
  }

  if (existing.owner_id !== userId) {
    return {
      ok: false,
      code: "FORBIDDEN",
      error: "Only the document owner can rename this document.",
    };
  }

  const { data: updated, error: updateError } = await supabase
    .from("documents")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.documentId)
    .eq("owner_id", userId)
    .select("id, title, version, updated_at")
    .single();

  if (updateError || !updated) {
    return {
      ok: false,
      code: "DATABASE_ERROR",
      error: updateError?.message ?? "Failed to rename document.",
    };
  }

  return {
    ok: true,
    data: {
      id: updated.id,
      title: updated.title,
      version: updated.version,
      updatedAt: updated.updated_at,
    },
  };
}

export async function deleteDocumentForOwner(
  supabase: AppSupabaseClient,
  userId: string,
  documentId: string,
): Promise<ServiceResult<{ id: string }>> {
  const idCheck = documentIdSchema.safeParse(documentId);
  if (!idCheck.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: idCheck.error.issues[0]?.message ?? "Invalid document ID.",
    };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("documents")
    .select("id, owner_id")
    .eq("id", idCheck.data)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, code: "DATABASE_ERROR", error: fetchError.message };
  }

  if (!existing) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Document not found or inaccessible.",
    };
  }

  if (existing.owner_id !== userId) {
    return {
      ok: false,
      code: "FORBIDDEN",
      error: "Only the document owner can delete this document.",
    };
  }

  const { data: deleted, error: deleteError } = await supabase
    .from("documents")
    .delete()
    .eq("id", idCheck.data)
    .eq("owner_id", userId)
    .select("id")
    .maybeSingle();

  if (deleteError) {
    return { ok: false, code: "DATABASE_ERROR", error: deleteError.message };
  }

  if (!deleted) {
    return {
      ok: false,
      code: "FORBIDDEN",
      error: "You do not have permission to delete this document.",
    };
  }

  return { ok: true, data: { id: deleted.id } };
}

export async function updateDocumentContent(
  supabase: AppSupabaseClient,
  userId: string,
  documentId: string,
  content: TiptapDocumentContent,
  expectedVersion: number,
): Promise<ServiceResult<{ id: string; version: number; updatedAt: string }>> {
  const idCheck = documentIdSchema.safeParse(documentId);
  if (!idCheck.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: idCheck.error.issues[0]?.message ?? "Invalid document ID.",
    };
  }

  const bodyCheck = autosaveDocumentSchema.safeParse({
    content,
    expectedVersion,
  });
  if (!bodyCheck.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      error: bodyCheck.error.issues[0]?.message ?? "Invalid document content.",
    };
  }

  const { data: updated, error: updateError } = await supabase
    .from("documents")
    .update({ content: bodyCheck.data.content })
    .eq("id", idCheck.data)
    .eq("version", bodyCheck.data.expectedVersion)
    .select("id, version, updated_at")
    .maybeSingle();

  if (updateError) {
    const isPermissionError =
      updateError.code === "42501" ||
      updateError.message.toLowerCase().includes("row-level security");
    return {
      ok: false,
      code: isPermissionError ? "FORBIDDEN" : "DATABASE_ERROR",
      error: updateError.message,
    };
  }

  if (updated) {
    return {
      ok: true,
      data: {
        id: updated.id,
        version: updated.version,
        updatedAt: updated.updated_at,
      },
    };
  }

  // Zero rows updated: distinguish not_found, viewer (forbidden), or version conflict
  const { data: current, error: fetchError } = await supabase
    .from("documents")
    .select("id, owner_id, version, updated_at")
    .eq("id", idCheck.data)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, code: "DATABASE_ERROR", error: fetchError.message };
  }

  if (!current) {
    return {
      ok: false,
      code: "NOT_FOUND",
      error: "Document not found or you no longer have access.",
    };
  }

  if (current.owner_id !== userId) {
    const { data: share } = await supabase
      .from("document_shares")
      .select("permission")
      .eq("document_id", current.id)
      .eq("shared_with", userId)
      .maybeSingle();

    if (!share || share.permission !== "editor") {
      return {
        ok: false,
        code: "FORBIDDEN",
        error: "Viewers cannot modify this document.",
      };
    }
  }

  return {
    ok: false,
    code: "CONFLICT",
    error:
      "This document was updated elsewhere. Reload the latest version before continuing to avoid overwriting newer changes.",
    latestVersion: current.version,
    updatedAt: current.updated_at,
  };
}
