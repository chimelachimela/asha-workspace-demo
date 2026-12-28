"use client";

import React from "react";

interface MarkdownViewProps {
  content: string;
  className?: string;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, *italic*, `code`, [label](https://...), or bare https:// URLs
  const pattern =
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-bold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic text-[var(--ink)]/90">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded-md border border-[var(--border)] bg-[var(--brand-soft)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--ink)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline decoration-[var(--border-strong)] underline-offset-2 transition hover:decoration-[var(--ink)]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline decoration-[var(--border-strong)] underline-offset-2 transition hover:decoration-[var(--ink)]"
        >
          {token}
        </a>
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function MarkdownView({ content, className = "" }: MarkdownViewProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-5 border-[var(--border)]" />);
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const body = headingMatch[2];
      if (level === 1) {
        blocks.push(
          <h1
            key={`h1-${i}`}
            className="mt-6 first:mt-0 text-xl font-extrabold tracking-tight text-[var(--ink)]"
          >
            {renderInline(body, `h1-${i}`)}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={`h2-${i}`}
            className="mt-6 first:mt-0 border-b border-[var(--border)] pb-1.5 text-base font-extrabold tracking-tight text-[var(--ink)]"
          >
            {renderInline(body, `h2-${i}`)}
          </h2>
        );
      } else {
        blocks.push(
          <h3
            key={`h3-${i}`}
            className="mt-5 first:mt-0 text-sm font-bold tracking-tight text-[var(--ink)]"
          >
            {renderInline(body, `h3-${i}`)}
          </h3>
        );
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="border-l-2 border-[var(--border-strong)] pl-4 text-sm italic leading-relaxed text-[var(--muted)]"
        >
          {quoteLines.map((line, idx) => (
            <p key={idx}>{renderInline(line, `bq-${i}-${idx}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Task checklist or unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: Array<{ checked: boolean | null; text: string }> = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const lineText = lines[i].trim().replace(/^[-*]\s+/, "");
        const checkMatch = lineText.match(/^\[([ xX])\]\s+(.*)$/);
        if (checkMatch) {
          items.push({
            checked: checkMatch[1].toLowerCase() === "x",
            text: checkMatch[2],
          });
        } else {
          items.push({ checked: null, text: lineText });
        }
        i += 1;
      }

      const isChecklist = items.some((it) => it.checked !== null);
      if (isChecklist) {
        blocks.push(
          <ul key={`cl-${i}`} className="space-y-2 text-sm leading-relaxed text-[var(--ink)]/90">
            {items.map((it, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border text-[10px] font-bold ${
                    it.checked
                      ? "border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)]"
                      : "border-[var(--border-strong)] bg-[var(--panel)]"
                  }`}
                >
                  {it.checked ? "✓" : ""}
                </span>
                <span className={it.checked ? "text-[var(--muted)] line-through" : ""}>
                  {renderInline(it.text, `cl-${i}-${idx}`)}
                </span>
              </li>
            ))}
          </ul>
        );
      } else {
        blocks.push(
          <ul
            key={`ul-${i}`}
            className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--ink)]/90 marker:text-[var(--faint)]"
          >
            {items.map((it, idx) => (
              <li key={idx}>{renderInline(it.text, `ul-${i}-${idx}`)}</li>
            ))}
          </ul>
        );
      }
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--ink)]/90 marker:font-semibold marker:text-[var(--muted)]"
        >
          {items.map((text, idx) => (
            <li key={idx}>{renderInline(text, `ol-${i}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (collapse contiguous plain lines, preserving intentional hard breaks)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        /^#{1,3}\s+/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        next.startsWith("> ") ||
        /^(-{3,}|\*{3,})$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }

    blocks.push(
      <p key={`p-${i}`} className="text-sm leading-relaxed text-[var(--ink)]/90">
        {paraLines.map((line, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(line, `p-${i}-${idx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className={`space-y-3 ${className}`}>{blocks}</div>;
}
