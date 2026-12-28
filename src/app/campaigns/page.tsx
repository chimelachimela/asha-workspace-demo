"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Eye, Mail, Pencil, Plus, Save, Send, Trash2 } from "lucide-react";
import {
  addCampaign,
  deleteCampaign,
  DEMO_RESET_EVENT,
  getCampaignSegments,
  loadDemoState,
  updateCampaign,
} from "@/lib/demo-client-store";
import type { CampaignSegment, EmailCampaign } from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { MarkdownView } from "@/components/MarkdownView";
import { useRole } from "@/components/RoleContext";
import { Modal } from "@/components/Modal";
import { EmptyState, RestrictedState, StatusBadge } from "@/components/StatusBadge";

interface SegmentCounts {
  all: number;
  active: number;
  vip: number;
  inactive: number;
}

export default function CampaignsPage() {
  const { meta, loading: roleLoading } = useRole();
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [segments, setSegments] = useState<SegmentCounts>({
    all: 0,
    active: 0,
    vip: 0,
    inactive: 0,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [editDraft, setEditDraft] = useState({
    name: "",
    subject: "",
    segment: "all" as CampaignSegment,
    bodyText: "",
  });
  const [savedToast, setSavedToast] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    subject: "",
    segment: "all" as CampaignSegment,
    status: "draft" as "draft" | "scheduled" | "sent",
    bodyText: "",
  });

  const load = useCallback(async () => {
    await fetch("/api/campaigns", { cache: "no-store" }).catch(() => null);
    const state = loadDemoState();
    setCampaigns(state.campaigns);
    setSegments(getCampaignSegments(state));
    setSelectedId((prev) =>
      prev && state.campaigns.some((c) => c.id === prev)
        ? prev
        : state.campaigns[0]?.id || null
    );
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onReset = () => {
      setMobileDetailOpen(false);
      setMode("preview");
      void load();
    };
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
    };
  }, [load]);

  const activeCampaign =
    campaigns.find((c) => c.id === selectedId) || campaigns[0] || null;

  const openCampaign = (cmp: EmailCampaign) => {
    setSelectedId(cmp.id);
    setMode("preview");
    setEditDraft({
      name: cmp.name,
      subject: cmp.subject,
      segment: cmp.segment,
      bodyText: cmp.bodyText,
    });
    setMobileDetailOpen(true);
  };

  const enterEdit = () => {
    if (!activeCampaign) return;
    setEditDraft({
      name: activeCampaign.name,
      subject: activeCampaign.subject,
      segment: activeCampaign.segment,
      bodyText: activeCampaign.bodyText,
    });
    setMode("edit");
  };

  if (roleLoading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-40 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="asha-card h-64 animate-pulse opacity-60" />
      </div>
    );
  }

  if (!meta.canAccessEmail) {
    return (
      <RestrictedState
        moduleName="Email"
        allowedRoles="Founder, Admin, Operations Lead, or Marketing"
      />
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, audienceCount: segments[form.segment] || 0 };
    await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    const created = addCampaign(payload);
    setModalOpen(false);
    setForm({ name: "", subject: "", segment: "all", status: "draft", bodyText: "" });
    setSelectedId(created.id);
    setMode("preview");
    setMobileDetailOpen(true);
    void load();
  };

  const handleSaveEdit = async () => {
    if (!activeCampaign) return;
    const payload = {
      id: activeCampaign.id,
      ...editDraft,
      audienceCount: segments[editDraft.segment] || 0,
    };
    await fetch("/api/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    updateCampaign(activeCampaign.id, {
      name: editDraft.name,
      subject: editDraft.subject,
      segment: editDraft.segment,
      bodyText: editDraft.bodyText,
      audienceCount: payload.audienceCount,
    });
    setMode("preview");
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
    void load();
  };

  const handleStatus = async (status: EmailCampaign["status"]) => {
    if (!activeCampaign) return;
    await fetch("/api/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: activeCampaign.id, status }),
    }).catch(() => null);
    updateCampaign(activeCampaign.id, { status });
    void load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/campaigns?id=${id}`, { method: "DELETE" }).catch(() => null);
    deleteCampaign(id);
    setMode("preview");
    void load();
  };

  const statusTone = (s: EmailCampaign["status"]) =>
    s === "sent" ? "emerald" : s === "scheduled" ? "amber" : "neutral";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Email</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Audience segments synced with Clients · Click any campaign to preview, edit, or update status.
          </p>
        </div>
        {meta.canSendCampaigns && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="asha-btn px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> New Campaign
          </button>
        )}
      </div>

      {/* Monochrome-disciplined segment strip (no AI purple!) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { key: "all", label: "All Users", color: "var(--ink)" },
          { key: "active", label: "Active", color: "var(--ok)" },
          { key: "vip", label: "VIP", color: "var(--ink)" },
          { key: "inactive", label: "Inactive", color: "var(--muted)" },
        ].map((seg) => (
          <div key={seg.key} className="asha-card px-5 py-4">
            <p className="text-xs font-semibold text-[var(--muted)]">{seg.label}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums" style={{ color: seg.color }}>
              {segments[seg.key as keyof SegmentCounts]}
            </p>
          </div>
        ))}
      </div>

      <div className="asha-card overflow-hidden">
        {campaigns.length === 0 ? (
          <EmptyState
            icon={<Mail className="h-5 w-5" />}
            title="No campaigns sent yet"
            description="Draft a sample campaign targeting your demo client segments."
            action={
              meta.canSendCampaigns && (
                <button
                  onClick={() => setModalOpen(true)}
                  className="asha-btn px-4 py-2 text-xs"
                >
                  Create first draft
                </button>
              )
            }
          />
        ) : (
          <div className="grid h-[calc(100vh-20rem)] min-h-[440px] max-h-[680px] grid-cols-1 lg:grid-cols-12">
            {/* Left pane: clickable scrollable campaign list */}
            <div
              className={`min-h-0 flex-col border-[var(--border)] lg:col-span-4 lg:flex lg:border-r ${
                mobileDetailOpen ? "hidden" : "flex"
              }`}
            >
              <div className="border-b border-[var(--border)] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--faint)]">
                Campaigns ({campaigns.length})
              </div>
              <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
                {campaigns.map((c) => {
                  const isActive = activeCampaign?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openCampaign(c)}
                      className={`w-full px-4 py-3.5 text-left transition ${
                        isActive
                          ? "bg-[var(--brand-soft)] shadow-[inset_2px_0_0_var(--ink)]"
                          : "hover:bg-[var(--panel)]/65"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                          {c.name}
                        </p>
                        <StatusBadge label={c.status} tone={statusTone(c.status)} />
                      </div>
                      <p className="mt-1 truncate text-[11.5px] text-[var(--muted)]">
                        {c.subject}
                      </p>
                      <p className="mt-1 text-[10.5px] text-[var(--faint)]">
                        {c.audienceCount} recipients · {c.segment}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right pane: Live Preview / Editor Studio */}
            <div
              className={`min-h-0 flex-col lg:col-span-8 lg:flex ${
                mobileDetailOpen ? "flex" : "hidden"
              }`}
            >
              {activeCampaign ? (
                <>
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMobileDetailOpen(false)}
                        className="rounded-full p-1.5 text-[var(--muted)] hover:bg-[var(--brand-soft)] lg:hidden"
                        aria-label="Back to campaigns"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--ink)]">
                          {activeCampaign.name}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {savedToast
                            ? "Saved locally"
                            : `Created ${formatRelativeDate(activeCampaign.createdAt)}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {meta.canSendCampaigns && (
                        <div className="flex rounded-full border border-[var(--border-strong)] bg-[var(--paper)] p-0.5">
                          <button
                            type="button"
                            onClick={() => setMode("preview")}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              mode === "preview"
                                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                                : "text-[var(--muted)]"
                            }`}
                          >
                            <Eye className="h-3 w-3" /> Preview
                          </button>
                          <button
                            type="button"
                            onClick={enterEdit}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              mode === "edit"
                                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                                : "text-[var(--muted)]"
                            }`}
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                        </div>
                      )}
                      {meta.canSendCampaigns && (
                        <button
                          type="button"
                          onClick={() => handleDelete(activeCampaign.id)}
                          className="rounded-full p-2 text-[var(--faint)] transition hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
                          aria-label="Delete campaign"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
                    {mode === "edit" ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                              Campaign name
                            </label>
                            <input
                              value={editDraft.name}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, name: e.target.value })
                              }
                              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2 text-sm outline-none focus:border-[var(--ink)]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                              Audience segment
                            </label>
                            <select
                              value={editDraft.segment}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  segment: e.target.value as CampaignSegment,
                                })
                              }
                              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2 text-sm outline-none"
                            >
                              <option value="all">All ({segments.all})</option>
                              <option value="active">Active ({segments.active})</option>
                              <option value="vip">VIP ({segments.vip})</option>
                              <option value="inactive">Inactive ({segments.inactive})</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                            Subject line
                          </label>
                          <input
                            value={editDraft.subject}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, subject: e.target.value })
                            }
                            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2 text-sm outline-none focus:border-[var(--ink)]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                            Message body
                          </label>
                          <textarea
                            rows={9}
                            value={editDraft.bodyText}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, bodyText: e.target.value })
                            }
                            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 text-sm leading-relaxed outline-none focus:border-[var(--ink)]"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setMode("preview")}
                            className="asha-btn-ghost px-4 py-2 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEdit}
                            className="asha-btn px-5 py-2 text-xs"
                          >
                            <Save className="h-3.5 w-3.5" /> Save changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mx-auto max-w-xl rounded-[18px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-sm">
                        <div className="space-y-1.5 border-b border-[var(--border)] px-6 py-4 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--muted)]">
                              <strong className="text-[var(--ink)]">To:</strong>{" "}
                              <span className="capitalize">{activeCampaign.segment}</span>{" "}
                              segment ({activeCampaign.audienceCount} recipients)
                            </span>
                            <StatusBadge
                              label={activeCampaign.status}
                              tone={statusTone(activeCampaign.status)}
                            />
                          </div>
                          <p className="text-[var(--muted)]">
                            <strong className="text-[var(--ink)]">Subject:</strong>{" "}
                            {activeCampaign.subject}
                          </p>
                        </div>
                        <div className="px-6 py-6">
                          <MarkdownView content={activeCampaign.bodyText} />
                        </div>
                      </div>
                    )}
                  </div>

                  {meta.canSendCampaigns && mode === "preview" && (
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--panel)]/40 px-5 py-3">
                      <span className="text-[11px] text-[var(--muted)]">
                        {activeCampaign.status === "sent" && activeCampaign.sentAt
                          ? `Sent ${formatRelativeDate(activeCampaign.sentAt)} (demo)`
                          : activeCampaign.status === "scheduled"
                            ? "Queued for scheduled send (demo)"
                            : "Draft — ready to schedule or send"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeCampaign.status !== "draft" && (
                          <button
                            type="button"
                            onClick={() => handleStatus("draft")}
                            className="asha-btn-ghost px-3 py-1.5 text-[11px]"
                          >
                            Move to Draft
                          </button>
                        )}
                        {activeCampaign.status !== "scheduled" && (
                          <button
                            type="button"
                            onClick={() => handleStatus("scheduled")}
                            className="asha-btn-ghost px-3 py-1.5 text-[11px]"
                          >
                            Schedule
                          </button>
                        )}
                        {activeCampaign.status !== "sent" && (
                          <button
                            type="button"
                            onClick={() => handleStatus("sent")}
                            className="asha-btn px-3.5 py-1.5 text-[11px]"
                          >
                            <Send className="h-3 w-3" /> Mark Sent
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--muted)]">
                  Select a campaign to preview or edit.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Email Campaign"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Campaign name"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
          />
          <input
            required
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            placeholder="Subject line"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
          />
          <select
            value={form.segment}
            onChange={(e) =>
              setForm({ ...form, segment: e.target.value as CampaignSegment })
            }
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
          >
            <option value="all">All ({segments.all})</option>
            <option value="active">Active ({segments.active})</option>
            <option value="vip">VIP ({segments.vip})</option>
            <option value="inactive">Inactive ({segments.inactive})</option>
          </select>
          <textarea
            required
            rows={6}
            value={form.bodyText}
            onChange={(e) => setForm({ ...form, bodyText: e.target.value })}
            placeholder="Write your message..."
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 text-sm outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="asha-btn px-5 py-2 text-xs">
              <Send className="h-3.5 w-3.5" /> Save Draft
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
