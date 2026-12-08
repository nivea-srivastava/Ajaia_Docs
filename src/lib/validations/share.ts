import { z } from "zod";
import { documentIdSchema } from "./document";

export const sharePermissionSchema = z.enum(["viewer", "editor"]);

export const shareDocumentSchema = z.object({
  documentId: documentIdSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid user email address."),
  permission: sharePermissionSchema,
});

export const updateShareSchema = z.object({
  documentId: documentIdSchema,
  shareId: z.string().uuid("Invalid share ID."),
  permission: sharePermissionSchema,
});

export const revokeShareSchema = z.object({
  documentId: documentIdSchema,
  shareId: z.string().uuid("Invalid share ID."),
});
