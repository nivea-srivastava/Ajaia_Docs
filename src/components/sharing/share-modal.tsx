"use client";

import * as React from "react";
import { Loader2, Mail, Shield, Trash2, UserPlus, Users } from "lucide-react";
import type { DocumentPermission } from "@/types/database";
import type { CollaboratorItem } from "@/types/document";
import {
  getCollaboratorsAction,
  revokeShareAction,
  shareDocumentAction,
  updateSharePermissionAction,
} from "@/app/documents/[id]/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toaster";

interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentTitle: string;
  isOwner: boolean;
}

export function ShareModal({
  open,
  onOpenChange,
  documentId,
  documentTitle,
  isOwner,
}: ShareModalProps) {
  const { toast } = useToast();
  const [collaborators, setCollaborators] = React.useState<CollaboratorItem[]>([]);
  const [isLoadingList, setIsLoadingList] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [permission, setPermission] = React.useState<DocumentPermission>("viewer");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [busyShareId, setBusyShareId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !isOwner) return;
    let cancelled = false;

    async function fetchCollaborators() {
      setIsLoadingList(true);
      const res = await getCollaboratorsAction(documentId);
      if (cancelled) return;
      if (res.ok) {
        setCollaborators(res.data);
        setError(null);
      } else {
        setError(res.error);
      }
      setIsLoadingList(false);
    }

    void fetchCollaborators();
    return () => {
      cancelled = true;
    };
  }, [open, isOwner, documentId]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setSuccess(null);
      setError(null);
      setEmail("");
    }
    onOpenChange(nextOpen);
  }

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner) return;
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    const res = await shareDocumentAction({
      documentId,
      email,
      permission,
    });

    if (!res.ok) {
      setError(res.error);
      setIsSubmitting(false);
      return;
    }

    setCollaborators((prev) => {
      const exists = prev.some((c) => c.id === res.data.id);
      if (exists) {
        return prev.map((c) => (c.id === res.data.id ? res.data : c));
      }
      return [...prev, res.data];
    });
    setEmail("");
    const msg = `Shared with ${res.data.email} as ${res.data.permission}.`;
    setSuccess(msg);
    toast(msg, "success");
    setIsSubmitting(false);
  }

  async function handleRoleChange(
    shareId: string,
    nextPermission: DocumentPermission,
  ) {
    setBusyShareId(shareId);
    setError(null);
    setSuccess(null);

    const res = await updateSharePermissionAction({
      documentId,
      shareId,
      permission: nextPermission,
    });

    if (!res.ok) {
      setError(res.error);
      setBusyShareId(null);
      return;
    }

    setCollaborators((prev) =>
      prev.map((c) =>
        c.id === shareId ? { ...c, permission: res.data.permission } : c,
      ),
    );
    toast(`Updated role to ${res.data.permission}.`, "success");
    setBusyShareId(null);
  }

  async function handleRevoke(shareId: string, collaboratorEmail: string) {
    setBusyShareId(shareId);
    setError(null);
    setSuccess(null);

    const res = await revokeShareAction({ documentId, shareId });
    if (!res.ok) {
      setError(res.error);
      setBusyShareId(null);
      return;
    }

    setCollaborators((prev) => prev.filter((c) => c.id !== shareId));
    const msg = `Removed access for ${collaboratorEmail}.`;
    setSuccess(msg);
    toast(msg, "info");
    setBusyShareId(null);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Users className="h-5 w-5 text-neutral-700" />
          Share &ldquo;{documentTitle}&rdquo;
        </DialogTitle>
        <DialogDescription>
          {isOwner
            ? "Grant registered Ajaia Docs users Viewer or Editor access by exact email address."
            : "Only the document owner can view or manage sharing permissions."}
        </DialogDescription>
      </DialogHeader>

      {!isOwner ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          You have collaborator access to this document. Contact the owner if
          permissions need to be updated.
        </div>
      ) : (
        <div className="space-y-5">
          <form onSubmit={handleInvite} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="share-email">User email address</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-neutral-400" />
                  <Input
                    id="share-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    className="pl-9"
                    required
                    disabled={isSubmitting}
                  />
                </div>
                <select
                  aria-label="Permission role"
                  value={permission}
                  onChange={(e) =>
                    setPermission(e.target.value as DocumentPermission)
                  }
                  disabled={isSubmitting}
                  className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                >
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                </select>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  Share
                </Button>
              </div>
            </div>
          </form>

          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}

          {success ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            >
              {success}
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-neutral-500">
              <span>People with access</span>
              <span>{collaborators.length}</span>
            </div>

            {isLoadingList ? (
              <div className="flex items-center justify-center rounded-xl border border-neutral-200 py-8 text-sm text-neutral-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading collaborators...
              </div>
            ) : collaborators.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 px-4 py-6 text-center text-sm text-neutral-500">
                <Shield className="mx-auto mb-2 h-5 w-5 text-neutral-400" />
                Only you have access to this private document.
              </div>
            ) : (
              <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
                {collaborators.map((collab) => {
                  const isBusy = busyShareId === collab.id;
                  return (
                    <li
                      key={collab.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-neutral-900">
                          {collab.fullName || collab.email}
                        </p>
                        {collab.fullName ? (
                          <p className="truncate text-xs text-neutral-500">
                            {collab.email}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            collab.permission === "editor" ? "editor" : "viewer"
                          }
                        >
                          {collab.permission}
                        </Badge>
                        <select
                          aria-label={`Change role for ${collab.email}`}
                          value={collab.permission}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleRoleChange(
                              collab.id,
                              e.target.value as DocumentPermission,
                            )
                          }
                          className="h-8 rounded-md border border-neutral-200 bg-white px-2 text-xs text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                        >
                          <option value="viewer">Viewer</option>
                          <option value="editor">Editor</option>
                        </select>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isBusy}
                          onClick={() =>
                            void handleRevoke(collab.id, collab.email)
                          }
                          title={`Revoke access for ${collab.email}`}
                          aria-label={`Revoke access for ${collab.email}`}
                          className="h-8 w-8 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
