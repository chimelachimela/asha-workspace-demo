"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import {
  DEMO_RESET_EVENT,
  getOverviewData,
  loadDemoState,
} from "@/lib/demo-client-store";
import type { OverviewResponse } from "@/lib/types";
import { formatBytes, formatCurrency } from "@/lib/utils";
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
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<MetricKey[]>([]);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      await fetch("/api/metrics/overview", { cache: "no-store" }).catch(() => null);
      setData(getOverviewData(loadDemoState()));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onReset = () => void load();
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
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

  if (loading) {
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

  if (!data) {
    return (
      <div className="asha-card p-10 text-center">
        <p className="text-sm font-semibold text-[var(--ink)]">Could not load demo metrics.</p>
        <button onClick={() => load(true)} className="asha-btn mt-4 px-5 py-2.5 text-xs">
          Retry
        </button>
      </div>
    );
  }

  const { kpis, appAnalytics } = data;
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
      detail: `${activeRatio}% active creator accounts in sample dataset`,
      badge: "Demo",
      href: "/clients",
      pct: activeRatio,
    },
    projects: {
      label: "Projects",
      value: kpis.totalProjects.toLocaleString(),
      sub: "Created in Studio",
      detail: "Total studio workspaces across sample client accounts",
      badge: "Demo",
    },
    imagekit: {
      label: "Media CDN",
      value: formatBytes(kpis.imageKitUsedBytes),
      sub: `${kpis.imageKitFiles.toLocaleString()} files of ${formatBytes(kpis.imageKitQuotaBytes)}`,
      detail: `${kpis.imageKitUsagePercent}% of reference 20 GB storage tier used`,
      badge: "Demo",
      pct: Math.max(kpis.imageKitUsagePercent, 2),
    },
    finance: {
      label: "Revenue",
      value: formatCurrency(kpis.grossRevenue, kpis.revenueCurrency),
      sub: `Spend ${formatCurrency(kpis.monthlyExpenses, "NGN")}`,
      detail: `Net ${formatCurrency(kpis.netCashflow, "NGN")} · Sample Plan Payments`,
      badge: "Demo",
      href: "/finance",
    },
  };

  const isAll = selectedKeys.length === 0;
  const visibleKeys = isAll ? METRIC_KEYS : selectedKeys;

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
          Today at Asha
        </h1>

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
            onClick={() => load(true)}
            disabled={refreshing}
            className="asha-btn-ghost ml-1 p-2 text-[var(--ink)]"
            aria-label="Refresh metrics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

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

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-[var(--ink)]">
              App pages & time spent
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {appAnalytics.totalAppVisits > 0
                ? `${appAnalytics.totalAppVisits.toLocaleString()} visits · Avg ${formatDuration(appAnalytics.avgTimeSpentSeconds)} per page · Sample product telemetry`
                : "Sample product telemetry across studio routes."}
            </p>
          </div>
        </div>

        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {appAnalytics.appPages.map((pg) => (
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
          ))}
        </div>
      </section>

      <section className="flex flex-wrap gap-6 text-xs font-semibold text-[var(--muted)]">
        <Link href="/tasks" className="transition hover:text-[var(--ink)]">
          Open tasks:{" "}
          <span className="font-bold text-[var(--ink)] tabular-nums">{kpis.activeTasks}</span>
        </Link>
        <Link href="/support" className="transition hover:text-[var(--ink)]">
          Open tickets:{" "}
          <span className="font-bold text-[var(--ink)] tabular-nums">{kpis.openTickets}</span>
        </Link>
      </section>
    </div>
  );
}
