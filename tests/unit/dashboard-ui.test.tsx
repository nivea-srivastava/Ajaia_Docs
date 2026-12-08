import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import type { DocumentListItem } from "@/types/document";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/app/dashboard/actions", () => ({
  createDocumentAction: vi.fn(),
  renameDocumentAction: vi.fn(),
  deleteDocumentAction: vi.fn().mockResolvedValue({ ok: true, data: { id: "1" } }),
}));

vi.mock("@/app/(auth)/actions", () => ({
  logoutAction: vi.fn(),
}));

const ownedDocs: DocumentListItem[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Product Roadmap",
    ownerId: "owner-1",
    ownerEmail: null,
    ownerName: null,
    version: 1,
    createdAt: "2026-12-08T10:00:00.000Z",
    updatedAt: "2026-12-08T11:00:00.000Z",
    role: "owner",
  },
];

const sharedDocs: DocumentListItem[] = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Design System Spec",
    ownerId: "owner-2",
    ownerEmail: "alice@ajaia.com",
    ownerName: "Alice",
    version: 2,
    createdAt: "2026-12-08T09:00:00.000Z",
    updatedAt: "2026-12-08T10:30:00.000Z",
    role: "viewer",
  },
];

describe("DashboardClient UI", () => {
  it("renders owned and shared documents separately and filters by search", () => {
    render(
      <DashboardClient
        initialOwned={ownedDocs}
        initialShared={sharedDocs}
        userDisplayName="Alex Rivera"
        userEmail="alex@ajaia.com"
      />,
    );

    expect(screen.getAllByText("Product Roadmap").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(
      screen.getAllByText("Design System Spec").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Owner: Alice")).toBeInTheDocument();

    const search = screen.getByLabelText("Search documents");
    fireEvent.change(search, { target: { value: "Roadmap" } });

    expect(screen.getByText("Product Roadmap")).toBeInTheDocument();
    expect(screen.queryByText("Design System Spec")).not.toBeInTheDocument();
  });

  it("opens delete confirmation dialog before deleting an owned document", () => {
    render(
      <DashboardClient
        initialOwned={ownedDocs}
        initialShared={sharedDocs}
        userDisplayName="Alex Rivera"
        userEmail="alex@ajaia.com"
      />,
    );

    fireEvent.click(screen.getByLabelText("Delete Product Roadmap"));
    expect(screen.getByText("Delete document?")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete document" }),
    ).toBeInTheDocument();
  });

  it("renders Recent section and switches between My Documents and Shared With Me tabs", () => {
    render(
      <DashboardClient
        initialOwned={ownedDocs}
        initialShared={sharedDocs}
        userDisplayName="Alex Rivera"
        userEmail="alex@ajaia.com"
      />,
    );

    expect(screen.getByLabelText("Recent documents")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /shared with me/i }));
    expect(screen.queryByLabelText("Recent documents")).not.toBeInTheDocument();
    expect(screen.getByText("Design System Spec")).toBeInTheDocument();
    expect(screen.queryByText("Product Roadmap")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /my documents/i }));
    expect(screen.getByText("Product Roadmap")).toBeInTheDocument();
    expect(screen.queryByText("Design System Spec")).not.toBeInTheDocument();
  });
});
