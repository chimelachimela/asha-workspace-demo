"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Code2, Headphones, Plus, Search, Send } from "lucide-react";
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

const STATUS_FILTERS: { id: "all" | TicketStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "in_progress", label: "In Progress" },
  { id: "resolved", label: "Resolved" },
];

export default function SupportPage() {
  const { user } = useRole();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | TicketStatus>("all");
  const [query, setQuery] = useState("");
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

  const filteredTickets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.customerEmail.toLowerCase().includes(q) ||
        t.ticketCode.toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, query]);

  const activeTicket =
    filteredTickets.find((t) => t.id === selectedId) ||
    tickets.find((t) => t.id === selectedId) ||
    filteredTickets[0] ||
    null;

  const handleSelectTicket = (id: string) => {
    setSelectedId(id);
    setMobileDetailOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    const created = addTicket(form);
    setNewOpen(false);
    setStatusFilter("all");
    setSelectedId(created.id);
    setMobileDetailOpen(true);
    setForm({
      customerName: "",
      customerEmail: "",
      subject: "",
      priority: "medium",
      channel: "in_app",
      message: "",
    });
    void load();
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
    void load();
  };

  const handleStatus = async (status: TicketStatus) => {
    if (!activeTicket) return;
    await fetch("/api/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: activeTicket.id, status }),
    }).catch(() => null);
    patchTicket(activeTicket.id, { status });
    void load();
  };

  const statusDotColor = (s: TicketStatus) =>
    s === "resolved" ? "bg-[var(--ok)]" : s === "in_progress" ? "bg-[var(--warn)]" : "bg-[var(--ink)]";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Support</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Independent split-pane inbox — scan tickets on the left and reply live on the right.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setApiInfoOpen(true)}
            className="bd-btn-ghost px-4 py-2 text-xs"
          >
            <Code2 className="h-3.5 w-3.5" /> API
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="bd-btn px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Log Issue
          </button>
        </div>
      </div>

      <div className="bd-card overflow-hidden">
        {tickets.length === 0 ? (
          <EmptyState
            icon={<Headphones className="h-5 w-5" />}
            title="No support tickets yet"
            description="Log a sample customer issue to test threading and status changes."
            action={
              <button
                onClick={() => setNewOpen(true)}
                className="bd-btn px-4 py-2 text-xs"
              >
                Log Issue
              </button>
            }
          />
        ) : (
          <div className="grid h-[calc(100vh-13.5rem)] min-h-[480px] max-h-[760px] grid-cols-1 lg:grid-cols-12">
            {/* Left pane: searchable, independently scrollable ticket list */}
            <div
              className={`min-h-0 flex-col border-[var(--border)] lg:col-span-4 lg:flex lg:border-r ${
                mobileDetailOpen ? "hidden" : "flex"
              }`}
            >
              <div className="space-y-2.5 border-b border-[var(--border)] p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--faint)]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search tickets..."
                    className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--paper)] py-2 pl-8 pr-3 text-xs outline-none focus:border-[var(--ink)]"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {STATUS_FILTERS.map((st) => {
                    const active = statusFilter === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStatusFilter(st.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                            : "text-[var(--muted)] hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]"
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
                {filteredTickets.length > 0 ? (
                  filteredTickets.map((t) => {
                    const isActive = activeTicket?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTicket(t.id)}
                        className={`w-full px-4 py-3 text-left transition ${
                          isActive
                            ? "bg-[var(--brand-soft)] shadow-[inset_2px_0_0_var(--ink)]"
                            : "hover:bg-[var(--panel)]/65"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-[var(--muted)]">
                            <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor(t.status)}`} />
                            {t.ticketCode}
                          </span>
                          <span className="text-[10.5px] text-[var(--faint)]">
                            {formatRelativeDate(t.updatedAt)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[13px] font-semibold text-[var(--ink)]">
                          {t.subject}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] text-[var(--muted)]">
                            {t.customerName}
                          </span>
                          {t.priority === "urgent" && (
                            <StatusBadge label="urgent" tone="orange" />
                          )}
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <p className="px-4 py-10 text-center text-xs text-[var(--muted)]">
                    No tickets match this filter.
                  </p>
                )}
              </div>
            </div>

            {/* Right pane: sticky header, scrollable thread, sticky reply bar */}
            <div
              className={`min-h-0 flex-col lg:col-span-8 lg:flex ${
                mobileDetailOpen ? "flex" : "hidden"
              }`}
            >
              {activeTicket ? (
                <>
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMobileDetailOpen(false)}
                        className="rounded-full p-1.5 text-[var(--muted)] hover:bg-[var(--brand-soft)] lg:hidden"
                        aria-label="Back to tickets"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--ink)]">
                          {activeTicket.subject}
                        </p>
                        <p className="truncate text-xs text-[var(--muted)]">
                          {activeTicket.ticketCode} · {activeTicket.customerName} ·{" "}
                          {activeTicket.customerEmail}
                        </p>
                      </div>
                    </div>
                    <select
                      value={activeTicket.status}
                      onChange={(e) => handleStatus(e.target.value as TicketStatus)}
                      aria-label="Ticket status"
                      className="shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-1.5 text-xs font-bold outline-none"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>

                  <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
                    {activeTicket.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${
                          m.sender === "team" ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                            m.sender === "team"
                              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                              : "border border-[var(--border)] bg-[var(--panel)] text-[var(--ink)]"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-4">
                            <span
                              className={`text-[10px] font-bold ${
                                m.sender === "team"
                                  ? "text-[var(--accent-contrast)]/65"
                                  : "text-[var(--muted)]"
                              }`}
                            >
                              {m.authorName}
                            </span>
                            <span
                              className={`text-[10px] ${
                                m.sender === "team"
                                  ? "text-[var(--accent-contrast)]/55"
                                  : "text-[var(--faint)]"
                              }`}
                            >
                              {formatRelativeDate(m.createdAt)}
                            </span>
                          </div>
                          <p>{m.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleReply}
                    className="flex shrink-0 gap-2 border-t border-[var(--border)] bg-[var(--panel)]/40 p-3.5"
                  >
                    <input
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="Write a reply..."
                      className="flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs outline-none focus:border-[var(--ink)]"
                    />
                    <button
                      type="submit"
                      disabled={!reply.trim()}
                      className="bd-btn px-4 py-2 text-xs disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" /> Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--muted)]">
                  Select a ticket to view the conversation.
                </div>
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
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="bd-btn px-5 py-2 text-xs">
              Create Ticket
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={apiInfoOpen} onClose={() => setApiInfoOpen(false)} title="Support Ingest Endpoint">
        <pre className="overflow-x-auto rounded-2xl bg-[var(--ink)] p-4 text-[11px] leading-relaxed text-[var(--accent-contrast)]">
{`POST ${typeof window !== "undefined" ? window.location.origin : "https://backdesk.chimela.workers.dev"}/api/v1/ingest/tickets
Content-Type: application/json
x-workspace-key: wk_your_ingest_key_from_connections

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
