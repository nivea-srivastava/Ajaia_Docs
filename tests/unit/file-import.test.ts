import { describe, expect, it } from "vitest";
import {
  convertImportedTextToTiptapJson,
  markdownToTiptapJson,
  parseImportFile,
  plainTextToTiptapJson,
} from "@/lib/utils/file-import";
import {
  MAX_IMPORT_FILE_SIZE_BYTES,
  extractDocumentTitleFromFilename,
  validateImportFileMeta,
} from "@/lib/validations/import";

describe("File import validation", () => {
  it("accepts valid .txt and .md files and derives initial document title", () => {
    const txtCheck = validateImportFileMeta({
      name: "Meeting Notes.txt",
      type: "text/plain",
      size: 256,
    });
    expect(txtCheck).toEqual({
      ok: true,
      extension: ".txt",
      initialTitle: "Meeting Notes",
    });

    // Browsers on Windows often send an empty MIME type for .md files
    const mdCheck = validateImportFileMeta({
      name: "Architecture Spec.md",
      type: "",
      size: 1024,
    });
    expect(mdCheck).toEqual({
      ok: true,
      extension: ".md",
      initialTitle: "Architecture Spec",
    });

    expect(extractDocumentTitleFromFilename("notes.MD")).toBe("notes");
  });

  it("rejects unsupported extensions, mismatched MIME types, empty files, and oversized files", () => {
    const pdf = validateImportFileMeta({
      name: "contract.pdf",
      type: "application/pdf",
      size: 1000,
    });
    expect(pdf.ok).toBe(false);

    const htmlSpoof = validateImportFileMeta({
      name: "evil.txt",
      type: "text/html",
      size: 200,
    });
    expect(htmlSpoof.ok).toBe(false);

    const empty = validateImportFileMeta({
      name: "empty.md",
      type: "text/markdown",
      size: 0,
    });
    expect(empty.ok).toBe(false);

    const tooLarge = validateImportFileMeta({
      name: "huge.txt",
      type: "text/plain",
      size: MAX_IMPORT_FILE_SIZE_BYTES + 1,
    });
    expect(tooLarge.ok).toBe(false);
  });

  it("rejects files containing binary null bytes", () => {
    expect(() =>
      convertImportedTextToTiptapJson("hello\u0000world", ".txt"),
    ).toThrow(/binary data/i);
  });

  it("converts plain text into structured Tiptap paragraphs", () => {
    const doc = plainTextToTiptapJson("First paragraph.\nLine two.\n\nSecond paragraph.");
    expect(doc.type).toBe("doc");
    expect(doc.content).toHaveLength(2);
    expect(doc.content?.[0].type).toBe("paragraph");
    expect(doc.content?.[0].content).toEqual([
      { type: "text", text: "First paragraph." },
      { type: "hardBreak" },
      { type: "text", text: "Line two." },
    ]);
  });

  it("converts Markdown into Tiptap JSON preserving headings, emphasis, and lists", () => {
    const md = [
      "# Project Brief",
      "",
      "This has **bold** and *italic* text.",
      "",
      "- Alpha",
      "- Beta",
      "",
      "1. Step one",
      "2. Step two",
    ].join("\n");

    const doc = markdownToTiptapJson(md);
    expect(doc.type).toBe("doc");
    expect(doc.content?.[0]).toMatchObject({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Project Brief" }],
    });

    const para = doc.content?.[1];
    expect(para?.type).toBe("paragraph");
    expect(para?.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "text", text: "bold", marks: [{ type: "bold" }] }),
        expect.objectContaining({ type: "text", text: "italic", marks: [{ type: "italic" }] }),
      ]),
    );

    expect(doc.content?.[2].type).toBe("bulletList");
    expect(doc.content?.[3].type).toBe("orderedList");
  });

  it("parses a valid File object end-to-end", async () => {
    const file = new File(["# Welcome\n\nHello **Ajaia**!"], "welcome-doc.md", {
      type: "text/markdown",
    });
    const parsed = await parseImportFile(file);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.title).toBe("welcome-doc");
      expect(parsed.content.type).toBe("doc");
      expect(parsed.content.content?.[0].type).toBe("heading");
    }
  });

  it("neutralizes inline HTML/script tags in Markdown into plain text nodes", () => {
    const doc = markdownToTiptapJson('<script>alert("xss")</script>\n\nNormal text');
    expect(doc.type).toBe("doc");
    const serialized = JSON.stringify(doc);
    expect(serialized).toContain('alert(\\"xss\\")');
    expect(doc.content?.every((node) => node.type === "paragraph")).toBe(true);
  });
});
