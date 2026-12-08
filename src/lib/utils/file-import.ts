import { marked, type Token, type Tokens } from "marked";
import type {
  TiptapDocumentContent,
  TiptapMark,
  TiptapNode,
} from "@/types/database";
import {
  validateImportFileMeta,
  type SupportedImportExtension,
} from "@/lib/validations/import";

function hasBinaryNullBytes(content: string): boolean {
  return content.includes("\u0000");
}

function appendMarks(
  nodes: TiptapNode[],
  extraMark: TiptapMark,
): TiptapNode[] {
  return nodes.map((node) => {
    if (node.type === "text") {
      const existingMarks = node.marks ?? [];
      return {
        ...node,
        marks: [...existingMarks, extraMark],
      };
    }
    if (node.content) {
      return {
        ...node,
        content: appendMarks(node.content, extraMark),
      };
    }
    return node;
  });
}

function convertInlineTokens(tokens?: Token[]): TiptapNode[] {
  if (!tokens || tokens.length === 0) {
    return [];
  }

  const result: TiptapNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "text": {
        const textToken = token as Tokens.Text;
        if (textToken.tokens && textToken.tokens.length > 0) {
          result.push(...convertInlineTokens(textToken.tokens));
        } else if (textToken.text) {
          result.push({ type: "text", text: textToken.text });
        }
        break;
      }
      case "escape": {
        const esc = token as Tokens.Escape;
        if (esc.text) {
          result.push({ type: "text", text: esc.text });
        }
        break;
      }
      case "strong": {
        const strong = token as Tokens.Strong;
        const inner = convertInlineTokens(strong.tokens);
        result.push(...appendMarks(inner, { type: "bold" }));
        break;
      }
      case "em": {
        const em = token as Tokens.Em;
        const inner = convertInlineTokens(em.tokens);
        result.push(...appendMarks(inner, { type: "italic" }));
        break;
      }
      case "del": {
        const del = token as Tokens.Del;
        const inner = convertInlineTokens(del.tokens);
        result.push(...appendMarks(inner, { type: "strike" }));
        break;
      }
      case "codespan": {
        const code = token as Tokens.Codespan;
        if (code.text) {
          result.push({
            type: "text",
            text: code.text,
            marks: [{ type: "code" }],
          });
        }
        break;
      }
      case "link": {
        const link = token as Tokens.Link;
        const inner = convertInlineTokens(link.tokens);
        if (inner.length > 0) {
          result.push(...inner);
        } else if (link.text) {
          result.push({ type: "text", text: link.text });
        }
        break;
      }
      case "br": {
        result.push({ type: "hardBreak" });
        break;
      }
      default: {
        if ("text" in token && typeof token.text === "string" && token.text) {
          result.push({ type: "text", text: token.text });
        }
        break;
      }
    }
  }

  return result;
}

function convertListItems(items: Tokens.ListItem[]): TiptapNode[] {
  return items.map((item) => {
    const blocks = convertBlockTokens(item.tokens);
    const normalizedBlocks =
      blocks.length > 0
        ? blocks
        : [
            {
              type: "paragraph",
              content: item.text ? [{ type: "text", text: item.text }] : [],
            },
          ];

    return {
      type: "listItem",
      content: normalizedBlocks,
    };
  });
}

