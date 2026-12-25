"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckSquare, FileText, Save, Sparkles } from "lucide-react";
import {
  addReport,
  DEMO_RESET_EVENT,
  loadDemoState,
} from "@/lib/demo-client-store";
import type { WorkReport } from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { EmptyState, StatusBadge } from "@/components/StatusBadge";

export default function ReportsPage() {
  const { user } = useRole();
  const [reports, setReports] = useState<WorkReport[]>([]);
  const [selected, setSelected] = useState<WorkReport | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [saving, setSaving] = useState(false);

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
    setSelected((prev) =>
      prev && list.some((r) => r.id === prev.id) ? prev : list[0] || null
    );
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
          lines.push(`- Blocked: ${t.title}${tag} (${t.progress}% done)`);
        } else {
          lines.push(`- In progress: ${t.title}${tag} (${t.progress}% done, ${t.department})`);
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
      setSelected(created);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Work Reports</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Drop bullet points of what you finished — let AI write the clean summary.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="asha-card overflow-hidden lg:col-span-5">
          {reports.length > 0 ? (
            <div className="divide-y divide-[var(--border)]">
              {reports.map((rep) => (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setSelected(rep)}
                  className={`w-full px-5 py-4 text-left transition ${
                    selected?.id === rep.id ? "bg-[var(--panel)]" : "hover:bg-[var(--panel)]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-[var(--ink)]">{rep.title}</p>
                    {rep.aiDrafted && <StatusBadge label="AI" tone="violet" />}
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {rep.authorName} · {rep.periodLabel} · {formatRelativeDate(rep.createdAt)}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No reports published yet"
              description="Write your first work update using the AI drafter."
            />
          )}

          {selected && (
            <div className="border-t border-[var(--border)] bg-[var(--panel)]/50 p-5">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ink)]">
                {selected.contentMarkdown}
              </pre>
            </div>
          )}
        </div>

        <form onSubmit={handlePublish} className="asha-card space-y-4 p-6 lg:col-span-7">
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

          <textarea
            required
            rows={10}
            value={form.contentMarkdown}
            onChange={(e) => setForm({ ...form, contentMarkdown: e.target.value })}
            placeholder="Your polished report appears here..."
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 text-xs leading-relaxed outline-none focus:border-[var(--ink)]"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !form.contentMarkdown.trim()}
              className="asha-btn px-5 py-2.5 text-xs disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
