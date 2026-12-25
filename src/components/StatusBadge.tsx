"use client";

import React from "react";
import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-[var(--brand-soft)] text-[var(--ink)] border-[var(--border)]",
  emerald: "bg-[var(--ok)]/12 text-[var(--ok)] border-[var(--ok)]/20",
  orange: "bg-[var(--danger)]/12 text-[var(--danger)] border-[var(--danger)]/20",
  amber: "bg-[var(--warn)]/15 text-[var(--warn)] border-[var(--warn)]/25",
  violet: "bg-[var(--ai)]/12 text-[var(--ai)] border-[var(--ai)]/20",
  ink: "bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]",
  // semantic aliases kept monochrome-first
  blue: "bg-[var(--brand-soft)] text-[var(--ink)] border-[var(--border)]",
  indigo: "bg-[var(--brand-soft)] text-[var(--ink)] border-[var(--border)]",
  rose: "bg-[var(--danger)]/12 text-[var(--danger)] border-[var(--danger)]/20",
  sky: "bg-[var(--brand-soft)] text-[var(--ink)] border-[var(--border)]",
} as const;

export function StatusBadge({
  label,
  tone = "neutral",
  dot = false,
}: {
  label: string;
  tone?: keyof typeof TONES;
  dot?: boolean;
}) {
  const dotColors: Record<keyof typeof TONES, string> = {
    neutral: "bg-[var(--muted)]",
    emerald: "bg-[var(--ok)]",
    orange: "bg-[var(--danger)]",
    amber: "bg-[var(--warn)]",
    violet: "bg-[var(--ai)]",
    ink: "bg-[var(--accent-contrast)]",
    blue: "bg-[var(--ink)]",
    indigo: "bg-[var(--ink)]",
    rose: "bg-[var(--danger)]",
    sky: "bg-[var(--ink)]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
        TONES[tone]
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dotColors[tone])} />}
      {label}
    </span>
  );
}

export function RestrictedState({
  moduleName,
  allowedRoles,
}: {
  moduleName: string;
  allowedRoles: string;
}) {
  return (
    <div className="asha-card mx-auto mt-16 max-w-md p-8 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--ink)]">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
          <rect x="3" y="11" width="18" height="11" rx="3" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <h2 className="text-base font-bold text-[var(--ink)]">{moduleName} is locked</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Available to <span className="font-semibold text-[var(--ink)]">{allowedRoles}</span>.
      </p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--muted)]">
        {icon}
      </div>
      <p className="text-sm font-bold text-[var(--ink)]">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
