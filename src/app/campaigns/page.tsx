"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Mail, Plus, Send } from "lucide-react";
import {
  addCampaign,
  DEMO_RESET_EVENT,
  getCampaignSegments,
  loadDemoState,
} from "@/lib/demo-client-store";
import type { CampaignSegment, EmailCampaign } from "@/lib/types";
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
    addCampaign(payload);
    setModalOpen(false);
    setForm({ name: "", subject: "", segment: "all", status: "draft", bodyText: "" });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Email</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Audience segments synced with Clients · Drafts persist locally in this demo.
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

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { key: "all", label: "All Users", color: "var(--ink)" },
          { key: "active", label: "Active", color: "var(--ok)" },
          { key: "vip", label: "VIP", color: "var(--ai)" },
          { key: "inactive", label: "Inactive", color: "var(--danger)" },
        ].map((seg) => (
          <div key={seg.key} className="asha-card p-5">
            <p className="text-xs font-bold text-[var(--muted)]">{seg.label}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums" style={{ color: seg.color }}>
              {segments[seg.key as keyof SegmentCounts]}
            </p>
          </div>
        ))}
      </div>

      <div className="asha-card overflow-hidden">
        {campaigns.length > 0 ? (
          <div className="divide-y divide-[var(--border)]">
            {campaigns.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
              >
                <div>
                  <p className="text-sm font-bold text-[var(--ink)]">{c.name}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {c.subject} · {c.audienceCount} recipients ({c.segment})
                  </p>
                </div>
                <StatusBadge
                  label={c.status}
                  tone={
                    c.status === "sent"
                      ? "emerald"
                      : c.status === "scheduled"
                        ? "blue"
                        : "neutral"
                  }
                />
              </div>
            ))}
          </div>
        ) : (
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
