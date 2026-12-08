import { z } from "zod";
import type { TiptapDocumentContent, TiptapNode } from "@/types/database";

export const DEFAULT_DOCUMENT_TITLE = "Untitled Document";

export const DEFAULT_DOCUMENT_CONTENT: TiptapDocumentContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const documentIdSchema = z.string().uuid("Invalid document ID.");

export const documentTitleSchema = z
  .string()
  .trim()
  .min(1, "Document title cannot be empty.")
  .max(255, "Document title must be 255 characters or less.");

const tiptapMarkSchema = z.object({
  type: z.string().min(1),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

const tiptapNodeSchema: z.ZodType<TiptapNode> = z.lazy(() =>
  z.object({
    type: z.string().min(1),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(tiptapNodeSchema).optional(),
    marks: z.array(tiptapMarkSchema).optional(),
    text: z.string().optional(),
  }),
);

export const tiptapDocumentSchema: z.ZodType<TiptapDocumentContent> = z.object({
  type: z.literal("doc"),
  content: z.array(tiptapNodeSchema).optional(),
});

export const createDocumentSchema = z.object({
  title: documentTitleSchema.optional(),
  content: tiptapDocumentSchema.optional(),
});

export const renameDocumentSchema = z.object({
  documentId: documentIdSchema,
  title: documentTitleSchema,
});

export const autosaveDocumentSchema = z.object({
  content: tiptapDocumentSchema,
  expectedVersion: z.number().int().min(1, "Invalid document version."),
});
