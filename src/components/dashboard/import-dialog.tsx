"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, FileUp, Loader2 } from "lucide-react";
import { createDocumentAction } from "@/app/dashboard/actions";
import { parseImportFile } from "@/lib/utils/file-import";
import { SUPPORTED_IMPORT_EXTENSIONS } from "@/lib/validations/import";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ImportDialog({ open, onOpenChange }: ImportDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setSelectedFile(null);
      setError(null);
      setIsDragging(false);
    }
    onOpenChange(nextOpen);
  }

  function handleFileSelected(file: File | undefined | null) {
    setError(null);
    if (!file) return;
    setSelectedFile(file);
  }

  async function handleImport() {
    if (!selectedFile) {
      setError("Please select a .txt or .md file to import.");
      return;
    }

    setIsImporting(true);
    setError(null);

    const parsed = await parseImportFile(selectedFile);
    if (!parsed.ok) {
      setError(parsed.error);
      setIsImporting(false);
      return;
    }

    const res = await createDocumentAction({
      title: parsed.title,
      content: parsed.content,
    });

    if (!res.ok) {
      setError(res.error);
      setIsImporting(false);
      return;
    }

    toast(`Imported "${res.data.title}".`, "success");
    onOpenChange(false);
    router.push(`/documents/${res.data.id}`);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogHeader>
        <DialogTitle>Import document</DialogTitle>
        <DialogDescription>
          Upload a plain text (<code>.txt</code>) or Markdown (<code>.md</code>)
          file up to 1 MB. The filename will be used as the initial document
          title.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileSelected(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            isDragging
              ? "border-neutral-900 bg-neutral-100"
              : "border-neutral-200 bg-neutral-50 hover:border-neutral-300 hover:bg-neutral-100/70"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={SUPPORTED_IMPORT_EXTENSIONS.join(",")}
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />

          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-xs border border-neutral-200">
            <FileUp className="h-5 w-5 text-neutral-700" />
          </div>

          {selectedFile ? (
            <div className="space-y-1">
              <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-neutral-900">
                <FileText className="h-4 w-4 text-neutral-600" />
                {selectedFile.name}
              </p>
              <p className="text-xs text-neutral-500">
                {(selectedFile.size / 1024).toFixed(1)} KB — click to choose a
                different file
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-neutral-900">
                Click to upload or drag and drop
              </p>
              <p className="text-xs text-neutral-500">
                Supported formats: .txt, .md (Max 1 MB)
              </p>
            </div>
          )}
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => handleOpenChange(false)}
          disabled={isImporting}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => void handleImport()}
          disabled={!selectedFile || isImporting}
        >
          {isImporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Importing...
            </>
          ) : (
            "Import & Open"
          )}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
