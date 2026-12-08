import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { renameDocumentAction } from "@/app/dashboard/actions";
import { DocumentEditor } from "@/components/editor/document-editor";
import type { DocumentDetail } from "@/types/document";

vi.mock("@/app/dashboard/actions", () => ({
  renameDocumentAction: vi.fn(),
}));

vi.mock("@/app/documents/[id]/actions", () => ({
  getCollaboratorsAction: vi.fn().mockResolvedValue({ ok: true, data: [] }),
  shareDocumentAction: vi.fn(),
  updateSharePermissionAction: vi.fn(),
  revokeShareAction: vi.fn(),
}));

const sampleDocument: DocumentDetail = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Q4 Architecture Plan",
  ownerId: "33333333-3333-4333-8333-333333333333",
  ownerEmail: "owner@ajaia.com",
  ownerName: "Owner User",
  version: 3,
  createdAt: "2026-12-08T10:00:00.000Z",
  updatedAt: "2026-12-08T11:00:00.000Z",
  role: "owner",
  content: {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: "Executive Summary" }],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Bold", marks: [{ type: "bold" }] },
          { type: "text", text: " and " },
          { type: "text", text: "Underlined", marks: [{ type: "underline" }] },
        ],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "First item" }] },
            ],
          },
        ],
      },
    ],
  },
};

describe("DocumentEditor formatting & role UI", () => {
  it("renders saved Tiptap JSON formatting and owner controls", () => {
    render(<DocumentEditor initialDocument={sampleDocument} />);

    expect(screen.getByLabelText("Document title")).toHaveValue(
      "Q4 Architecture Plan",
    );
    expect(screen.getByRole("toolbar", { name: "Formatting toolbar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /share/i })).toBeInTheDocument();
    expect(screen.getByText("Executive Summary")).toBeInTheDocument();
    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    expect(screen.getByText("Underlined").tagName).toBe("U");
    expect(screen.getByText("First item")).toBeInTheDocument();
  });

  it("renders read-only mode without toolbar or share button for viewers", () => {
    render(
      <DocumentEditor
        initialDocument={{ ...sampleDocument, role: "viewer" }}
      />,
    );

    expect(
      screen.getByText(/read-only mode: you have viewer access/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("toolbar", { name: "Formatting toolbar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /share/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Document title")).not.toBeInTheDocument();
    expect(screen.getByText("Q4 Architecture Plan")).toBeInTheDocument();
  });

  it("allows formatting toolbar for editors while keeping title read-only and hiding Share", () => {
    render(
      <DocumentEditor
        initialDocument={{ ...sampleDocument, role: "editor" }}
      />,
    );

    expect(
      screen.getByRole("toolbar", { name: "Formatting toolbar" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Document title")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /share/i }),
    ).not.toBeInTheDocument();
  });

  it("reverts title without calling renameDocumentAction when Escape is pressed", () => {
    const renameMock = vi.mocked(renameDocumentAction);
    renameMock.mockClear();

    render(<DocumentEditor initialDocument={sampleDocument} />);
    const titleInput = screen.getByLabelText("Document title");
    fireEvent.change(titleInput, { target: { value: "Temporary Draft" } });
    fireEvent.keyDown(titleInput, { key: "Escape" });
    fireEvent.blur(titleInput);

    expect(titleInput).toHaveValue("Q4 Architecture Plan");
    expect(renameMock).not.toHaveBeenCalled();
  });
});
