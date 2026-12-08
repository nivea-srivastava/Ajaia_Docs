"use server";

import { revalidatePath } from "next/cache";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import type { TiptapDocumentContent } from "@/types/database";
import {
  createDocumentForUser,
  deleteDocumentForOwner,
  renameDocumentForOwner,
} from "@/services/documents/document-service";

export type ActionResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function createDocumentAction(input?: {
  title?: string;
  content?: TiptapDocumentContent;
}): Promise<ActionResponse<{ id: string; title: string }>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "You must be signed in to create a document." };
  }

  const supabase = await createClient();
  const result = await createDocumentForUser(supabase, user.id, input);

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/dashboard");
  return {
    ok: true,
    data: { id: result.data.id, title: result.data.title },
  };
}

export async function renameDocumentAction(input: {
  documentId: string;
  title: string;
}): Promise<ActionResponse<{ id: string; title: string; version: number; updatedAt: string }>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "You must be signed in to rename a document." };
  }

  const supabase = await createClient();
  const result = await renameDocumentForOwner(
    supabase,
    user.id,
    input.documentId,
    input.title,
  );

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/documents/${input.documentId}`);
  return { ok: true, data: result.data };
}

export async function deleteDocumentAction(
  documentId: string,
): Promise<ActionResponse<{ id: string }>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "You must be signed in to delete a document." };
  }

  const supabase = await createClient();
  const result = await deleteDocumentForOwner(supabase, user.id, documentId);

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/dashboard");
  return { ok: true, data: result.data };
}
