export const MAX_IMPORT_FILE_SIZE_BYTES = 1024 * 1024; // 1 MB

export const SUPPORTED_IMPORT_EXTENSIONS = [".txt", ".md"] as const;
export type SupportedImportExtension =
  (typeof SUPPORTED_IMPORT_EXTENSIONS)[number];

const ALLOWED_MIME_TYPES_BY_EXTENSION: Record<
  SupportedImportExtension,
  readonly string[]
> = {
  ".txt": ["text/plain", ""],
  ".md": ["text/markdown", "text/x-markdown", "text/plain", ""],
};

export interface ImportFileMeta {
  name: string;
  type: string;
  size: number;
}

export type ImportFileMetaValidationResult =
  | {
      ok: true;
      extension: SupportedImportExtension;
      initialTitle: string;
    }
  | {
      ok: false;
      error: string;
    };

export function extractDocumentTitleFromFilename(filename: string): string {
  const baseName = filename.trim().replace(/\.(txt|md)$/i, "").trim();
  if (!baseName) {
    return "Imported Document";
  }
  return baseName.slice(0, 255);
}

export function validateImportFileMeta(
  file: ImportFileMeta,
): ImportFileMetaValidationResult {
  const trimmedName = file.name.trim();
  const lowerName = trimmedName.toLowerCase();

  const extension = SUPPORTED_IMPORT_EXTENSIONS.find((ext) =>
    lowerName.endsWith(ext),
  );

  if (!extension) {
    return {
      ok: false,
      error:
        "Unsupported file type. Only plain text (.txt) and Markdown (.md) files are allowed.",
    };
  }

  const normalizedMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  const allowedMimes = ALLOWED_MIME_TYPES_BY_EXTENSION[extension];

  if (!allowedMimes.includes(normalizedMime)) {
    return {
      ok: false,
      error: `Invalid MIME type "${file.type}" for ${extension} file. Please upload a valid text or Markdown file.`,
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: "The selected file is empty.",
    };
  }

  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: "File is too large. Maximum supported file size is 1 MB.",
    };
  }

  return {
    ok: true,
    extension,
    initialTitle: extractDocumentTitleFromFilename(trimmedName),
  };
}
