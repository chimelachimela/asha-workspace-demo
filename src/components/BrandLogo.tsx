"use client";

import React from "react";

interface BrandLogoProps {
  variant?: "backdesk" | "asha";
  className?: string;
  showSuffix?: boolean;
  suffix?: string;
  suffixClassName?: string;
}

export function BrandLogo({
  variant = "backdesk",
  className = "h-6 w-6",
  showSuffix = true,
  suffix = "backdesk",
  suffixClassName = "text-[15px] text-[var(--muted)]",
}: BrandLogoProps) {
  const mark =
    variant === "asha" ? (
      <picture className="shrink-0">
        <source srcSet="/asha-logo-dark.svg" media="(prefers-color-scheme: dark)" />
        <img
          src="/asha-logo-light.svg"
          alt="asha"
          className={`block object-contain ${className}`}
        />
      </picture>
    ) : (
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`block shrink-0 text-[var(--ink)] ${className}`}
      >
        <rect x="2" y="2" width="24" height="24" rx="7" fill="currentColor" />
        <rect x="7" y="8" width="6" height="12" rx="2" fill="var(--paper)" />
        <rect x="15" y="8" width="6" height="5.2" rx="1.8" fill="var(--paper)" />
        <rect x="15" y="14.8" width="6" height="5.2" rx="1.8" fill="var(--paper)" fillOpacity="0.65" />
      </svg>
    );

  if (!showSuffix) {
    return mark;
  }

  return (
    <span className={`inline-flex gap-2 ${variant === "asha" ? "items-end" : "items-center"}`}>
      {mark}
      <span
        className={`font-semibold lowercase leading-none tracking-tight ${suffixClassName}`}
      >
        {suffix}
      </span>
    </span>
  );
}
