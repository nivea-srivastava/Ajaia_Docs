import type {
  DocumentPermission,
  DocumentRole,
  TiptapDocumentContent,
} from "./database";

export type SaveStatus = "idle" | "saving" | "saved" | "error" | "conflict";

export interface DocumentListItem {
  id: string;
  title: string;
  ownerId: string;
  ownerEmail: string | null;
  ownerName: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  role: DocumentRole;
}

export interface DocumentDetail {
  id: string;
  title: string;
  content: TiptapDocumentContent;
  ownerId: string;
  ownerEmail: string | null;
  ownerName: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  role: DocumentRole;
}

export interface CollaboratorItem {
  id: string;
  documentId: string;
  sharedWith: string;
  email: string;
  fullName: string | null;
  permission: DocumentPermission;
  createdAt: string;
}

export interface DashboardDocumentsResult {
  owned: DocumentListItem[];
  shared: DocumentListItem[];
}
