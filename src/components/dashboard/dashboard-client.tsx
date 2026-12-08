"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Menu,
  Pencil,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  createDocumentAction,
  deleteDocumentAction,
} from "@/app/dashboard/actions";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { UserMenu } from "@/components/common/user-menu";
import { ImportDialog } from "@/components/dashboard/import-dialog";
import { RenameDialog } from "@/components/dashboard/rename-dialog";
import { ShareModal } from "@/components/sharing/share-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toaster";
import {
  formatExactTimestamp,
  formatRelativeTimestamp,
} from "@/lib/utils/format-date";
import type { DocumentListItem } from "@/types/document";

type SectionFilter = "all" | "owned" | "shared";
type SortOption = "updated_desc" | "title_asc" | "created_desc";

interface DashboardClientProps {
  initialOwned: DocumentListItem[];
  initialShared: DocumentListItem[];
  userDisplayName: string;
  userEmail: string;
  initialLoadError?: string;
}

function sortDocuments(
  docs: DocumentListItem[],
  sortBy: SortOption,
): DocumentListItem[] {
  const copy = [...docs];
  copy.sort((a, b) => {
    if (sortBy === "title_asc") {
      return a.title.localeCompare(b.title);
    }
    if (sortBy === "created_desc") {
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  return copy;
}

function filterDocuments(
  docs: DocumentListItem[],
  query: string,
): DocumentListItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return docs;

  return docs.filter((doc) => {
    const inTitle = doc.title.toLowerCase().includes(trimmed);
    const inOwnerEmail = (doc.ownerEmail ?? "").toLowerCase().includes(trimmed);
    const inOwnerName = (doc.ownerName ?? "").toLowerCase().includes(trimmed);
    return inTitle || inOwnerEmail || inOwnerName;
  });
}

export function DashboardClient({
  initialOwned,
  initialShared,
  userDisplayName,
  userEmail,
  initialLoadError,
}: DashboardClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [ownedDocs, setOwnedDocs] =
    React.useState<DocumentListItem[]>(initialOwned);
  const [sharedDocs] = React.useState<DocumentListItem[]>(initialShared);

  const [section, setSection] = React.useState<SectionFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [sortBy, setSortBy] = React.useState<SortOption>("updated_desc");
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const [isCreating, setIsCreating] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(
    initialLoadError ?? null,
  );

  const [importOpen, setImportOpen] = React.useState(false);
  const [renameTarget, setRenameTarget] =
    React.useState<DocumentListItem | null>(null);
  const [shareTarget, setShareTarget] =
    React.useState<DocumentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<DocumentListItem | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const filteredOwned = React.useMemo(
    () => sortDocuments(filterDocuments(ownedDocs, searchQuery), sortBy),
    [ownedDocs, searchQuery, sortBy],
  );

  const filteredShared = React.useMemo(
    () => sortDocuments(filterDocuments(sharedDocs, searchQuery), sortBy),
    [sharedDocs, searchQuery, sortBy],
  );

  const recentDocs = React.useMemo(() => {
    const combined = [...ownedDocs, ...sharedDocs];
    combined.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    return combined.slice(0, 3);
  }, [ownedDocs, sharedDocs]);

  async function handleCreateDocument() {
    setActionError(null);
    setIsCreating(true);
    const res = await createDocumentAction();
    if (!res.ok) {
      setActionError(res.error);
      toast(res.error, "error");
      setIsCreating(false);
      return;
    }
    router.push(`/documents/${res.data.id}`);
  }

  function handleRenamed(
    documentId: string,
    newTitle: string,
    updatedAt: string,
  ) {
    setOwnedDocs((prev) =>
      prev.map((doc) =>
        doc.id === documentId ? { ...doc, title: newTitle, updatedAt } : doc,
      ),
    );
    toast(`Renamed to "${newTitle}".`, "success");
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setActionError(null);

    const deletedTitle = deleteTarget.title;
    const res = await deleteDocumentAction(deleteTarget.id);
    if (!res.ok) {
      setActionError(res.error);
      toast(res.error, "error");
      setIsDeleting(false);
      return;
    }

    setOwnedDocs((prev) => prev.filter((doc) => doc.id !== deleteTarget.id));
    setIsDeleting(false);
    setDeleteTarget(null);
    toast(`Deleted "${deletedTitle}".`, "success");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white shadow-xs">
              <FileText className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-neutral-900">
              Ajaia Docs
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2">
          <Button
            type="button"
            className="w-full justify-start"
            onClick={() => void handleCreateDocument()}
            disabled={isCreating}
          >
            {isCreating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FilePlus2 className="h-4 w-4" />
            )}
            New Document
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              setImportOpen(true);
              setMobileMenuOpen(false);
            }}
          >
            <FileUp className="h-4 w-4" />
            Import .txt / .md
          </Button>
        </div>

        <nav className="space-y-1" aria-label="Document sections">
          <button
            type="button"
            onClick={() => {
              setSection("all");
              setMobileMenuOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              section === "all"
                ? "bg-neutral-900 text-white"
                : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FolderOpen className="h-4 w-4" />
              All Documents
            </span>
            <span
              className={`text-xs ${
                section === "all" ? "text-neutral-300" : "text-neutral-400"
              }`}
            >
              {ownedDocs.length + sharedDocs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection("owned");
              setMobileMenuOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              section === "owned"
                ? "bg-neutral-900 text-white"
                : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FileText className="h-4 w-4" />
              My Documents
            </span>
            <span
              className={`text-xs ${
                section === "owned" ? "text-neutral-300" : "text-neutral-400"
              }`}
            >
              {ownedDocs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection("shared");
              setMobileMenuOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              section === "shared"
                ? "bg-neutral-900 text-white"
                : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Users className="h-4 w-4" />
              Shared With Me
            </span>
            <span
              className={`text-xs ${
                section === "shared" ? "text-neutral-300" : "text-neutral-400"
              }`}
            >
              {sharedDocs.length}
            </span>
          </button>
        </nav>
      </div>

      <div className="pt-4">
        <UserMenu displayName={userDisplayName} email={userEmail} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-neutral-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-neutral-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2.5 px-4 py-3 sm:flex-nowrap sm:gap-3 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 lg:hidden cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-neutral-400" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents..."
                aria-label="Search documents"
                className="pl-9 bg-neutral-50 border-neutral-200"
              />
            </div>

            <select
              aria-label="Sort documents"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-10 shrink-0 rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
            >
              <option value="updated_desc">Last modified</option>
              <option value="title_asc">Title (A–Z)</option>
              <option value="created_desc">Newest created</option>
            </select>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                {section === "all"
                  ? "Workspace"
                  : section === "owned"
                    ? "My Documents"
                    : "Shared With Me"}
              </h1>
              <p className="text-sm text-neutral-500">
                Create, import, and collaborate on structured documents.
              </p>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setImportOpen(true)}
              >
                <FileUp className="h-4 w-4" />
                Import
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleCreateDocument()}
                disabled={isCreating}
              >
                {isCreating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FilePlus2 className="h-4 w-4" />
                )}
                New
              </Button>
            </div>
          </div>

          {actionError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {actionError}
            </div>
          ) : null}

          {section === "all" && !searchQuery && recentDocs.length > 0 ? (
            <section className="space-y-3" aria-label="Recent documents">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                Recent
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {recentDocs.map((doc) => (
                  <Link
                    key={`recent-${doc.id}`}
                    href={`/documents/${doc.id}`}
                    className="group rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs transition-all hover:border-neutral-300 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 group-hover:bg-neutral-900 group-hover:text-white transition-colors">
                        <FileText className="h-4 w-4" />
                      </div>
                      <Badge
                        variant={
                          doc.role === "owner"
                            ? "owner"
                            : doc.role === "editor"
                              ? "editor"
                              : "viewer"
                        }
                      >
                        {doc.role}
                      </Badge>
                    </div>
                    <p className="mt-3 truncate text-sm font-medium text-neutral-900 group-hover:underline">
                      {doc.title}
                    </p>
                    <p
                      className="mt-1 text-xs text-neutral-500"
                      title={formatExactTimestamp(doc.updatedAt)}
                    >
                      Updated {formatRelativeTimestamp(doc.updatedAt)}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {section === "all" || section === "owned" ? (
            <DocumentSection
              title="My Documents"
              emptyTitle={
                searchQuery
                  ? "No owned documents match your search"
                  : "No documents yet"
              }
              emptyDescription={
                searchQuery
                  ? "Try clearing your search query."
                  : "Create a blank document or import a .txt / .md file to get started."
              }
              documents={filteredOwned}
              onRename={(doc) => setRenameTarget(doc)}
              onShare={(doc) => setShareTarget(doc)}
              onDelete={(doc) => setDeleteTarget(doc)}
              showCreateCta={!searchQuery}
              onCreate={() => void handleCreateDocument()}
              isCreating={isCreating}
            />
          ) : null}

          {section === "all" || section === "shared" ? (
            <DocumentSection
              title="Shared With Me"
              emptyTitle={
                searchQuery
                  ? "No shared documents match your search"
                  : "Nothing shared with you yet"
              }
              emptyDescription={
                searchQuery
                  ? "Try clearing your search query."
                  : "Documents another user shares with your email address will appear here."
              }
              documents={filteredShared}
            />
          ) : null}
        </main>
      </div>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />

      {renameTarget ? (
        <RenameDialog
          key={renameTarget.id}
          open={Boolean(renameTarget)}
          onOpenChange={(open) => {
            if (!open) setRenameTarget(null);
          }}
          documentId={renameTarget.id}
          currentTitle={renameTarget.title}
          onRenamed={handleRenamed}
        />
      ) : null}

      {shareTarget ? (
        <ShareModal
          open={Boolean(shareTarget)}
          onOpenChange={(open) => {
            if (!open) setShareTarget(null);
          }}
          documentId={shareTarget.id}
          documentTitle={shareTarget.title}
          isOwner={shareTarget.role === "owner"}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete document?"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.title}"? Collaborators will also lose access. This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete document"
        isLoading={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

interface DocumentSectionProps {
  title: string;
  documents: DocumentListItem[];
  emptyTitle: string;
  emptyDescription: string;
  onRename?: (doc: DocumentListItem) => void;
  onShare?: (doc: DocumentListItem) => void;
  onDelete?: (doc: DocumentListItem) => void;
  showCreateCta?: boolean;
  onCreate?: () => void;
  isCreating?: boolean;
}

function DocumentSection({
  title,
  documents,
  emptyTitle,
  emptyDescription,
  onRename,
  onShare,
  onDelete,
  showCreateCta,
  onCreate,
  isCreating,
}: DocumentSectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
          {title}
        </h2>
        <span className="text-xs text-neutral-400">{documents.length}</span>
      </div>

      {documents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white px-6 py-10 text-center">
          <FileText className="mx-auto mb-3 h-7 w-7 text-neutral-300" />
          <p className="text-sm font-medium text-neutral-900">{emptyTitle}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-neutral-500">
            {emptyDescription}
          </p>
          {showCreateCta && onCreate ? (
            <Button
              type="button"
              size="sm"
              className="mt-4"
              onClick={onCreate}
              disabled={isCreating}
            >
              <FilePlus2 className="h-4 w-4" />
              Create first document
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xs">
          {documents.map((doc) => {
            const isOwner = doc.role === "owner";
            return (
              <div
                key={doc.id}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-50/70 sm:flex-row sm:items-center"
              >
                <Link
                  href={`/documents/${doc.id}`}
                  className="flex min-w-0 flex-1 items-start gap-3 group"
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 group-hover:border-neutral-300 group-hover:bg-white">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-neutral-900 group-hover:underline">
                        {doc.title}
                      </span>
                      <Badge
                        variant={
                          doc.role === "owner"
                            ? "owner"
                            : doc.role === "editor"
                              ? "editor"
                              : "viewer"
                        }
                      >
                        {doc.role}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                      <span
                        className="inline-flex items-center gap-1"
                        title={formatExactTimestamp(doc.updatedAt)}
                      >
                        <Clock className="h-3 w-3" />
                        Updated {formatRelativeTimestamp(doc.updatedAt)}
                      </span>
                      {!isOwner && (doc.ownerName || doc.ownerEmail) ? (
                        <span>
                          Owner: {doc.ownerName || doc.ownerEmail}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>

                {isOwner ? (
                  <div className="flex items-center gap-1 self-end sm:self-center">
                    {onShare ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onShare(doc)}
                        aria-label={`Share ${doc.title}`}
                        title="Share document"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Share</span>
                      </Button>
                    ) : null}
                    {onRename ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onRename(doc)}
                        aria-label={`Rename ${doc.title}`}
                        title="Rename document"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Rename</span>
                      </Button>
                    ) : null}
                    {onDelete ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onDelete(doc)}
                        aria-label={`Delete ${doc.title}`}
                        title="Delete document"
                        className="h-8 w-8 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
