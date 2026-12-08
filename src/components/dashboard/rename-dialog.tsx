"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { renameDocumentAction } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface RenameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  currentTitle: string;
  onRenamed: (documentId: string, newTitle: string, updatedAt: string) => void;
}

export function RenameDialog({
  open,
  onOpenChange,
  documentId,
  currentTitle,
  onRenamed,
}: RenameDialogProps) {
  const [title, setTitle] = React.useState(currentTitle);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSaving(true);

    const res = await renameDocumentAction({ documentId, title });
    if (!res.ok) {
      setError(res.error);
      setIsSaving(false);
      return;
    }

    onRenamed(res.data.id, res.data.title, res.data.updatedAt);
    setIsSaving(false);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Rename document</DialogTitle>
        <DialogDescription>
          Choose a clear title for your document.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="rename-title">Document title</Label>
          <Input
            id="rename-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={255}
            required
            autoFocus
            disabled={isSaving}
          />
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save title"
            )}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
