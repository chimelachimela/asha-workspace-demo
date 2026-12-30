"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, Copy, KeyRound, Pencil, UserPlus, Users } from "lucide-react";
import {
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  getTeamWithCounts,
  getWorkspaceDepartments,
  inviteMember,
  loadDemoState,
  OPEN_WORKSPACE_SETTINGS_EVENT,
  patchMember,
} from "@/lib/demo-client-store";
import {
  AGILE_DEPARTMENTS,
  type Department,
  type TeamMember,
  type UserRole,
} from "@/lib/types";
import { isFullAccessRole, ROLE_META } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { Modal } from "@/components/Modal";
import { EmptyState, StatusBadge } from "@/components/StatusBadge";

export default function TeamPage() {
  const { meta, actualRole, loading: roleLoading } = useRole();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>(AGILE_DEPARTMENTS);
  const [deptFilter, setDeptFilter] = useState<"All" | Department>("All");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [error, setError] = useState("");
  const [resetCodes, setResetCodes] = useState<
    Record<string, { code: string; expiresInMinutes: number }>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [resetBusyId, setResetBusyId] = useState<string | null>(null);
  const [editingHatsId, setEditingHatsId] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editForm, setEditForm] = useState({ fullName: "", email: "", title: "" });
  const [editBusy, setEditBusy] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    title: "",
    department: "Product" as Department,
    secondaryDepartments: [] as Department[],
    role: "member" as UserRole,
  });

  const load = useCallback(async () => {
    await fetch("/api/team", { cache: "no-store" }).catch(() => null);
    const state = loadDemoState();
    setMembers(getTeamWithCounts(state));
    setDepartments(getWorkspaceDepartments(state));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onReset = () => {
      setResetCodes({});
      void load();
    };
    const onUpdate = () => setDepartments(getWorkspaceDepartments(loadDemoState()));
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    window.addEventListener(DEMO_UPDATED_EVENT, onUpdate);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
      window.removeEventListener(DEMO_UPDATED_EVENT, onUpdate);
    };
  }, [load]);

  if (roleLoading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-40 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="bd-card h-64 animate-pulse opacity-60" />
      </div>
    );
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    inviteMember(form);
    setInviteOpen(false);
    setForm({
      fullName: "",
      email: "",
      title: "",
      department: "Product",
      secondaryDepartments: [],
      role: "member",
    });
    load();
  };

  const handleUpdate = async (
    id: string,
    patch: {
      fullName?: string;
      email?: string;
      title?: string;
      department?: Department;
      secondaryDepartments?: Department[];
      role?: UserRole;
    }
  ) => {
    setError("");
    await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    }).catch(() => null);
    patchMember(id, patch);
    load();
  };

  const toggleSecondary = (member: TeamMember, dept: Department) => {
    const current = member.secondaryDepartments || [];
    const next = current.includes(dept)
      ? current.filter((d) => d !== dept)
      : [...current, dept];
    handleUpdate(member.id, { secondaryDepartments: next });
  };

  const openEdit = (member: TeamMember) => {
    setError("");
    setEditingMember(member);
    setEditForm({
      fullName: member.fullName,
      email: member.email,
      title: member.title,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setError("");
    setEditBusy(true);
    try {
      await handleUpdate(editingMember.id, editForm);
      setEditingMember(null);
    } finally {
      setEditBusy(false);
    }
  };

  const handleResetCode = async (member: TeamMember) => {
    setError("");
    setResetBusyId(member.id);
    try {
      const res = await fetch("/api/auth/reset-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id }),
      });
      const json = (await res.json()) as {
        code?: string;
        expiresInMinutes?: number;
        error?: string;
      };
      if (!res.ok || !json.code) {
        setError(json.error || "Could not generate reset code.");
        return;
      }
      setResetCodes((prev) => ({
        ...prev,
        [member.id]: { code: json.code!, expiresInMinutes: json.expiresInMinutes ?? 30 },
      }));
    } finally {
      setResetBusyId(null);
    }
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const primaryMembers =
    deptFilter === "All"
      ? members
      : members.filter((m) => m.department === deptFilter);

  const secondaryMembers =
    deptFilter === "All"
      ? []
      : members.filter(
          (m) =>
            m.department !== deptFilter &&
            (m.secondaryDepartments || []).includes(deptFilter)
        );

  const renderMemberCard = (m: TeamMember) => {
    const generated = resetCodes[m.id];
    const cardTags = Array.from(
      new Set([m.department, ...(m.secondaryDepartments || [])])
    ).filter((d) => d !== "Executive");
    return (
      <div key={m.id} className="bd-card space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-bold text-[var(--accent-contrast)]">
              {m.fullName.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[var(--ink)]">
                {m.fullName}
              </p>
              <p className="truncate text-xs text-[var(--muted)]">{m.email}</p>
              <p className="mt-0.5 text-[11px] font-medium text-[var(--faint)]">
                {m.title} · {m.openTasksCount ?? 0} open task
                {(m.openTasksCount ?? 0) === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <StatusBadge
            label={m.hasPassword ? m.status : "needs password"}
            tone={m.hasPassword ? "emerald" : "orange"}
            dot
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
          {isFullAccessRole(actualRole) ? (
            <>
              <select
                value={m.department}
                onChange={(e) =>
                  handleUpdate(m.id, { department: e.target.value as Department })
                }
                className="rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-1 text-[11px] font-bold text-[var(--ink)] outline-none"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={m.role}
                onChange={(e) =>
                  handleUpdate(m.id, { role: e.target.value as UserRole })
                }
                className="rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-1 text-[11px] font-bold text-[var(--ink)] outline-none"
              >
                <option value="founder">Founder</option>
                <option value="admin">Admin</option>
                <option value="ops_lead">Operations Lead</option>
                <option value="member">Team Member</option>
              </select>
            </>
          ) : (
            <>
              <StatusBadge
                label={(ROLE_META[m.role] ?? ROLE_META.member).label}
                tone="neutral"
              />
              {cardTags.map((d) => (
                <span
                  key={d}
                  className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--faint)]"
                >
                  {d}
                </span>
              ))}
            </>
          )}

          {isFullAccessRole(actualRole) && (
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEdit(m)}
                className="bd-btn-ghost px-2.5 py-1 text-[11px]"
                title="Edit name, email, or job title"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
              <button
                type="button"
                disabled={resetBusyId === m.id}
                onClick={() => handleResetCode(m)}
                className="bd-btn-ghost px-3 py-1 text-[11px] disabled:opacity-50"
                title="Generate a demo 6-digit reset code"
              >
                <KeyRound className="h-3 w-3" />
                {resetBusyId === m.id ? "..." : "Reset code"}
              </button>
            </div>
          )}

          {generated && (
            <button
              type="button"
              onClick={() => copyCode(m.id, generated.code)}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--ok)]/12 px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-[var(--ok)]"
              title={`Demo code (valid ${generated.expiresInMinutes} mins) — click to copy`}
            >
              {generated.code}
              {copiedId === m.id ? (
                <Check className="h-3 w-3" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          )}
        </div>

        {isFullAccessRole(actualRole) && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {cardTags.map((d) => (
                <span
                  key={d}
                  className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--faint)]"
                >
                  {d}
                </span>
              ))}
              <button
                type="button"
                onClick={() =>
                  setEditingHatsId((prev) => (prev === m.id ? null : m.id))
                }
                aria-expanded={editingHatsId === m.id}
                className="inline-flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-[10.5px] font-semibold text-[var(--faint)] transition hover:border-[var(--border)] hover:text-[var(--ink)]"
              >
                <span>{editingHatsId === m.id ? "Done" : "Also covers"}</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${
                    editingHatsId === m.id ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>

            {editingHatsId === m.id && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-[12px] border border-[var(--border)] bg-[var(--panel)] p-2">
                {departments.filter((d) => d !== m.department).map((d) => {
                  const active = (m.secondaryDepartments || []).includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleSecondary(m, d)}
                      className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition ${
                        active
                          ? "border-[var(--ink)] bg-[var(--brand-soft)] text-[var(--ink)]"
                          : "border-[var(--border)] bg-transparent text-[var(--faint)] hover:border-[var(--border-strong)] hover:text-[var(--muted)]"
                      }`}
                    >
                      {active ? `✓ ${d}` : `+ ${d}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Team</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Sample directory by department, role, and multi-hat coverage.
          </p>
        </div>
        {meta.canInviteMembers && (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="bd-btn px-4 py-2 text-xs"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite Member
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setDeptFilter("All")}
          className={`bd-chip px-3.5 py-1.5 text-xs ${
            deptFilter === "All"
              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
              : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
          }`}
        >
          All ({members.length})
        </button>
        {departments.map((dept) => {
          const count = members.filter((m) => m.department === dept).length;
          const active = deptFilter === dept;
          return (
            <button
              key={dept}
              type="button"
              onClick={() => setDeptFilter(dept)}
              className={`bd-chip px-3.5 py-1.5 text-xs ${
                active
                  ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                  : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
              }`}
            >
              {dept}
              {count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
        {isFullAccessRole(actualRole) && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_WORKSPACE_SETTINGS_EVENT))}
            className="bd-chip border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-[11px] text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Manage departments
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-[14px] bg-[var(--danger)]/12 px-4 py-2.5 text-xs font-semibold text-[var(--danger)]">
          {error}
        </div>
      )}

      {primaryMembers.length > 0 || secondaryMembers.length > 0 ? (
        <div className="space-y-6">
          {primaryMembers.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {primaryMembers.map(renderMemberCard)}
            </div>
          )}

          {secondaryMembers.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[var(--muted)]">
                {primaryMembers.length === 0
                  ? `No primary ${deptFilter} members · Also covered by (${secondaryMembers.length})`
                  : `Also covering ${deptFilter} (${secondaryMembers.length})`}
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {secondaryMembers.map(renderMemberCard)}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bd-card">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No teammates in this department"
            description="Invite a teammate and assign them a department and access level."
            action={
              meta.canInviteMembers ? (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="bd-btn px-4 py-2 text-xs"
                >
                  Invite Member
                </button>
              ) : undefined
            }
          />
        </div>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        description="Demo mode: new teammates are saved in your browser session."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <input
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Full name"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <input
            required
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Email address"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Job title (e.g. Product Designer)"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={form.department}
              onChange={(e) => {
                const nextDept = e.target.value as Department;
                setForm({
                  ...form,
                  department: nextDept,
                  secondaryDepartments: form.secondaryDepartments.filter((d) => d !== nextDept),
                });
              }}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="member">Team Member</option>
              <option value="ops_lead">Operations Lead</option>
              <option value="admin">Admin</option>
              <option value="founder">Founder</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[var(--muted)]">
              Also covers (optional)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {departments.filter((d) => d !== form.department).map((d) => {
                const active = form.secondaryDepartments.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        secondaryDepartments: active
                          ? form.secondaryDepartments.filter((x) => x !== d)
                          : [...form.secondaryDepartments, d],
                      })
                    }
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "border-[var(--ink)] bg-[var(--brand-soft)] text-[var(--ink)]"
                        : "border-[var(--border)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {active ? `✓ ${d}` : `+ ${d}`}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="bd-btn px-5 py-2 text-xs">
              Invite
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title="Edit Team Member"
        description="Update display name, email, or job title."
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Full name
            </label>
            <input
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              placeholder="Full name"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Email address
            </label>
            <input
              required
              type="email"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              placeholder="Email address"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Job title
            </label>
            <input
              required
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              placeholder="Job title (e.g. Product Lead)"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editBusy}
              className="bd-btn px-5 py-2 text-xs disabled:opacity-50"
            >
              {editBusy ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
