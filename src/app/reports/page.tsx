"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  FileText,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  addReport,
  deleteReport,
  DEMO_RESET_EVENT,
  loadDemoState,
} from "@/lib/demo-client-store";
import type { WorkReport } from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { MarkdownView } from "@/components/MarkdownView";
import { Modal } from "@/components/Modal";
import { useRole } from "@/components/RoleContext";
import { EmptyState, StatusBadge } from "@/components/StatusBadge";

export default function ReportsPage() {
  const { user } = useRole();
  const [reports, setReports] = useState<WorkReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [composeOpen, setComposeOpen] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    title: "",
    periodLabel: "This Week",
    keyPoints: "",
    contentMarkdown: "",
  });

  const load = useCallback(async () => {
    await fetch("/api/reports", { cache: "no-store" }).catch(() => null);
    const list = loadDemoState().reports;
    setReports(list);
    setSelectedId((prev) =>
      prev && list.some((r) => r.id === prev) ? prev : list[0]?.id || null
    );
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onReset = () => {
      setMobileDetailOpen(false);
      void load();
    };
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
    };
  }, [load]);

  const filteredReports = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q) ||
        r.periodLabel.toLowerCase().includes(q)
    );
  }, [reports, query]);

  const selected =
    filteredReports.find((r) => r.id === selectedId) ||
    reports.find((r) => r.id === selectedId) ||
    filteredReports[0] ||
    null;

  const handleSelectReport = (id: string) => {
    setSelectedId(id);
    setMobileDetailOpen(true);
  };

  const handlePullFromTasks = async () => {
    setPulling(true);
    try {
      const all = loadDemoState().tasks;
      if (all.length === 0) return;

      const userEmail = (user?.email || "").toLowerCase();
      const mine = userEmail
        ? all.filter((t) => (t.assigneeEmail || "").toLowerCase() === userEmail)
        : [];
      const source = mine.length > 0 ? mine : all.slice(0, 12);

      const lines: string[] = [];
      for (const t of source) {
        const tag = t.sprint ? ` [${t.sprint}]` : "";
        if (t.status === "done") {
          lines.push(`- Completed: ${t.title}${tag} (${t.department})`);
        } else if (t.blockedByTaskId) {
          lines.push(`- Blocked: ${t.title}${tag} (${t.department})`);
        } else {
          lines.push(`- In progress: ${t.title}${tag} (${t.department})`);
        }
      }

      setForm((prev) => ({
        ...prev,
        title: prev.title || `Work Report — ${prev.periodLabel}`,
        keyPoints: lines.join("\n"),
      }));
    } finally {
      setPulling(false);
    }
  };

  const handleDraft = async () => {
    if (!form.keyPoints.trim()) return;
    setDrafting(true);
    try {
      const res = await fetch("/api/reports/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          title: form.title || "Work Report",
          authorName: user?.fullName || "Adaeze Okafor",
          authorRole: user?.role || "founder",
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { contentMarkdown: string };
        setForm((prev) => ({ ...prev, contentMarkdown: json.contentMarkdown }));
      }
    } finally {
      setDrafting(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.contentMarkdown.trim()) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        authorName: user?.fullName || "Adaeze Okafor",
        authorRole: user?.role || "founder",
        aiDrafted: true,
      };
      await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => null);
      const created = addReport(payload);
      setForm({ title: "", periodLabel: "This Week", keyPoints: "", contentMarkdown: "" });
      setComposeOpen(false);
      setSelectedId(created.id);
      setMobileDetailOpen(true);
      void load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/reports?id=${id}`, { method: "DELETE" }).catch(() => null);
    deleteReport(id);
    void load();
  };

  const handleCopy = async () => {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(selected.contentMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Work Reports</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Browse formatted team updates side by side — draft new reports in one click with AI.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          className="asha-btn px-4 py-2 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          New Report
        </button>
      </div>

      <div className="asha-card overflow-hidden">
        {reports.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No reports published yet"
            description="Write your first weekly update using Pull from tasks and the AI drafter."
            action={
              <button
                type="button"
                onClick={() => setComposeOpen(true)}
                className="asha-btn px-4 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                New Report
              </button>
            }
          />
        ) : (
          <div className="grid h-[calc(100vh-13.5rem)] min-h-[480px] max-h-[760px] grid-cols-1 lg:grid-cols-12">
            {/* Left pane: searchable, independently scrollable archive */}
            <div
              className={`min-h-0 flex-col border-[var(--border)] lg:col-span-4 lg:flex lg:border-r ${
                mobileDetailOpen ? "hidden" : "flex"
              }`}
            >
              <div className="border-b border-[var(--border)] p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--faint)]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search reports..."
                    className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--paper)] py-2 pl-8 pr-3 text-xs outline-none focus:border-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
                {filteredReports.length > 0 ? (
                  filteredReports.map((rep) => {
                    const isActive = selected?.id === rep.id;
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => handleSelectReport(rep.id)}
                        className={`w-full px-4 py-3.5 text-left transition ${
                          isActive
                            ? "bg-[var(--brand-soft)] shadow-[inset_2px_0_0_var(--ink)]"
                            : "hover:bg-[var(--panel)]/65"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                            {rep.title}
                          </p>
                          {rep.aiDrafted && <StatusBadge label="AI" tone="violet" />}
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--muted)]">
                          {rep.authorName} · {rep.periodLabel} ·{" "}
                          {formatRelativeDate(rep.createdAt)}
                        </p>
                      </button>
                    );
                  })
                ) : (
                  <p className="px-4 py-10 text-center text-xs text-[var(--muted)]">
                    No matching reports.
                  </p>
                )}
              </div>
            </div>

            {/* Right pane: clean formatted Markdown reader */}
            <div
              className={`min-h-0 flex-col lg:col-span-8 lg:flex ${
                mobileDetailOpen ? "flex" : "hidden"
              }`}
            >
              {selected ? (
                <>
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMobileDetailOpen(false)}
                        className="rounded-full p-1.5 text-[var(--muted)] hover:bg-[var(--brand-soft)] lg:hidden"
                        aria-label="Back to reports"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--ink)]">
                          {selected.title}
                        </p>
                        <p className="truncate text-xs text-[var(--muted)]">
                          {selected.authorName} · {selected.periodLabel} ·{" "}
                          {formatRelativeDate(selected.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="asha-btn-ghost px-3 py-1.5 text-[11px]"
                        title="Copy Markdown"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(selected.id)}
                        className="rounded-full p-2 text-[var(--faint)] transition hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
                        aria-label="Delete report"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
                    <MarkdownView content={selected.contentMarkdown} />
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--muted)]">
                  Select a report to read.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Focused Composer Modal */}
      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="New Work Report"
        description="Pull bullets from Tasks or type rough notes, then let AI structure your report."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Report title"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
            <input
              value={form.periodLabel}
              onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
              placeholder="Period (e.g. This Week)"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--muted)]">Key points</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePullFromTasks}
                  disabled={pulling}
                  className="asha-btn-ghost px-3 py-1.5 text-xs disabled:opacity-50"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {pulling ? "Pulling..." : "Pull from tasks"}
                </button>
                <button
                  type="button"
                  onClick={handleDraft}
                  disabled={drafting || !form.keyPoints.trim()}
                  className="asha-chip bg-[#7b17e8] px-3.5 py-1.5 text-xs text-white disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {drafting ? "Drafting..." : "Draft with AI"}
                </button>
              </div>
            </div>
            <textarea
              rows={4}
              value={form.keyPoints}
              onChange={(e) => setForm({ ...form, keyPoints: e.target.value })}
              placeholder={"- What you shipped\n- What blocked you\n- What's next"}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 text-xs leading-relaxed outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-bold text-[var(--muted)]">
              Formatted report (Markdown)
            </span>
            <textarea
              required
              rows={8}
              value={form.contentMarkdown}
              onChange={(e) => setForm({ ...form, contentMarkdown: e.target.value })}
              placeholder="Your structured report appears here..."
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 font-mono text-xs leading-relaxed outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !form.contentMarkdown.trim()}
              className="asha-btn px-5 py-2 text-xs disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Report"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
