"use client";

import * as React from "react";
import {
  parseMarkdownBlocks,
  type MarkdownInlineToken,
} from "@/lib/markdown-pure";
import { cn } from "cn";

interface MarkdownContentProps {
  content: string;
  className?: string;
}

function renderInlineTokens(
  tokens: MarkdownInlineToken[],
  keyPrefix: string
): React.ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text":
        return <React.Fragment key={key}>{token.value}</React.Fragment>;
      case "bold":
        return (
          <strong key={key} className="font-semibold text-foreground">
            {renderInlineTokens(token.children, key)}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="italic">
            {renderInlineTokens(token.children, key)}
          </em>
        );
      case "code":
        return (
          <code
            key={key}
            className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[13px] text-foreground"
          >
            {token.value}
          </code>
        );
      case "link": {
        const isExternal = token.href.startsWith("http");
        return (
          <a
            key={key}
            href={token.href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
          >
            {token.label}
          </a>
        );
      }
    }
  });
}

export function MarkdownContent({ content, className }: MarkdownContentProps) {
  const blocks = React.useMemo(() => parseMarkdownBlocks(content), [content]);

  if (blocks.length === 0) return null;

  return (
    <div
      className={cn(
        "min-w-0 space-y-2.5 break-words text-[15px] leading-[1.65] text-foreground",
        className
      )}
    >
      {blocks.map((block, idx) => {
        const key = `md-${idx}`;
        switch (block.type) {
          case "heading": {
            const Tag = `h${block.level}` as const;
            const sizeClass =
              block.level === 1
                ? "text-base font-semibold tracking-tight pt-1"
                : block.level === 2
                  ? "text-[15px] font-semibold tracking-tight pt-1"
                  : "text-sm font-semibold pt-0.5";
            return (
              <Tag key={key} className={sizeClass}>
                {renderInlineTokens(block.children, key)}
              </Tag>
            );
          }
          case "paragraph":
            return (
              <p key={key}>{renderInlineTokens(block.children, key)}</p>
            );
          case "blockquote":
            return (
              <blockquote
                key={key}
                className="border-l-2 border-primary/50 pl-3 text-muted-foreground"
              >
                {renderInlineTokens(block.children, key)}
              </blockquote>
            );
          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag
                key={key}
                className={cn(
                  "space-y-1.5 pl-5",
                  block.ordered ? "list-decimal" : "list-disc"
                )}
              >
                {block.items.map((item, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`}>
                    {renderInlineTokens(item, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ListTag>
            );
          }
          case "hr":
            return <hr key={key} className="my-3 border-border" />;
          case "code":
            return (
              <div
                key={key}
                className="w-full max-w-full overflow-x-auto rounded-lg border border-border bg-surface-subtle p-3"
              >
                {block.language && (
                  <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {block.language}
                  </p>
                )}
                <pre className="font-mono text-[13px] leading-relaxed text-foreground">
                  <code>{block.value}</code>
                </pre>
              </div>
            );
          case "table":
            return (
              <div
                key={key}
                className="w-full max-w-full overflow-x-auto rounded-lg border border-border"
              >
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead className="bg-surface-subtle">
                    <tr>
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={`${key}-th-${hIdx}`}
                          className="border-b border-border px-3 py-2 font-semibold text-foreground"
                        >
                          {renderInlineTokens(header, `${key}-th-${hIdx}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={`${key}-tr-${rIdx}`}
                        className="border-b border-border/60 last:border-b-0"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={`${key}-td-${rIdx}-${cIdx}`}
                            className="px-3 py-2 align-top text-foreground"
                          >
                            {renderInlineTokens(
                              cell,
                              `${key}-td-${rIdx}-${cIdx}`
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
