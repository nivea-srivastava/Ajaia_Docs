"use server";

import { revalidatePath } from "next/cache";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import type { DocumentPermission } from "@/types/database";
import type { CollaboratorItem } from "@/types/document";
import type { ActionResponse } from "@/app/dashboard/actions";
import {
  listDocumentCollaborators,
  revokeDocumentShare,
  shareDocumentByEmail,
  updateSharePermission,
} from "@/services/sharing/sharing-service";

export async function getCollaboratorsAction(
  documentId: string,
): Promise<ActionResponse<CollaboratorItem[]>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  const supabase = await createClient();
  const result = await listDocumentCollaborators(supabase, user.id, documentId);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return { ok: true, data: result.data };
}

export async function shareDocumentAction(input: {
  documentId: string;
  email: string;
  permission: DocumentPermission;
}): Promise<ActionResponse<CollaboratorItem>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  const supabase = await createClient();
  const result = await shareDocumentByEmail(supabase, user.id, input);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath(`/documents/${input.documentId}`);
  revalidatePath("/dashboard");
  return { ok: true, data: result.data };
}

export async function updateSharePermissionAction(input: {
  documentId: string;
  shareId: string;
  permission: DocumentPermission;
}): Promise<ActionResponse<{ id: string; permission: DocumentPermission }>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  const supabase = await createClient();
  const result = await updateSharePermission(supabase, user.id, input);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath(`/documents/${input.documentId}`);
  return { ok: true, data: result.data };
}

export async function revokeShareAction(input: {
  documentId: string;
  shareId: string;
}): Promise<ActionResponse<{ id: string }>> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }

  const supabase = await createClient();
  const result = await revokeDocumentShare(supabase, user.id, input);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath(`/documents/${input.documentId}`);
  revalidatePath("/dashboard");
  return { ok: true, data: result.data };
}