function convertBlockTokens(tokens: Token[]): TiptapNode[] {
  const nodes: TiptapNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "space":
        break;
      case "heading": {
        const heading = token as Tokens.Heading;
        const level = Math.min(Math.max(heading.depth, 1), 3);
        const inline = convertInlineTokens(heading.tokens);
        nodes.push({
          type: "heading",
          attrs: { level },
          content: inline.length > 0 ? inline : undefined,
        });
        break;
      }
      case "paragraph": {
        const para = token as Tokens.Paragraph;
        const inline = convertInlineTokens(para.tokens);
        nodes.push({
          type: "paragraph",
          content: inline.length > 0 ? inline : undefined,
        });
        break;
      }
      case "text": {
        const textToken = token as Tokens.Text;
        const inline = textToken.tokens
          ? convertInlineTokens(textToken.tokens)
          : textToken.text
            ? [{ type: "text", text: textToken.text }]
            : [];
        if (inline.length > 0) {
          nodes.push({
            type: "paragraph",
            content: inline,
          });
        }
        break;
      }
      case "list": {
        const list = token as Tokens.List;
        const listItems = convertListItems(list.items);
        if (listItems.length > 0) {
          nodes.push({
            type: list.ordered ? "orderedList" : "bulletList",
            ...(list.ordered && typeof list.start === "number"
              ? { attrs: { start: list.start } }
              : {}),
            content: listItems,
          });
        }
        break;
      }
      case "blockquote": {
        const quote = token as Tokens.Blockquote;
        const inner = convertBlockTokens(quote.tokens);
        nodes.push({
          type: "blockquote",
          content:
            inner.length > 0
              ? inner
              : [{ type: "paragraph" }],
        });
        break;
      }
      case "code": {
        const code = token as Tokens.Code;
        nodes.push({
          type: "codeBlock",
          attrs: code.lang ? { language: code.lang } : undefined,
          content: code.text ? [{ type: "text", text: code.text }] : undefined,
        });
        break;
      }
      case "hr": {
        nodes.push({ type: "horizontalRule" });
        break;
      }
      default: {
        if ("text" in token && typeof token.text === "string" && token.text.trim()) {
          nodes.push({
            type: "paragraph",
            content: [{ type: "text", text: token.text.trim() }],
          });
        }
        break;
      }
    }
  }

  return nodes;
}

export function plainTextToTiptapJson(text: string): TiptapDocumentContent {
  const normalized = text.replace(/\r\n/g, "\n").trimEnd();
  if (!normalized.trim()) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }

  const paragraphs = normalized.split(/\n{2,}/).map((block) => {
    const lines = block.split("\n");
    const content: TiptapNode[] = [];

    lines.forEach((line, index) => {
      if (line.length > 0) {
        content.push({ type: "text", text: line });
      }
      if (index < lines.length - 1) {
        content.push({ type: "hardBreak" });
      }
    });

    return {
      type: "paragraph",
      ...(content.length > 0 ? { content } : {}),
    };
  });

  return {
    type: "doc",
    content: paragraphs.length > 0 ? paragraphs : [{ type: "paragraph" }],
  };
}

export function markdownToTiptapJson(markdown: string): TiptapDocumentContent {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }

  const tokens = marked.lexer(normalized, { gfm: true, breaks: false });
  const content = convertBlockTokens(tokens);

  return {
    type: "doc",
    content: content.length > 0 ? content : [{ type: "paragraph" }],
  };
}

export function convertImportedTextToTiptapJson(
  text: string,
  extension: SupportedImportExtension,
): TiptapDocumentContent {
  if (hasBinaryNullBytes(text)) {
    throw new Error(
      "File appears to contain binary data and cannot be imported as text.",
    );
  }

  return extension === ".md"
    ? markdownToTiptapJson(text)
    : plainTextToTiptapJson(text);
}

export async function parseImportFile(file: File): Promise<
  | {
      ok: true;
      title: string;
      content: TiptapDocumentContent;
    }
  | {
      ok: false;
      error: string;
    }
> {
  const metaCheck = validateImportFileMeta({
    name: file.name,
    type: file.type,
    size: file.size,
  });

  if (!metaCheck.ok) {
    return metaCheck;
  }

  try {
    const text = await file.text();
    if (!text.trim()) {
      return {
        ok: false,
        error: "The uploaded file does not contain any readable text.",
      };
    }

    const content = convertImportedTextToTiptapJson(text, metaCheck.extension);
    return {
      ok: true,
      title: metaCheck.initialTitle,
      content,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to read the uploaded file.",
    };
  }
}
