"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Mail, Phone, Search, Users, X } from "lucide-react";
import {
  DEMO_RESET_EVENT,
  loadDemoState,
  upsertClient,
} from "@/lib/demo-client-store";
import type { ClientRecord, ClientSegment } from "@/lib/types";
import { formatCurrency, formatRelativeDate } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { EmptyState, RestrictedState, StatusBadge } from "@/components/StatusBadge";

const SEGMENTS: { id: ClientSegment; label: string }[] = [
  { id: "vip", label: "VIP" },
  { id: "active", label: "Active" },
  { id: "lead", label: "Lead" },
  { id: "inactive", label: "Inactive" },
];

export default function ClientsPage() {
  const { meta, loading: roleLoading } = useRole();
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [selectedSegs, setSelectedSegs] = useState<ClientSegment[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ClientRecord | null>(null);

  const load = useCallback(async () => {
    await fetch("/api/clients", { cache: "no-store" }).catch(() => null);
    const list = [...loadDemoState().clients].sort((a, b) =>
      b.lastActiveAt.localeCompare(a.lastActiveAt)
    );
    setClients(list);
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

  const toggleSeg = (s: ClientSegment) => {
    setSelectedSegs((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      if (selectedSegs.length > 0 && !selectedSegs.includes(c.segment)) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q)
      );
    });
  }, [clients, selectedSegs, query]);

  if (roleLoading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-40 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="asha-card h-64 animate-pulse opacity-60" />
      </div>
    );
  }

  if (!meta.canAccessClients) {
    return (
      <RestrictedState
        moduleName="Clients"
        allowedRoles="Founder / Admin or Operations Lead"
      />
    );
  }

  const handleSave = async () => {
    if (!selected) return;
    await fetch("/api/clients", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(selected),
    }).catch(() => null);
    upsertClient(selected);
    setSelected(null);
    load();
  };

  const exportCsv = () => {
    const header = ["Name", "Company", "Email", "WhatsApp", "Segment", "Projects", "Lifetime Spend"];
    const rows = filtered.map((c) => [
      c.fullName,
      c.company,
      c.email,
      c.phone,
      c.segment,
      String(c.projectsCount),
      String(c.lifetimeSpend),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v || "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "asha-demo-clients.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const tone = (s: ClientSegment) =>
    s === "vip" ? "violet" : s === "active" ? "emerald" : s === "lead" ? "blue" : "neutral";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Clients</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Sample studio creators, project counts, and subscription spend.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="asha-btn-ghost px-4 py-2 text-xs"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSegs([])}
            className={`asha-chip px-3.5 py-1.5 text-xs ${
              selectedSegs.length === 0
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
            }`}
          >
            All ({clients.length})
          </button>
          {SEGMENTS.map((s) => {
            const on = selectedSegs.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleSeg(s.id)}
                className={`asha-chip px-3.5 py-1.5 text-xs ${
                  on
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-3.5 w-3.5 text-[var(--faint)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, studio, email..."
            className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--panel)] py-2 pl-9 pr-4 text-xs outline-none focus:border-[var(--ink)]"
          />
        </div>
      </div>

      <div className="asha-card overflow-hidden">
        {filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[11px] font-bold text-[var(--muted)]">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">WhatsApp / Phone</th>
                  <th className="px-4 py-3">Segment</th>
                  <th className="px-4 py-3 text-right">Projects</th>
                  <th className="px-4 py-3 text-right">Spend</th>
                  <th className="px-5 py-3 text-right">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((c) => (
                  <tr
                    key={c.email}
                    onClick={() => setSelected({ ...c })}
                    className="cursor-pointer hover:bg-[var(--panel)]/60"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[var(--ink)]">{c.fullName}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {c.company ? `${c.company} · ` : ""}
                        {c.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--muted)] tabular-nums">
                      {c.phone || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge label={c.segment} tone={tone(c.segment)} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-[var(--ink)] tabular-nums">
                      {c.projectsCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-[var(--ink)] tabular-nums">
                      {formatCurrency(c.lifetimeSpend, "NGN")}
                    </td>
                    <td className="px-5 py-3.5 text-right text-[var(--muted)]">
                      {formatRelativeDate(c.lastActiveAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No matching users"
            description="Try clearing your search or segment filter."
          />
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[var(--ink)]/35 backdrop-blur-[2px]"
            onClick={() => setSelected(null)}
          />
          <div className="relative z-10 flex h-full w-full max-w-sm flex-col bg-[var(--panel)] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[var(--border)] px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-[var(--ink)]">
                  {selected.fullName}
                </h2>
                <p className="text-xs text-[var(--muted)]">{selected.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-full p-1.5 hover:bg-[var(--brand-soft)]"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div className="flex gap-2">
                <a
                  href={`mailto:${selected.email}`}
                  className="asha-btn-ghost flex-1 py-2 text-xs"
                >
                  <Mail className="h-3.5 w-3.5" /> Email
                </a>
                {selected.phone && (
                  <a
                    href={`tel:${selected.phone}`}
                    className="asha-btn-ghost flex-1 py-2 text-xs"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                )}
              </div>
              <input
                value={selected.phone}
                onChange={(e) => setSelected({ ...selected, phone: e.target.value })}
                placeholder="WhatsApp / Phone"
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-sm outline-none"
              />
              <select
                value={selected.segment}
                onChange={(e) =>
                  setSelected({ ...selected, segment: e.target.value as ClientSegment })
                }
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-sm outline-none"
              >
                <option value="vip">VIP</option>
                <option value="active">Active</option>
                <option value="lead">Lead</option>
                <option value="inactive">Inactive</option>
              </select>
              <textarea
                rows={5}
                value={selected.notes}
                onChange={(e) => setSelected({ ...selected, notes: e.target.value })}
                placeholder="Follow-up notes..."
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 text-sm outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--border)] px-6 py-4">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="asha-btn-ghost px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="asha-btn px-5 py-2 text-xs"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
