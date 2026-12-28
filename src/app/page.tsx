"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plug, RefreshCw, Settings2 } from "lucide-react";
import {
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  getOverviewData,
  loadDemoState,
  updateWorkspaceConfig,
} from "@/lib/demo-client-store";
import type {
  OverviewResponse,
  WorkspaceConfig,
  WorkspaceCurrency,
} from "@/lib/types";
import { formatBytes, formatCurrency } from "@/lib/utils";
import { Modal } from "@/components/Modal";
import { StatusBadge } from "@/components/StatusBadge";

type MetricKey = "users" | "projects" | "imagekit" | "finance";
const METRIC_KEYS: MetricKey[] = ["users", "projects", "imagekit", "finance"];
const CURRENCIES: WorkspaceCurrency[] = ["NGN", "USD", "GBP", "EUR"];

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0s";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const [hasUrgentTicket, setHasUrgentTicket] = useState(false);
  const [hasBlockedTask, setHasBlockedTask] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<MetricKey[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    name: "",
    tagline: "",
    currency: "NGN" as WorkspaceCurrency,
  });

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
    if (!workspace) return;
    setSettingsForm({
      name: workspace.name,
      tagline: workspace.tagline,
      currency: workspace.currency,
    });
    setSettingsOpen(true);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updateWorkspaceConfig(settingsForm);
    setWorkspace(updated);
    setData(getOverviewData(loadDemoState()));
    setSettingsOpen(false);
  };

  if (loading || !data || !workspace) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-48 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="asha-card h-52 animate-pulse opacity-60" />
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
      badge: "Demo",
      href: "/clients",
      pct: activeRatio,
    },
    projects: {
      label: "Projects",
      value: kpis.totalProjects.toLocaleString(),
      sub: `Created in ${workspace.name}`,
      detail: "Total active workspaces across client accounts",
      badge: "Demo",
    },
    imagekit: {
      label: "Media CDN",
      value: formatBytes(kpis.imageKitUsedBytes),
      sub: `${kpis.imageKitFiles.toLocaleString()} files of ${formatBytes(kpis.imageKitQuotaBytes)}`,
      detail: `${kpis.imageKitUsagePercent}% of reference 20 GB storage tier used`,
      badge: "Demo",
      pct: Math.max(kpis.imageKitUsagePercent, kpis.imageKitFiles > 0 ? 2 : 0),
    },
    finance: {
      label: "Revenue",
      value: formatCurrency(kpis.grossRevenue, currency),
      sub: `Spend ${formatCurrency(kpis.monthlyExpenses, currency)}`,
      detail: `Net ${formatCurrency(kpis.netCashflow, currency)} · Plan Payments`,
      badge: "Demo",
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
            className={`asha-chip px-3 py-1.5 text-xs ${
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
                className={`asha-chip px-3 py-1.5 text-xs ${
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
            className="asha-btn-ghost ml-1 p-2 text-[var(--muted)] hover:text-[var(--ink)]"
            aria-label="Workspace settings"
            title="Workspace settings (name, tagline, currency)"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            className="asha-btn-ghost p-2 text-[var(--ink)]"
            aria-label="Refresh metrics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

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
            <div key={k} className="asha-card p-7">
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
            <Link href="/connections" className="asha-btn px-4 py-2 text-xs">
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

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Workspace Settings"
        description="Customize branding and default display currency — updates live across the workspace."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Workspace / Product name
            </label>
            <input
              required
              value={settingsForm.name}
              onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
              placeholder="e.g. Acme, Studio, Asha"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Tagline
            </label>
            <input
              value={settingsForm.tagline}
              onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
              placeholder="e.g. Product Operations"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Display currency
            </label>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCIES.map((cur) => {
                const active = settingsForm.currency === cur;
                return (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, currency: cur })}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {cur}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="asha-btn px-5 py-2 text-xs">
              Save settings
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
