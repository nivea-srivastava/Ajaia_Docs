"use client";

import * as React from "react";
import type { TiptapDocumentContent } from "@/types/database";
import type { SaveStatus } from "@/types/document";

interface UseAutosaveOptions {
  documentId: string;
  initialVersion: number;
  initialUpdatedAt: string;
  canEdit: boolean;
  debounceMs?: number;
}

interface UseAutosaveReturn {
  status: SaveStatus;
  errorMessage: string | null;
  version: number;
  lastSavedAt: string;
  hasPendingChanges: boolean;
  scheduleSave: (content: TiptapDocumentContent) => void;
  saveNow: (content?: TiptapDocumentContent) => Promise<void>;
  syncVersion: (nextVersion: number, nextUpdatedAt: string) => void;
  resetVersion: (nextVersion: number, nextUpdatedAt: string) => void;
}

export function useAutosave({
  documentId,
  initialVersion,
  initialUpdatedAt,
  canEdit,
  debounceMs = 800,
}: UseAutosaveOptions): UseAutosaveReturn {
  const [status, setStatus] = React.useState<SaveStatus>("idle");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState<number>(initialVersion);
  const [lastSavedAt, setLastSavedAt] = React.useState<string>(initialUpdatedAt);
  const [hasPendingChanges, setHasPendingChanges] = React.useState(false);

  const versionRef = React.useRef<number>(initialVersion);
  const inFlightRef = React.useRef<boolean>(false);
  const queuedContentRef = React.useRef<TiptapDocumentContent | null>(null);
  const lastFailedContentRef = React.useRef<TiptapDocumentContent | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflictLockedRef = React.useRef<boolean>(false);
  const mountedRef = React.useRef<boolean>(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (queuedContentRef.current || inFlightRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const flushSave = React.useCallback(async () => {
    if (!canEdit || conflictLockedRef.current || inFlightRef.current) return;

    inFlightRef.current = true;

    try {
      while (!conflictLockedRef.current) {
        const payload =
          queuedContentRef.current ?? lastFailedContentRef.current;
        if (!payload) break;

        queuedContentRef.current = null;
        lastFailedContentRef.current = null;

        if (mountedRef.current) {
          setStatus("saving");
          setErrorMessage(null);
        }

        try {
          const response = await fetch(`/api/documents/${documentId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: payload,
              expectedVersion: versionRef.current,
            }),
          });

          const body = (await response.json().catch(() => ({}))) as {
            version?: number;
            updatedAt?: string;
            error?: string;
            code?: string;
          };

          if (!response.ok) {
            if (response.status === 409 || body.code === "CONFLICT") {
              conflictLockedRef.current = true;
              lastFailedContentRef.current = payload;
              if (mountedRef.current) {
                setStatus("conflict");
                setErrorMessage(
                  body.error ??
                    "This document was modified elsewhere. Reload the latest version before saving.",
                );
                setHasPendingChanges(true);
              }
              break;
            }

            lastFailedContentRef.current = payload;
            if (mountedRef.current) {
              setStatus("error");
              setErrorMessage(
                body.error ?? "Failed to save changes. Please retry.",
              );
              setHasPendingChanges(true);
            }
            break;
          }

          if (typeof body.version === "number") {
            versionRef.current = body.version;
            if (mountedRef.current) {
              setVersion(body.version);
            }
          }
          if (typeof body.updatedAt === "string" && mountedRef.current) {
            setLastSavedAt(body.updatedAt);
          }

          if (mountedRef.current) {
            const stillQueued = Boolean(queuedContentRef.current);
            setHasPendingChanges(stillQueued);
            if (!stillQueued) {
              setStatus("saved");
            }
          }
        } catch {
          lastFailedContentRef.current = payload;
          if (mountedRef.current) {
            setStatus("error");
            setErrorMessage(
              "Network error while saving. Your edits remain in the editor—click Retry.",
            );
            setHasPendingChanges(true);
          }
          break;
        }
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [canEdit, documentId]);

  const scheduleSave = React.useCallback(
    (content: TiptapDocumentContent) => {
      if (!canEdit) return;
      queuedContentRef.current = content;
      setHasPendingChanges(true);

      if (conflictLockedRef.current) {
        return;
      }

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void flushSave();
      }, debounceMs);
    },
    [canEdit, debounceMs, flushSave],
  );

  const saveNow = React.useCallback(
    async (content?: TiptapDocumentContent) => {
      if (!canEdit) return;
      if (content) {
        queuedContentRef.current = content;
      }
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      await flushSave();
    },
    [canEdit, flushSave],
  );

  const syncVersion = React.useCallback(
    (nextVersion: number, nextUpdatedAt: string) => {
      versionRef.current = nextVersion;
      setVersion(nextVersion);
      setLastSavedAt(nextUpdatedAt);
    },
    [],
  );

  const resetVersion = React.useCallback(
    (nextVersion: number, nextUpdatedAt: string) => {
      versionRef.current = nextVersion;
      conflictLockedRef.current = false;
      queuedContentRef.current = null;
      lastFailedContentRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setVersion(nextVersion);
      setLastSavedAt(nextUpdatedAt);
      setStatus("idle");
      setErrorMessage(null);
      setHasPendingChanges(false);
    },
    [],
  );

  return {
    status,
    errorMessage,
    version,
    lastSavedAt,
    hasPendingChanges,
    scheduleSave,
    saveNow,
    syncVersion,
    resetVersion,
  };
}
