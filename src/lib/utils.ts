import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Department, UserRole } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency = "NGN"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === "NGN" ? "en-NG" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toLocaleString()}`;
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, index);
  return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function normalizeRole(raw: unknown): UserRole {
  const value = String(raw || "").trim().toLowerCase();
  if (value === "founder" || value === "founder_admin") return "founder";
  if (value === "admin") return "admin";
  if (value === "ops_lead") return "ops_lead";
  return "member";
}

export function isFullAccessRole(role: UserRole): boolean {
  return role === "founder" || role === "admin";
}

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    subtitle: string;
    canAccessFinance: boolean;
    canWriteFinance: boolean;
    canAccessClients: boolean;
    canAccessEmail: boolean;
    canSendCampaigns: boolean;
    canInviteMembers: boolean;
  }
> = {
  founder: {
    label: "Founder",
    subtitle: "Full workspace access",
    canAccessFinance: true,
    canWriteFinance: true,
    canAccessClients: true,
    canAccessEmail: true,
    canSendCampaigns: true,
    canInviteMembers: true,
  },
  admin: {
    label: "Admin",
    subtitle: "Full workspace access",
    canAccessFinance: true,
    canWriteFinance: true,
    canAccessClients: true,
    canAccessEmail: true,
    canSendCampaigns: true,
    canInviteMembers: true,
  },
  ops_lead: {
    label: "Operations Lead",
    subtitle: "Read-only finance · Full ops & CRM",
    canAccessFinance: true,
    canWriteFinance: false,
    canAccessClients: true,
    canAccessEmail: true,
    canSendCampaigns: true,
    canInviteMembers: true,
  },
  member: {
    label: "Team Member",
    subtitle: "Tasks, reports, support, docs & team",
    canAccessFinance: false,
    canWriteFinance: false,
    canAccessClients: false,
    canAccessEmail: false,
    canSendCampaigns: false,
    canInviteMembers: false,
  },
};

export type EffectivePermissions = (typeof ROLE_META)[UserRole];

export function getEffectivePermissions(
  role: UserRole,
  departments: Department[] = []
): EffectivePermissions {
  const base = ROLE_META[role] ?? ROLE_META.member;
  const hasMarketing = departments.includes("Marketing");
  const hasFinance = departments.includes("Finance");
  return {
    ...base,
    canAccessEmail: base.canAccessEmail || hasMarketing,
    canSendCampaigns: base.canSendCampaigns || hasMarketing,
    canAccessFinance: base.canAccessFinance || hasFinance,
    canWriteFinance: base.canWriteFinance || hasFinance,
  };
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
