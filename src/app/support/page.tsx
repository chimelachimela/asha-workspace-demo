"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Code2, Headphones, Plus, Send } from "lucide-react";
import {
  addTicket,
  DEMO_RESET_EVENT,
  loadDemoState,
  patchTicket,
} from "@/lib/demo-client-store";
import type { SupportTicket, TaskPriority, TicketStatus } from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { Modal } from "@/components/Modal";
import { EmptyState, StatusBadge } from "@/components/StatusBadge";

export default function SupportPage() {
  const { user } = useRole();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [apiInfoOpen, setApiInfoOpen] = useState(false);

  const [form, setForm] = useState({
    customerName: "",
    customerEmail: "",
    subject: "",
    priority: "medium" as TaskPriority,
    channel: "in_app" as SupportTicket["channel"],
    message: "",
  });

  const load = useCallback(async () => {
    await fetch("/api/tickets", { cache: "no-store" }).catch(() => null);
    const list = [...loadDemoState().tickets].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    setTickets(list);
    setSelectedId((prev) =>
      prev && list.some((t) => t.id === prev) ? prev : list[0]?.id || null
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

  const activeTicket = tickets.find((t) => t.id === selectedId) || tickets[0] || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    const created = addTicket(form);
    setNewOpen(false);
    setSelectedId(created.id);
    setForm({
      customerName: "",
      customerEmail: "",
      subject: "",
      priority: "medium",
      channel: "in_app",
      message: "",
    });
    load();
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !reply.trim()) return;
    const payload = {
      id: activeTicket.id,
      replyBody: reply.trim(),
      replyAuthor: user?.fullName || "Adaeze Okafor",
    };
    await fetch("/api/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    patchTicket(activeTicket.id, {
      replyBody: payload.replyBody,
      replyAuthor: payload.replyAuthor,
    });
    setReply("");
    load();
  };

  const handleStatus = async (status: TicketStatus) => {
    if (!activeTicket) return;
    await fetch("/api/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: activeTicket.id, status }),
    }).catch(() => null);
    patchTicket(activeTicket.id, { status });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Support</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Interactive ticket inbox with sample customer threads — reply or log a new issue.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setApiInfoOpen(true)}
            className="asha-btn-ghost px-4 py-2 text-xs"
          >
            <Code2 className="h-3.5 w-3.5" /> API
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="asha-btn px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Log Issue
          </button>
        </div>
      </div>

      <div className="asha-card min-h-[420px] overflow-hidden">
        {tickets.length === 0 ? (
          <EmptyState
            icon={<Headphones className="h-5 w-5" />}
            title="No support tickets yet"
            description="Log a sample customer issue to test threading and status changes."
            action={
              <button
                onClick={() => setNewOpen(true)}
                className="asha-btn px-4 py-2 text-xs"
              >
                Log Issue
              </button>
            }
          />
        ) : (
          <div className="grid min-h-[460px] grid-cols-1 lg:grid-cols-12">
            <div className="divide-y divide-[var(--border)] border-b border-[var(--border)] lg:col-span-4 lg:border-b-0 lg:border-r">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full px-5 py-4 text-left transition ${
                    activeTicket?.id === t.id
                      ? "bg-[var(--panel)]"
                      : "hover:bg-[var(--panel)]/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold text-[var(--muted)]">
                      {t.ticketCode}
                    </span>
                    <StatusBadge
                      label={t.priority}
                      tone={t.priority === "urgent" ? "orange" : "neutral"}
                    />
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-[var(--ink)]">{t.subject}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {t.customerName} · {formatRelativeDate(t.updatedAt)}
                  </p>
                </button>
              ))}
            </div>

            <div className="flex flex-col lg:col-span-8">
              {activeTicket && (
                <>
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
                    <div>
                      <p className="text-sm font-extrabold text-[var(--ink)]">
                        {activeTicket.subject}
                      </p>
                      <p className="text-xs text-[var(--muted)]">
                        {activeTicket.customerName} · {activeTicket.customerEmail}
                      </p>
                    </div>
                    <select
                      value={activeTicket.status}
                      onChange={(e) => handleStatus(e.target.value as TicketStatus)}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-1.5 text-xs font-bold outline-none"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <div className="flex-1 space-y-3 overflow-y-auto p-6">
                    {activeTicket.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${
                          m.sender === "team" ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                            m.sender === "team"
                              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                              : "bg-[var(--panel)] text-[var(--ink)]"
                          }`}
                        >
                          <p
                            className={`mb-1 text-[10px] font-bold ${
                              m.sender === "team"
                                ? "text-[var(--accent-contrast)]/60"
                                : "text-[var(--muted)]"
                            }`}
                          >
                            {m.authorName}
                          </p>
                          <p>{m.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={handleReply}
                    className="flex gap-2 border-t border-[var(--border)] p-4"
                  >
                    <input
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="Reply..."
                      className="flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-xs outline-none"
                    />
                    <button type="submit" className="asha-btn px-4 py-2 text-xs">
                      <Send className="h-3.5 w-3.5" /> Send
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Log Customer Issue">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              placeholder="Customer name"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
            />
            <input
              required
              type="email"
              value={form.customerEmail}
              onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
              placeholder="Email"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
            />
          </div>
          <input
            required
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            placeholder="Issue subject"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
          />
          <textarea
            required
            rows={4}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="What happened?"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 text-sm outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="asha-btn px-5 py-2 text-xs">
              Create Ticket
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={apiInfoOpen} onClose={() => setApiInfoOpen(false)} title="Demo Support Endpoint">
        <pre className="overflow-x-auto rounded-2xl bg-[var(--ink)] p-4 text-[11px] leading-relaxed text-[var(--accent-contrast)]">
{`POST https://asha-workspace-demo.chimela.workers.dev/api/tickets/ingest
Content-Type: application/json

{
  "customerName": "User name",
  "customerEmail": "user@example.studio",
  "subject": "Short issue title",
  "priority": "medium",
  "channel": "in_app",
  "message": "Full message from the user."
}`}
        </pre>
      </Modal>
    </div>
  );
}
