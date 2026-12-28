"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import { FigmaIcon } from "@/components/BrandIcons";

const FIGMA_URL_RE = /^https:\/\/(www\.)?figma\.com\//i;

export function isValidFigmaUrl(url?: string): boolean {
  return Boolean(url && FIGMA_URL_RE.test(url.trim()));
}

export function FigmaEmbed({ url, title = "Figma preview" }: { url: string; title?: string }) {
  const clean = url.trim();
  if (!isValidFigmaUrl(clean)) return null;

  const embedSrc = `https://www.figma.com/embed?embed_host=backdesk&url=${encodeURIComponent(clean)}`;

  return (
    <div className="overflow-hidden rounded-[16px] border border-[var(--border-strong)] bg-[var(--panel)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5 text-xs">
        <span className="inline-flex items-center gap-2 font-bold text-[var(--ink)]">
          <FigmaIcon className="h-3.5 w-3.5" />
          Figma Preview
        </span>
        <a
          href={clean}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]"
        >
          Open in Figma
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <div className="aspect-video w-full bg-[var(--paper)]">
        <iframe
          title={title}
          src={embedSrc}
          className="h-full w-full border-0"
          allowFullScreen
          loading="lazy"
        />
      </div>
    </div>
  );
}
