"use client";

import * as React from "react";
import Link from "next/link";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CloudAlert,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Share2,
} from "lucide-react";
import { renameDocumentAction } from "@/app/dashboard/actions";
import { EditorToolbar } from "@/components/editor/editor-toolbar";
import { ShareModal } from "@/components/sharing/share-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { useAutosave } from "@/hooks/use-autosave";
import { formatExactTimestamp, formatRelativeTimestamp } from "@/lib/utils/format-date";
import type { TiptapDocumentContent } from "@/types/database";
import type { DocumentDetail } from "@/types/document";

interface DocumentEditorProps {
  initialDocument: DocumentDetail;
}

export function DocumentEditor({ initialDocument }: DocumentEditorProps) {
  const { toast } = useToast();
  const isOwner = initialDocument.role === "owner";
  const canEdit =
    initialDocument.role === "owner" || initialDocument.role === "editor";

  const [title, setTitle] = React.useState(initialDocument.title);
  const [savedTitle, setSavedTitle] = React.useState(initialDocument.title);
  const [titleError, setTitleError] = React.useState<string | null>(null);
  const [isRenaming, setIsRenaming] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [isReloading, setIsReloading] = React.useState(false);
  const [wordCount, setWordCount] = React.useState(0);
  const [charCount, setCharCount] = React.useState(0);

  const skipNextBlurCommitRef = React.useRef(false);

  const {
    status,
    errorMessage,
    version,
    lastSavedAt,
    hasPendingChanges,
    scheduleSave,
    saveNow,
    syncVersion,
    resetVersion,
  } = useAutosave({
    documentId: initialDocument.id,
    initialVersion: initialDocument.version,
    initialUpdatedAt: initialDocument.updatedAt,
    canEdit,
  });

  const suppressNextUpdateRef = React.useRef(false);

  const updateCounts = React.useCallback((plainText: string) => {
    const trimmed = plainText.trim();
    setCharCount(plainText.length);
    setWordCount(trimmed ? trimmed.split(/\s+/).length : 0);
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    editable: canEdit,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder: canEdit
          ? "Start writing your document..."
          : "This document is empty.",
      }),
    ],
    content: initialDocument.content,
    editorProps: {
      attributes: {
        class: "tiptap-prose",
        "aria-label": "Document editor",
      },
    },
    onCreate: ({ editor: instance }) => {
      updateCounts(instance.getText());
    },
    onUpdate: ({ editor: instance }) => {
      updateCounts(instance.getText());
      if (suppressNextUpdateRef.current) {
        suppressNextUpdateRef.current = false;
        return;
      }
      if (!canEdit) return;
      const json = instance.getJSON() as TiptapDocumentContent;
      scheduleSave(json);
    },
  });

  // Cmd/Ctrl + S immediate save shortcut
  React.useEffect(() => {
    if (!canEdit || !editor) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        const json = editor.getJSON() as TiptapDocumentContent;
        void saveNow(json);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, editor, saveNow]);

  async function commitRename() {
    if (!isOwner) return;
    if (skipNextBlurCommitRef.current) {
      skipNextBlurCommitRef.current = false;
      return;
    }

    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(savedTitle);
      setTitleError("Document title cannot be empty.");
      return;
    }
    if (trimmed === savedTitle) {
      setTitle(savedTitle);
      setTitleError(null);
      return;
    }

    setIsRenaming(true);
    setTitleError(null);

    // Flush any pending body edits before renaming so version stays synchronized
    if (hasPendingChanges && editor) {
      await saveNow(editor.getJSON() as TiptapDocumentContent);
    }

    const res = await renameDocumentAction({
      documentId: initialDocument.id,
      title: trimmed,
    });

    if (!res.ok) {
      setTitleError(res.error);
      setTitle(savedTitle);
      setIsRenaming(false);
      toast(res.error, "error");
      return;
    }

    setTitle(res.data.title);
    setSavedTitle(res.data.title);
    syncVersion(res.data.version, res.data.updatedAt);
    setIsRenaming(false);
    toast("Document renamed.", "success");
  }

  async function handleReloadLatest() {
    if (!editor) return;
    setIsReloading(true);
    try {
      const response = await fetch(`/api/documents/${initialDocument.id}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        toast("Failed to reload latest document.", "error");
        setIsReloading(false);
        return;
      }
      const data = (await response.json()) as { document?: DocumentDetail };
      if (data.document) {
        suppressNextUpdateRef.current = true;
        editor.commands.setContent(data.document.content, {
          emitUpdate: false,
        });
        updateCounts(editor.getText());
        setTitle(data.document.title);
        setSavedTitle(data.document.title);
        resetVersion(data.document.version, data.document.updatedAt);
        toast("Loaded latest document version.", "info");
      }
    } finally {
      setIsReloading(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-100/70 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
              title="Back to dashboard"
              aria-label="Back to dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-900 text-white sm:flex">
              <FileText className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1">
              {isOwner ? (
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (titleError) setTitleError(null);
                  }}
                  onBlur={() => void commitRename()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                    if (e.key === "Escape") {
                      skipNextBlurCommitRef.current = true;
                      setTitle(savedTitle);
                      setTitleError(null);
                      e.currentTarget.blur();
                    }
                  }}
                  maxLength={255}
                  disabled={isRenaming}
                  aria-label="Document title"
                  className="w-full max-w-md truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-neutral-900 transition-colors hover:border-neutral-200 focus:border-neutral-300 focus:bg-white focus:outline-none sm:text-base"
                />
              ) : (
                <h1 className="truncate text-sm font-semibold text-neutral-900 sm:text-base">
                  {title}
                </h1>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <SaveStatusPill
              canEdit={canEdit}
              status={status}
              hasPendingChanges={hasPendingChanges}
              lastSavedAt={lastSavedAt}
              version={version}
              onRetry={() => {
                if (editor) {
                  void saveNow(editor.getJSON() as TiptapDocumentContent);
                }
              }}
            />

            <Badge
              variant={
                isOwner ? "owner" : canEdit ? "editor" : "viewer"
              }
              className="hidden sm:inline-flex"
            >
              {isOwner ? "Owner" : canEdit ? "Editor" : "Viewer"}
            </Badge>

            {isOwner ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setShareOpen(true)}
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </Button>
            ) : null}
          </div>
        </div>

        {canEdit ? (
          <div className="mx-auto max-w-6xl">
            <EditorToolbar
              editor={editor}
              disabled={status === "conflict"}
            />
          </div>
        ) : (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 flex items-center justify-center gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            Read-only mode: you have Viewer access to this document.
          </div>
        )}
      </header>

      {/* Banners */}
      <div className="mx-auto w-full max-w-3xl px-4 pt-4 space-y-2">
        {titleError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
          >
            {titleError}
          </div>
        ) : null}

        {status === "conflict" ? (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-medium">Version conflict detected</p>
                <p className="text-xs text-amber-800">{errorMessage}</p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleReloadLatest()}
              disabled={isReloading}
              className="shrink-0 border-amber-300 bg-white hover:bg-amber-100"
            >
              {isReloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Reload latest
            </Button>
          </div>
        ) : null}

        {status === "error" && errorMessage ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800"
          >
            <div className="flex items-center gap-2">
              <CloudAlert className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (editor) {
                  void saveNow(editor.getJSON() as TiptapDocumentContent);
                }
              }}
            >
              Retry
            </Button>
          </div>
        ) : null}
      </div>

      {/* Document Canvas */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-8">
        <div className="rounded-2xl border border-neutral-200 bg-white px-5 py-7 shadow-xs sm:px-12 sm:py-12">
          <EditorContent editor={editor} />
        </div>
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-neutral-400"
          aria-label="Document statistics"
        >
          <span>
            {wordCount} {wordCount === 1 ? "word" : "words"} · {charCount}{" "}
            {charCount === 1 ? "character" : "characters"}
          </span>
          <span title={formatExactTimestamp(lastSavedAt)}>
            Version {version} · Last saved {formatRelativeTimestamp(lastSavedAt)}
          </span>
        </div>
      </main>

      {isOwner ? (
        <ShareModal
          open={shareOpen}
          onOpenChange={setShareOpen}
          documentId={initialDocument.id}
          documentTitle={savedTitle}
          isOwner={isOwner}
        />
      ) : null}
    </div>
  );
}

interface SaveStatusPillProps {
  canEdit: boolean;
  status: string;
  hasPendingChanges: boolean;
  lastSavedAt: string;
  version: number;
  onRetry: () => void;
}

function SaveStatusPill({
  canEdit,
  status,
  hasPendingChanges,
  lastSavedAt,
  version,
  onRetry,
}: SaveStatusPillProps) {
  if (!canEdit) {
    return (
      <span className="hidden text-xs text-neutral-400 md:inline">
        Updated {formatRelativeTimestamp(lastSavedAt)}
      </span>
    );
  }

  if (status === "saving") {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600"
      >
        <Loader2 className="h-3 w-3 animate-spin" />
        Saving...
      </span>
    );
  }

  if (status === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer"
      >
        <CloudAlert className="h-3 w-3" />
        Save error · Retry
      </button>
    );
  }

  if (status === "conflict") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200">
        <AlertTriangle className="h-3 w-3" />
        Conflict
      </span>
    );
  }

  if (status === "saved") {
    return (
      <span
        role="status"
        title={`Version ${version}`}
        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200"
      >
        <Check className="h-3 w-3" />
        Saved
      </span>
    );
  }

  if (hasPendingChanges) {
    return (
      <span className="text-xs text-neutral-500">Unsaved changes...</span>
    );
  }

  return (
    <span
      title={`Version ${version}`}
      className="hidden text-xs text-neutral-400 md:inline"
    >
      Saved {formatRelativeTimestamp(lastSavedAt)}
    </span>
  );
}
