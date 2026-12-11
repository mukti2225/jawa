/**
 * Pure, XSS-safe Markdown block & inline parser for JAWIR AI responses.
 * Zero React/DOM dependencies so it can be unit-tested directly with `node --test`.
 */

export type MarkdownInlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; children: MarkdownInlineToken[] }
  | { type: "italic"; children: MarkdownInlineToken[] }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; children: MarkdownInlineToken[] }
  | { type: "paragraph"; children: MarkdownInlineToken[] }
  | { type: "blockquote"; children: MarkdownInlineToken[] }
  | { type: "list"; ordered: boolean; items: MarkdownInlineToken[][] }
  | { type: "hr" }
  | { type: "code"; language: string; value: string }
  | {
      type: "table";
      headers: MarkdownInlineToken[][];
      rows: MarkdownInlineToken[][][];
    };

export function isSafeMarkdownHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeEscapedMarkdown(raw: string): string {
  if (!raw) return "";
  let text = raw.replace(/\r\n/g, "\n");
  // Handle double-escaped newlines from JSON-serialized responses when no real newlines exist
  if (!text.includes("\n") && text.includes("\\n")) {
    text = text.replace(/\\n/g, "\n");
  }
  return text;
}

export function parseInlineMarkdown(text: string): MarkdownInlineToken[] {
  const tokens: MarkdownInlineToken[] = [];
  let i = 0;
  let buffer = "";

  const flushBuffer = () => {
    if (buffer) {
      tokens.push({ type: "text", value: buffer });
      buffer = "";
    }
  };

  while (i < text.length) {
    // 1. Inline code `...`
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        flushBuffer();
        tokens.push({ type: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // 2. Link [label](href)
    if (text[i] === "[") {
      const closeBracket = text.indexOf("]", i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          const label = text.slice(i + 1, closeBracket);
          const href = text.slice(closeBracket + 2, closeParen).trim();
          flushBuffer();
          if (isSafeMarkdownHref(href)) {
            tokens.push({ type: "link", label, href });
          } else {
            tokens.push({ type: "text", value: label });
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // 3. Bold **...** or __...__
    if (
      (text.startsWith("**", i) || text.startsWith("__", i)) &&
      i + 2 < text.length &&
      text[i + 2] !== " "
    ) {
      const delim = text.slice(i, i + 2);
      const end = text.indexOf(delim, i + 2);
      if (end !== -1 && end > i + 2) {
        flushBuffer();
        tokens.push({
          type: "bold",
          children: parseInlineMarkdown(text.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // 4. Italic *...* (avoid matching literal lone * or spaces after opening *)
    if (
      text[i] === "*" &&
      text[i + 1] !== "*" &&
      i + 1 < text.length &&
      text[i + 1] !== " "
    ) {
      const end = text.indexOf("*", i + 1);
      if (end !== -1 && end > i + 1 && text[end - 1] !== " ") {
        flushBuffer();
        tokens.push({
          type: "italic",
          children: parseInlineMarkdown(text.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    buffer += text[i];
    i += 1;
  }

  flushBuffer();
  return tokens;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

export function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const text = normalizeEscapedMarkdown(raw);
  const lines = text.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Fenced code block ```
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith("```")) {
        i += 1;
      }
      blocks.push({
        type: "code",
        language,
        value: codeLines.join("\n"),
      });
      continue;
    }

    // 2. Horizontal divider --- / *** / ___
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // 3. Heading # .. ####
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length, 4) as 1 | 2 | 3 | 4;
      blocks.push({
        type: "heading",
        level,
        children: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // 3. Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed).map((cell) =>
        parseInlineMarkdown(cell)
      );
      i += 2;
      const rows: MarkdownInlineToken[][][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        const rowCells = splitTableRow(lines[i]).map((cell) =>
          parseInlineMarkdown(cell)
        );
        rows.push(rowCells);
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // 4. Blockquote >
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({
        type: "blockquote",
        children: parseInlineMarkdown(quoteLines.join(" ")),
      });
      continue;
    }

    // 5. Unordered or Ordered list
    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items: MarkdownInlineToken[][] = [];
      while (i < lines.length) {
        const current = lines[i].trim();
        const match = ordered
          ? current.match(/^\d+\.\s+(.+)$/)
          : current.match(/^[-*+]\s+(.+)$/);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1].trim()));
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // 6. Paragraph (consume contiguous non-special lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("```") ||
        next.startsWith(">") ||
        /^(#{1,4})\s+/.test(next) ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next) ||
        (next.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      children: parseInlineMarkdown(paraLines.join(" ")),
    });
  }

  return blocks;
}
