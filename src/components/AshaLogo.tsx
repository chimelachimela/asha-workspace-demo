"use client";

import React from "react";

interface AshaLogoProps {
  className?: string;
  showWorkspace?: boolean;
  workspaceClassName?: string;
}

export function AshaLogo({
  className = "h-7 w-auto",
  showWorkspace = false,
  workspaceClassName = "text-[17px]",
}: AshaLogoProps) {
  const logo = (
    <picture>
      <source srcSet="/asha-logo-dark.svg" media="(prefers-color-scheme: dark)" />
      <img
        src="/asha-logo-light.svg"
        alt="asha"
        className={`block object-contain ${className}`}
      />
    </picture>
  );

  if (!showWorkspace) {
    return logo;
  }

  return (
    <span className="inline-flex items-end gap-2">
      {logo}
      <span
        className={`font-semibold lowercase tracking-tight text-[var(--muted)] leading-none ${workspaceClassName}`}
      >
        workspace
      </span>
    </span>
  );
}
