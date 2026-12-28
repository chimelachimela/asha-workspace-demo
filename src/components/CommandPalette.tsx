"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CheckSquare,
  FileText,
  FolderOpen,
  Headphones,
  Mail,
  Plug,
  Search,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { useRole } from "./RoleContext";

const ITEMS = [
  { label: "Overview", href: "/", icon: BarChart3, keywords: "users projects imagekit revenue", access: "all" as const },
  { label: "Tasks", href: "/tasks", icon: CheckSquare, keywords: "deadlines assign project blocker", access: "all" as const },
  { label: "Reports", href: "/reports", icon: FileText, keywords: "work report ai draft", access: "all" as const },
  { label: "Docs", href: "/documents", icon: FolderOpen, keywords: "files sop template executive product design engineering", access: "all" as const },
  { label: "Support", href: "/support", icon: Headphones, keywords: "tickets inbox issues", access: "all" as const },
  { label: "Finance", href: "/finance", icon: Wallet, keywords: "paystack expenses budgets", access: "finance" as const },
  { label: "Clients", href: "/clients", icon: Users, keywords: "crm whatsapp phone email", access: "clients" as const },
  { label: "Email", href: "/campaigns", icon: Mail, keywords: "marketing newsletter campaign", access: "email" as const },
  { label: "Team", href: "/team", icon: UserCog, keywords: "members invite department role reset code", access: "all" as const },
  { label: "Connections", href: "/connections", icon: Plug, keywords: "plug ingest api github linear stripe paystack figma resend agent setup kit", access: "clients" as const },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { meta } = useRole();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const allowed = ITEMS.filter((i) => {
      if (i.access === "finance") return meta.canAccessFinance;
      if (i.access === "clients") return meta.canAccessClients;
      if (i.access === "email") return meta.canAccessEmail;
      return true;
    });
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) => item.label.toLowerCase().includes(q) || item.keywords.includes(q)
    );
  }, [query, meta]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh]">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-sm" onClick={onClose} />
      <div className="asha-card relative z-10 w-full max-w-md overflow-hidden bg-[var(--panel)]">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump anywhere..."
            className="w-full bg-transparent text-sm font-medium text-[var(--ink)] outline-none placeholder:text-[var(--faint)]"
          />
          <kbd className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2">
          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => {
                  router.push(item.href);
                  setQuery("");
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-[14px] px-3.5 py-2.5 text-left transition hover:bg-[var(--brand-soft)]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--ink)]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-semibold text-[var(--ink)]">{item.label}</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--faint)]" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
