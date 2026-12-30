"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Circle, Plug, RefreshCw, Settings, X } from "lucide-react";
import {
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  getOverviewData,
  loadDemoState,
  OPEN_WORKSPACE_SETTINGS_EVENT,
  updateWorkspaceConfig,
} from "@/lib/demo-client-store";
import type { OverviewResponse, WorkspaceConfig } from "@/lib/types";
import { formatBytes, formatCurrency } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { StatusBadge } from "@/components/StatusBadge";

type MetricKey = "users" | "projects" | "imagekit" | "finance";
const METRIC_KEYS: MetricKey[] = ["users", "projects", "imagekit", "finance"];

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0s";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function OverviewPage() {
  const { user } = useRole();
  const isCloud = user?.isDemo === false;
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const [hasUrgentTicket, setHasUrgentTicket] = useState(false);
  const [hasBlockedTask, setHasBlockedTask] = useState(false);
  const [connectedCount, setConnectedCount] = useState(0);
  const [teamCount, setTeamCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<MetricKey[]>([]);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      await fetch("/api/metrics/overview", { cache: "no-store" }).catch(() => null);
      const state = loadDemoState();
      setWorkspace(state.workspace);
      setData(getOverviewData(state));

      const taskMap = new Map(state.tasks.map((t) => [t.id, t]));
      setHasBlockedTask(
        state.tasks.some(
          (t) =>
            t.status !== "done" &&
            t.blockedByTaskId &&
            taskMap.get(t.blockedByTaskId)?.status !== "done"
        )
      );
      setHasUrgentTicket(
        state.tickets.some((t) => t.status !== "resolved" && t.priority === "urgent")
      );
      setConnectedCount(state.connectors.filter((c) => c.status === "connected").length);
      setTeamCount(state.teamMembers.length);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onSync = () => void load();
    window.addEventListener(DEMO_RESET_EVENT, onSync);
    window.addEventListener(DEMO_UPDATED_EVENT, onSync);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onSync);
      window.removeEventListener(DEMO_UPDATED_EVENT, onSync);
    };
  }, [load]);

  const toggleKey = (k: MetricKey) => {
    setSelectedKeys((prev) => {
      if (prev.includes(k)) {
        return prev.filter((x) => x !== k);
      }
      const next = [...prev, k];
      return next.length === METRIC_KEYS.length ? [] : next;
    });
  };

  const openSettings = () => {
    window.dispatchEvent(new CustomEvent(OPEN_WORKSPACE_SETTINGS_EVENT));
  };

  if (loading || !data || !workspace) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-48 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="bd-card h-52 animate-pulse opacity-60" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-2xl bg-[var(--brand-soft)]" />
          ))}
        </div>
      </div>
    );
  }

  const { kpis, appAnalytics } = data;
  const currency = workspace.currency || kpis.revenueCurrency;
  const activeRatio =
    kpis.totalUsers > 0 ? Math.round((kpis.activeUsers / kpis.totalUsers) * 100) : 0;

  const badgeText = isCloud ? "Live" : "Demo";
  const metricMap: Record<
    MetricKey,
    {
      label: string;
      value: string;
      sub: string;
      detail: string;
      badge: string;
      href?: string;
      pct?: number;
    }
  > = {
    users: {
      label: "Users",
      value: kpis.totalUsers.toLocaleString(),
      sub: `${kpis.activeUsers} active (30d)`,
      detail: `${activeRatio}% active accounts in connected dataset`,
      badge: badgeText,
      href: "/clients",
      pct: activeRatio,
    },
    projects: {
      label: "Projects",
      value: kpis.totalProjects.toLocaleString(),
      sub: `Created in ${workspace.name}`,
      detail: "Total active workspaces across client accounts",
      badge: badgeText,
    },
    imagekit: {
      label: "Media CDN",
      value: formatBytes(kpis.imageKitUsedBytes),
      sub: `${kpis.imageKitFiles.toLocaleString()} files of ${formatBytes(kpis.imageKitQuotaBytes)}`,
      detail: `${kpis.imageKitUsagePercent}% of reference 20 GB storage tier used`,
      badge: badgeText,
      pct: Math.max(kpis.imageKitUsagePercent, kpis.imageKitFiles > 0 ? 2 : 0),
    },
    finance: {
      label: "Revenue",
      value: formatCurrency(kpis.grossRevenue, currency),
      sub: `Spend ${formatCurrency(kpis.monthlyExpenses, currency)}`,
      detail: `Net ${formatCurrency(kpis.netCashflow, currency)} · Plan Payments`,
      badge: badgeText,
      href: "/finance",
    },
  };

  const isAll = selectedKeys.length === 0;
  const visibleKeys = isAll ? METRIC_KEYS : selectedKeys;

  return (
    <div className="space-y-8">
      {/* Top Heading + Sabigo Open-Queue Pulse Strip (Zeigarnik + Proximity + Squint Test) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            Today at {workspace.name}
          </h1>

          {/* Quiet 1-line pulse strip directly under heading — zero scrolling needed */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--muted)]">
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--panel)]/80 px-2.5 py-1 transition hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
            >
              {hasBlockedTask && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--danger)]" title="Blocked task waiting" />
              )}
              <span className="font-bold text-[var(--ink)] tabular-nums">{kpis.activeTasks}</span>
              open {kpis.activeTasks === 1 ? "task" : "tasks"}
            </Link>
            <Link
              href="/support"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--panel)]/80 px-2.5 py-1 transition hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
            >
              {hasUrgentTicket && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--danger)]" title="Urgent ticket open" />
              )}
              <span className="font-bold text-[var(--ink)] tabular-nums">{kpis.openTickets}</span>
              open {kpis.openTickets === 1 ? "ticket" : "tickets"}
            </Link>
            {workspace.tagline && (
              <span className="hidden text-[var(--faint)] sm:inline">· {workspace.tagline}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedKeys([])}
            className={`bd-chip px-3 py-1.5 text-xs ${
              isAll
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "border border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            All
          </button>
          {METRIC_KEYS.map((k) => {
            const on = !isAll && selectedKeys.includes(k);
            return (
              <button
                key={k}
                type="button"
                onClick={() => toggleKey(k)}
                className={`bd-chip px-3 py-1.5 text-xs ${
                  on
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "border border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {metricMap[k].label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={openSettings}
            className="bd-btn-ghost ml-1 p-2 text-[var(--muted)] hover:text-[var(--ink)]"
            aria-label="Branding and workspace settings"
            title="Branding & Settings (logo, name, tagline, currency)"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            className="bd-btn-ghost p-2 text-[var(--ink)]"
            aria-label="Refresh metrics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Calm Welcome & Getting Started Card (for new / cloud workspaces) */}
      {!workspace.onboardingDismissed && (isCloud || workspace.id !== "org_asha") && (
        <section className="bd-card p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">
                Welcome to Backdesk
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Your calm product operations desk — connect your codebase, tools, and team in 4 quick steps.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateWorkspaceConfig({ onboardingDismissed: true })}
              aria-label="Dismiss getting started guide"
              className="rounded-lg p-1.5 text-[var(--faint)] transition hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={openSettings}
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 text-left transition hover:border-[var(--border-strong)]"
            >
              {workspace.logoDataUrl ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-[var(--faint)]" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--ink)]">
                  1. Customize brand &amp; departments
                </p>
                <p className="truncate text-[11px] text-[var(--muted)]">
                  Logo, currency, and team departments
                </p>
              </div>
            </button>

            <Link
              href="/connections"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 transition hover:border-[var(--border-strong)]"
            >
              {appAnalytics.totalAppVisits > 0 ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-[var(--faint)]" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--ink)]">
                  2. Connect AI agent (MCP) or codebase
                </p>
                <p className="truncate text-[11px] text-[var(--muted)]">
                  Live agent access or Auto setup kit
                </p>
              </div>
            </Link>

            <Link
              href="/connections"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 transition hover:border-[var(--border-strong)]"
            >
              {connectedCount > 0 ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-[var(--faint)]" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--ink)]">
                  3. Connect GitHub, Figma, or Payments
                </p>
                <p className="truncate text-[11px] text-[var(--muted)]">
                  Native &amp; custom tools with setup guides
                </p>
              </div>
            </Link>

            <Link
              href="/team"
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 transition hover:border-[var(--border-strong)]"
            >
              {teamCount > 1 ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ok)]" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-[var(--faint)]" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--ink)]">
                  4. Invite your first teammate
                </p>
                <p className="truncate text-[11px] text-[var(--muted)]">
                  Assign tasks, tickets, and departments
                </p>
              </div>
            </Link>
          </div>
        </section>
      )}

      {/* 4 Primary KPI Cards */}
      <section
        className={
          visibleKeys.length === 1
            ? "grid grid-cols-1 gap-5"
            : "grid grid-cols-1 gap-5 sm:grid-cols-2"
        }
      >
        {visibleKeys.map((k) => {
          const m = metricMap[k];
          return (
            <div key={k} className="bd-card p-7">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--muted)]">{m.label}</span>
                <StatusBadge label={m.badge} tone="emerald" dot />
              </div>

              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <p className="text-4xl font-bold tracking-tight text-[var(--ink)] tabular-nums sm:text-5xl">
                  {m.value}
                </p>
                {m.href && (
                  <Link
                    href={m.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]"
                  >
                    Open {m.label}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              <p className="mt-2.5 text-sm text-[var(--muted)]">{m.sub}</p>
              <p className="mt-1 text-xs text-[var(--faint)]">{m.detail}</p>

              {typeof m.pct === "number" && (
                <div className="mt-4 h-2 w-full max-w-sm overflow-hidden rounded-full bg-[var(--brand-soft)]">
                  <div
                    className="h-full rounded-full bg-[var(--ink)] transition-all duration-500"
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Product Analytics Pages & Time Spent */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-[var(--ink)]">
              App pages & time spent
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {appAnalytics.totalAppVisits > 0
                ? `${appAnalytics.totalAppVisits.toLocaleString()} visits · Avg ${formatDuration(appAnalytics.avgTimeSpentSeconds)} per page`
                : `No page events received yet for ${workspace.name}.`}
            </p>
          </div>
          {appAnalytics.appPages.length === 0 && (
            <Link href="/connections" className="bd-btn px-4 py-2 text-xs">
              <Plug className="h-3.5 w-3.5" />
              Open Connections & Agent Setup Kit
            </Link>
          )}
        </div>

        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {appAnalytics.appPages.length > 0 ? (
            appAnalytics.appPages.map((pg) => (
              <div key={pg.path} className="flex items-center justify-between py-3.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-bold text-[var(--ink)]">{pg.path}</p>
                  <p className="text-xs text-[var(--muted)]">{pg.feature}</p>
                </div>
                <div className="flex items-center gap-6 text-xs tabular-nums">
                  <span className="text-[var(--muted)]">{pg.visits.toLocaleString()} visits</span>
                  <span className="font-bold text-[var(--ink)]">
                    {formatDuration(pg.avgSeconds)}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="py-8 text-sm text-[var(--muted)]">
              Connect your app with <code className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-xs">POST /api/v1/ingest/events</code> or hand <code className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-xs">WORKSPACE_CONNECT.md</code> to your coding agent to see real route telemetry here.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
