"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Circle,
  CircleDot,
  Clock,
  ExternalLink,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  addGithubIssue,
  addTask,
  deleteTask,
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  getWorkspaceDepartments,
  inviteMember,
  loadDemoState,
  patchTask,
} from "@/lib/demo-client-store";
import { DEMO_GITHUB_REPOS, type GitHubFeedItem } from "@/lib/demo-seed";
import { FigmaIcon, GitHubIcon } from "@/components/BrandIcons";
import { FigmaEmbed, isValidFigmaUrl } from "@/components/FigmaEmbed";
import {
  AGILE_DEPARTMENTS,
  type Department,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type TeamMember,
  type UserRole,
} from "@/lib/types";
import { formatShortDate } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { Modal } from "@/components/Modal";
import { EmptyState, StatusBadge } from "@/components/StatusBadge";

const STATUSES: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "Doing" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: "in_progress",
  in_progress: "review",
  review: "done",
  done: "todo",
};

const GH_STATES: { id: "all" | GitHubFeedItem["state"]; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "draft", label: "Draft" },
  { id: "merged", label: "Merged" },
  { id: "closed", label: "Closed" },
];

const GH_RANGES: { id: "24h" | "7d" | "30d" | "all"; label: string; ms: number | null }[] = [
  { id: "24h", label: "24h", ms: 24 * 60 * 60 * 1000 },
  { id: "7d", label: "7d", ms: 7 * 24 * 60 * 60 * 1000 },
  { id: "30d", label: "30d", ms: 30 * 24 * 60 * 60 * 1000 },
  { id: "all", label: "All", ms: null },
];

// Strict monochrome + functional status priority tokens (NO AI purple!)
const PRIORITY_META: Record<
  TaskPriority,
  { label: string; textClass: string; dotClass?: string }
> = {
  urgent: { label: "Urgent", textClass: "text-[var(--danger)]", dotClass: "bg-[var(--danger)]" },
  high: { label: "High", textClass: "text-[var(--warn)]", dotClass: "bg-[var(--warn)]" },
  medium: { label: "Medium", textClass: "text-[var(--muted)]" },
  low: { label: "Low", textClass: "text-[var(--faint)]" },
};

function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  const shortDate = formatShortDate(iso);
  if (mins < 1) return `just now · ${shortDate}`;
  if (mins < 60) return `${mins}m ago · ${shortDate}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago · ${shortDate}`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago · ${shortDate}`;
  return shortDate;
}

function StatusGlyph({ status }: { status: TaskStatus }) {
  if (status === "done") return <CheckCircle2 className="h-4 w-4 text-[var(--ok)]" />;
  if (status === "review") return <CircleDot className="h-4 w-4 text-[var(--ink)]" />;
  if (status === "in_progress") return <Clock className="h-4 w-4 text-[var(--warn)]" />;
  return <Circle className="h-4 w-4 text-[var(--faint)]" />;
}

export default function TasksPage() {
  const { meta, user } = useRole();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>(AGILE_DEPARTMENTS);
  const [selectedStatuses, setSelectedStatuses] = useState<TaskStatus[]>([]);
  const [sprintFilter, setSprintFilter] = useState<string>("All");
  const [deptFilter, setDeptFilter] = useState<"All" | Department>("All");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskModal, setTaskModal] = useState(false);
  const [inviteModal, setInviteModal] = useState(false);
  const [tab, setTab] = useState<"tasks" | "github">("tasks");
  const [ghItems, setGhItems] = useState<GitHubFeedItem[]>([]);
  const [ghNowMs, setGhNowMs] = useState<number>(0);
  const [ghRepos] = useState<string[]>(DEMO_GITHUB_REPOS);
  const [ghLoading, setGhLoading] = useState(false);
  const [ghError, setGhError] = useState("");
  const [ghStateFilter, setGhStateFilter] = useState<"all" | GitHubFeedItem["state"]>("open");
  const [ghRangeFilter, setGhRangeFilter] = useState<"24h" | "7d" | "30d" | "all">("7d");
  const [ghTypeFilter, setGhTypeFilter] = useState<"all" | "pr" | "issue">("all");
  const [ghRepoFilter, setGhRepoFilter] = useState<string>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [ghModal, setGhModal] = useState(false);
  const [ghForm, setGhForm] = useState({
    repo: DEMO_GITHUB_REPOS[0],
    title: "",
    body: "",
  });

  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    priority: "medium" as TaskPriority,
    assigneeName: "",
    dueDate: "",
    sprint: "",
    department: "Product" as Department,
    blockedByTaskId: "",
    figmaUrl: "",
    githubUrl: "",
  });

  const [inviteForm, setInviteForm] = useState({
    fullName: "",
    email: "",
    title: "Team Member",
    department: "Product" as Department,
    role: "member" as UserRole,
  });

  const load = useCallback(async () => {
    await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
    const state = loadDemoState();
    setTasks(state.tasks);
    setMembers(state.teamMembers);
    setDepartments(getWorkspaceDepartments(state));
  }, []);

  const loadGithub = useCallback(async () => {
    setGhLoading(true);
    setGhError("");
    try {
      await fetch("/api/github", { cache: "no-store" }).catch(() => null);
      const items = [...loadDemoState().githubItems].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      setGhNowMs(Date.now());
      setGhItems(items);
    } finally {
      setGhLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
      void loadGithub();
    }, 0);
    const onReset = () => {
      setSelectedTaskId(null);
      void load();
      void loadGithub();
    };
    const onUpdate = () => setDepartments(getWorkspaceDepartments(loadDemoState()));
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    window.addEventListener(DEMO_UPDATED_EVENT, onUpdate);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
      window.removeEventListener(DEMO_UPDATED_EVENT, onUpdate);
    };
  }, [load, loadGithub]);

  const sprints = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (t.sprint?.trim()) set.add(t.sprint.trim());
    }
    return Array.from(set);
  }, [tasks]);

  const taskById = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const selectedTask = selectedTaskId ? taskById.get(selectedTaskId) || null : null;

  const ghBaseFiltered = useMemo(() => {
    const range = GH_RANGES.find((r) => r.id === ghRangeFilter);
    const cutoff = range?.ms && ghNowMs > 0 ? ghNowMs - range.ms : null;
    return ghItems.filter((item) => {
      if (ghTypeFilter !== "all" && item.type !== ghTypeFilter) return false;
      if (ghRepoFilter !== "all" && item.repo !== ghRepoFilter) return false;
      if (cutoff !== null) {
        const ts = new Date(item.updatedAt).getTime();
        if (Number.isNaN(ts) || ts < cutoff) return false;
      }
      return true;
    });
  }, [ghItems, ghRangeFilter, ghTypeFilter, ghRepoFilter, ghNowMs]);

  const visibleGhItems = useMemo(() => {
    if (ghStateFilter === "all") return ghBaseFiltered;
    return ghBaseFiltered.filter((item) => item.state === ghStateFilter);
  }, [ghBaseFiltered, ghStateFilter]);

  const ghStateCounts = useMemo(() => {
    const counts: Record<"all" | GitHubFeedItem["state"], number> = {
      all: ghBaseFiltered.length,
      open: 0,
      draft: 0,
      merged: 0,
      closed: 0,
    };
    for (const item of ghBaseFiltered) {
      counts[item.state] = (counts[item.state] ?? 0) + 1;
    }
    return counts;
  }, [ghBaseFiltered]);

  const hiddenOlderOpenCount = useMemo(() => {
    if (ghStateFilter !== "open" || ghRangeFilter === "all" || ghNowMs === 0) return 0;
    const range = GH_RANGES.find((r) => r.id === ghRangeFilter);
    if (!range?.ms) return 0;
    const cutoff = ghNowMs - range.ms;
    return ghItems.filter((item) => {
      if (item.state !== "open") return false;
      if (ghTypeFilter !== "all" && item.type !== ghTypeFilter) return false;
      if (ghRepoFilter !== "all" && item.repo !== ghRepoFilter) return false;
      const ts = new Date(item.updatedAt).getTime();
      return !Number.isNaN(ts) && ts < cutoff;
    }).length;
  }, [ghItems, ghStateFilter, ghRangeFilter, ghTypeFilter, ghRepoFilter, ghNowMs]);

  const ghFilterSummary = useMemo(() => {
    const parts: string[] = [];
    const stateLabel = GH_STATES.find((s) => s.id === ghStateFilter)?.label || "Open";
    const rangeLabel = GH_RANGES.find((r) => r.id === ghRangeFilter)?.label || "7d";
    parts.push(stateLabel, rangeLabel);
    if (ghTypeFilter !== "all") {
      parts.push(ghTypeFilter === "pr" ? "PRs" : "Issues");
    }
    if (ghRepoFilter !== "all") {
      parts.push(ghRepoFilter.split("/")[1] || ghRepoFilter);
    }
    return parts.join(" · ");
  }, [ghStateFilter, ghRangeFilter, ghTypeFilter, ghRepoFilter]);

  const activeTaskFilterCount =
    selectedStatuses.length +
    (deptFilter !== "All" ? 1 : 0) +
    (sprintFilter !== "All" ? 1 : 0);

  const toggleStatusFilter = (s: TaskStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignee = members.find((m) => m.fullName === taskForm.assigneeName);
    const payload = {
      ...taskForm,
      assigneeEmail: assignee?.email || "",
      blockedByTaskId: taskForm.blockedByTaskId || null,
    };
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    addTask(payload);
    setTaskModal(false);
    setTaskForm({
      title: "",
      description: "",
      priority: "medium",
      assigneeName: "",
      dueDate: "",
      sprint: "",
      department: "Product",
      blockedByTaskId: "",
      figmaUrl: "",
      githubUrl: "",
    });
    void load();
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setGhError("");
    await fetch("/api/github", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ghForm),
    }).catch(() => null);
    const author = user?.fullName
      ? user.fullName.toLowerCase().split(" ")[0]
      : "adaeze-o";
    addGithubIssue({ repo: ghForm.repo, title: ghForm.title, author });
    setGhModal(false);
    setGhForm({ repo: ghForm.repo, title: "", body: "" });
    void loadGithub();
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "invite", ...inviteForm }),
    }).catch(() => null);
    inviteMember(inviteForm);
    setInviteModal(false);
    setInviteForm({
      fullName: "",
      email: "",
      title: "Team Member",
      department: "Product",
      role: "member",
    });
    void load();
  };

  const handlePatch = async (id: string, patch: Partial<TaskItem>) => {
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    }).catch(() => null);
    patchTask(id, patch);
    void load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/tasks?id=${id}`, { method: "DELETE" }).catch(() => null);
    deleteTask(id);
    if (selectedTaskId === id) setSelectedTaskId(null);
    void load();
  };

  const visibleTasks = tasks.filter((t) => {
    if (selectedStatuses.length > 0 && !selectedStatuses.includes(t.status)) return false;
    if (sprintFilter !== "All" && t.sprint !== sprintFilter) return false;
    if (deptFilter !== "All" && t.department !== deptFilter) return false;
    return true;
  });

  const selectedTaskBlocker = selectedTask?.blockedByTaskId
    ? taskById.get(selectedTask.blockedByTaskId)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Tasks</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Click any task to inspect details, dependencies, and linked design or PR context.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tab === "github" ? (
            <>
              <button
                type="button"
                onClick={loadGithub}
                className="bd-btn-ghost px-3.5 py-2 text-xs"
                aria-label="Refresh GitHub"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${ghLoading ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setGhModal(true)}
                className="bd-btn px-4 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                New Issue
              </button>
            </>
          ) : (
            <>
              {meta.canInviteMembers && (
                <button
                  type="button"
                  onClick={() => setInviteModal(true)}
                  className="bd-btn-ghost px-4 py-2 text-xs"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Invite
                </button>
              )}
              <button
                type="button"
                onClick={() => setTaskModal(true)}
                className="bd-btn px-4 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                New Task
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tasks / GitHub Tabs + Collapsible Filter Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("tasks")}
            className={`bd-chip px-4 py-1.5 text-xs ${
              tab === "tasks"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            Tasks ({visibleTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("github")}
            className={`bd-chip px-4 py-1.5 text-xs ${
              tab === "github"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
            }`}
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            GitHub ({visibleGhItems.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          aria-expanded={filtersOpen}
          className={`bd-chip px-3.5 py-1.5 text-xs transition ${
            filtersOpen
              ? "border border-[var(--ink)] bg-[var(--brand-soft)] text-[var(--ink)]"
              : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>
            {tab === "github"
              ? `Filters · ${ghFilterSummary}`
              : activeTaskFilterCount > 0
                ? `Filters · ${activeTaskFilterCount}`
                : "Filters"}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {tab === "github" ? (
        <div className="space-y-4">
          {ghError && (
            <div className="rounded-[14px] bg-[var(--danger)]/12 px-4 py-2.5 text-xs font-semibold text-[var(--danger)]">
              {ghError}
            </div>
          )}

          {filtersOpen && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--panel)] p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {GH_STATES.map((st) => {
                  const active = ghStateFilter === st.id;
                  const count = ghStateCounts[st.id] ?? 0;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setGhStateFilter(st.id)}
                      className={`bd-chip px-3 py-1.5 text-xs ${
                        active
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "border border-[var(--border-strong)] bg-[var(--paper)] text-[var(--muted)]"
                      }`}
                    >
                      {st.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 rounded-full border border-[var(--border-strong)] bg-[var(--paper)] p-0.5">
                  {GH_RANGES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setGhRangeFilter(r.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        ghRangeFilter === r.id
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <select
                  value={ghTypeFilter}
                  onChange={(e) => setGhTypeFilter(e.target.value as "all" | "pr" | "issue")}
                  className="rounded-full border border-[var(--border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none"
                >
                  <option value="all">All types</option>
                  <option value="pr">Pull requests</option>
                  <option value="issue">Issues</option>
                </select>

                <select
                  value={ghRepoFilter}
                  onChange={(e) => setGhRepoFilter(e.target.value)}
                  className="rounded-full border border-[var(--border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none"
                >
                  <option value="all">All repos</option>
                  {ghRepos.map((repo) => (
                    <option key={repo} value={repo}>
                      {repo.split("/")[1] || repo}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="bd-card overflow-hidden">
            {visibleGhItems.length > 0 ? (
              <div className="divide-y divide-[var(--border)]">
                {visibleGhItems.map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 transition hover:bg-[var(--brand-soft)]/35"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[var(--faint)]">
                          {item.repo.split("/")[1]}#{item.number}
                        </span>
                        <span className="truncate text-sm font-semibold text-[var(--ink)]">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {item.type === "pr" ? "Pull request" : "Issue"} · @{item.author} ·{" "}
                        {formatRelativeDate(item.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={item.state}
                        tone={
                          item.state === "merged"
                            ? "ink"
                            : item.state === "open"
                              ? "emerald"
                              : item.state === "draft"
                                ? "amber"
                                : "neutral"
                        }
                        dot
                      />
                      <ExternalLink className="h-3.5 w-3.5 text-[var(--faint)]" />
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<GitHubIcon className="h-5 w-5" />}
                title={
                  ghLoading
                    ? "Loading sample GitHub feed..."
                    : "No matches for these filters"
                }
                description="Try expanding the time range or switching back to All states."
              />
            )}

            {hiddenOlderOpenCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--panel)]/60 px-6 py-2.5 text-xs text-[var(--muted)]">
                <span>
                  {hiddenOlderOpenCount} older open{" "}
                  {hiddenOlderOpenCount === 1 ? "item" : "items"} outside {ghRangeFilter}
                </span>
                <button
                  type="button"
                  onClick={() => setGhRangeFilter("all")}
                  className="font-bold text-[var(--ink)] hover:underline"
                >
                  Show all time
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {filtersOpen && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--panel)] p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedStatuses([])}
                  className={`bd-chip px-3.5 py-1.5 text-xs ${
                    selectedStatuses.length === 0
                      ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                      : "border border-[var(--border-strong)] bg-[var(--paper)] text-[var(--muted)]"
                  }`}
                >
                  All
                </button>
                {STATUSES.map((s) => {
                  const on = selectedStatuses.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleStatusFilter(s.id)}
                      className={`bd-chip px-3.5 py-1.5 text-xs ${
                        on
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "border border-[var(--border-strong)] bg-[var(--paper)] text-[var(--muted)]"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value as "All" | Department)}
                  className="rounded-full border border-[var(--border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none"
                >
                  <option value="All">All departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                {sprints.length > 0 && (
                  <select
                    value={sprintFilter}
                    onChange={(e) => setSprintFilter(e.target.value)}
                    className="rounded-full border border-[var(--border-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] outline-none"
                  >
                    <option value="All">All projects</option>
                    {sprints.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Linear-style low-noise task list */}
          <div className="bd-card overflow-hidden">
            {visibleTasks.length > 0 ? (
              <div className="divide-y divide-[var(--border)]">
                {visibleTasks.map((task) => {
                  const blocker = task.blockedByTaskId
                    ? taskById.get(task.blockedByTaskId)
                    : undefined;
                  const isBlocked = Boolean(blocker && blocker.status !== "done");
                  const pm = PRIORITY_META[task.priority];

                  return (
                    <div
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className="flex cursor-pointer flex-col gap-2.5 px-5 py-3.5 transition hover:bg-[var(--brand-soft)]/35 sm:flex-row sm:items-center sm:gap-4"
                    >
                      {/* 1. Status glyph + 2. Focal title & quiet metadata */}
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handlePatch(task.id, { status: NEXT_STATUS[task.status] });
                          }}
                          title="Cycle status"
                          aria-label={`Cycle status for ${task.title}`}
                          className="mt-0.5 shrink-0 rounded-full p-0.5 transition hover:bg-[var(--brand-soft)]"
                        >
                          <StatusGlyph status={task.status} />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`text-sm font-semibold ${
                                task.status === "done"
                                  ? "text-[var(--muted)] line-through"
                                  : "text-[var(--ink)]"
                              }`}
                            >
                              {task.title}
                            </p>
                            {isBlocked && (
                              <span
                                title={`Blocked by: ${blocker?.title}`}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--danger)]/10 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--danger)]"
                              >
                                <AlertCircle className="h-2.5 w-2.5" />
                                Blocked
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                            <span>Dept: {task.department}</span>
                            {task.sprint ? <span> · Project: {task.sprint}</span> : null}
                            <span> · {task.assigneeName}</span>
                            {task.dueDate ? <span> · Due {formatShortDate(task.dueDate)}</span> : null}
                          </p>
                        </div>
                      </div>

                      {/* 3. Uniform quiet right-aligned signals */}
                      <div
                        className="flex shrink-0 items-center gap-3 pl-7 sm:pl-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          {isValidFigmaUrl(task.figmaUrl) && (
                            <a
                              href={task.figmaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open Figma"
                              aria-label="Open Figma link"
                              className="rounded-lg p-1.5 text-[var(--faint)] transition hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]"
                            >
                              <FigmaIcon className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {task.githubUrl && (
                            <a
                              href={task.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open GitHub"
                              aria-label="Open GitHub link"
                              className="rounded-lg p-1.5 text-[var(--faint)] transition hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]"
                            >
                              <GitHubIcon className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>

                        <span
                          className={`inline-flex w-16 items-center gap-1.5 text-[11px] font-semibold ${pm.textClass}`}
                        >
                          {pm.dotClass && (
                            <span className={`h-1.5 w-1.5 rounded-full ${pm.dotClass}`} />
                          )}
                          {pm.label}
                        </span>

                        <select
                          value={task.status}
                          onChange={(e) =>
                            void handlePatch(task.id, { status: e.target.value as TaskStatus })
                          }
                          aria-label="Task status"
                          className="rounded-full border border-[var(--border-strong)] bg-[var(--panel)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] outline-none"
                        >
                          {STATUSES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<CheckSquare className="h-5 w-5" />}
                title="No matching tasks"
                description="Create a demo task or clear your active filters — edits persist in your browser."
                action={
                  <button
                    onClick={() => setTaskModal(true)}
                    className="bd-btn px-4 py-2 text-xs"
                  >
                    Add task
                  </button>
                }
              />
            )}
          </div>
        </>
      )}

      {/* Task Detail Drawer (progressive disclosure for full details & edits) */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[var(--ink)]/35 backdrop-blur-[2px]"
            onClick={() => setSelectedTaskId(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-[var(--panel)] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--faint)]">
                  Dept: {selectedTask.department}
                  {selectedTask.sprint ? ` · Project: ${selectedTask.sprint}` : ""}
                </p>
                <h2 className="mt-1 text-base font-extrabold text-[var(--ink)]">
                  {selectedTask.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                className="rounded-full p-1.5 text-[var(--muted)] hover:bg-[var(--brand-soft)]"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {selectedTaskBlocker && (
                <div
                  className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
                    selectedTaskBlocker.status !== "done"
                      ? "bg-[var(--danger)]/10 text-[var(--danger)]"
                      : "bg-[var(--ok)]/10 text-[var(--ok)]"
                  }`}
                >
                  {selectedTaskBlocker.status !== "done" ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {selectedTaskBlocker.status !== "done" ? "Blocked by: " : "Cleared blocker: "}
                    {selectedTaskBlocker.title}
                  </span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[11px] font-bold text-[var(--muted)]">
                  Notes
                </label>
                <textarea
                  rows={3}
                  value={selectedTask.description}
                  onChange={(e) =>
                    void handlePatch(selectedTask.id, { description: e.target.value })
                  }
                  placeholder="Add context or acceptance criteria..."
                  className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-xs leading-relaxed outline-none focus:border-[var(--ink)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                    Status
                  </label>
                  <select
                    value={selectedTask.status}
                    onChange={(e) =>
                      void handlePatch(selectedTask.id, { status: e.target.value as TaskStatus })
                    }
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    {STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                    Priority
                  </label>
                  <select
                    value={selectedTask.priority}
                    onChange={(e) =>
                      void handlePatch(selectedTask.id, {
                        priority: e.target.value as TaskPriority,
                      })
                    }
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                    Department
                  </label>
                  <select
                    value={selectedTask.department}
                    onChange={(e) =>
                      void handlePatch(selectedTask.id, {
                        department: e.target.value as Department,
                      })
                    }
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                    Project
                  </label>
                  <input
                    value={selectedTask.sprint}
                    onChange={(e) =>
                      void handlePatch(selectedTask.id, { sprint: e.target.value })
                    }
                    placeholder="Project name"
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                    Assignee
                  </label>
                  <select
                    value={selectedTask.assigneeName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      const found = members.find((m) => m.fullName === nextName);
                      void handlePatch(selectedTask.id, {
                        assigneeName: nextName,
                        assigneeEmail: found?.email || "",
                      });
                    }}
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="Unassigned">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.fullName}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                    Due date
                  </label>
                  <input
                    type="date"
                    value={selectedTask.dueDate}
                    onChange={(e) =>
                      void handlePatch(selectedTask.id, { dueDate: e.target.value })
                    }
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--muted)]">
                  Blocked by
                </label>
                <select
                  value={selectedTask.blockedByTaskId || ""}
                  onChange={(e) =>
                    void handlePatch(selectedTask.id, {
                      blockedByTaskId: e.target.value || null,
                    })
                  }
                  className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs outline-none"
                >
                  <option value="">No blocker</option>
                  {tasks
                    .filter((t) => t.id !== selectedTask.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-2.5">
                <label className="block text-[11px] font-bold text-[var(--muted)]">
                  Links
                </label>
                <input
                  type="url"
                  value={selectedTask.figmaUrl || ""}
                  onChange={(e) =>
                    void handlePatch(selectedTask.id, {
                      figmaUrl: e.target.value.trim() || undefined,
                    })
                  }
                  placeholder="Figma URL"
                  className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs outline-none"
                />
                <input
                  type="url"
                  value={selectedTask.githubUrl || ""}
                  onChange={(e) =>
                    void handlePatch(selectedTask.id, {
                      githubUrl: e.target.value.trim() || undefined,
                    })
                  }
                  placeholder="GitHub PR / Issue URL"
                  className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs outline-none"
                />
              </div>

              {selectedTask.figmaUrl && isValidFigmaUrl(selectedTask.figmaUrl) && (
                <FigmaEmbed url={selectedTask.figmaUrl} title={selectedTask.title} />
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border)] px-6 py-4">
              <button
                type="button"
                onClick={() => void handleDelete(selectedTask.id)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--danger)] transition hover:bg-[var(--danger)]/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete task
              </button>
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                className="bd-btn px-5 py-2 text-xs"
              >
                Done
              </button>
            </div>
          </aside>
        </div>
      )}

      <Modal
        open={ghModal}
        onClose={() => setGhModal(false)}
        title="New Demo Issue"
        description="Adds a sample issue to the local simulated repository feed."
      >
        <form onSubmit={handleCreateIssue} className="space-y-4">
          <select
            value={ghForm.repo}
            onChange={(e) => setGhForm({ ...ghForm, repo: e.target.value })}
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
          >
            {ghRepos.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            required
            value={ghForm.title}
            onChange={(e) => setGhForm({ ...ghForm, title: e.target.value })}
            placeholder="Issue title"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <textarea
            rows={4}
            value={ghForm.body}
            onChange={(e) => setGhForm({ ...ghForm, body: e.target.value })}
            placeholder="Describe the task, bug, or acceptance criteria..."
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGhModal(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="bd-btn px-5 py-2 text-xs">
              Create Issue
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="New Task">
        <form onSubmit={handleCreateTask} className="space-y-4">
          <input
            required
            value={taskForm.title}
            onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
            placeholder="Task title"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <textarea
            rows={2}
            value={taskForm.description}
            onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
            placeholder="Optional notes"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={taskForm.department}
              onChange={(e) =>
                setTaskForm({ ...taskForm, department: e.target.value as Department })
              }
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              value={taskForm.sprint}
              onChange={(e) => setTaskForm({ ...taskForm, sprint: e.target.value })}
              placeholder="Project (e.g. v2.4 Launch)"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={taskForm.assigneeName}
              onChange={(e) => setTaskForm({ ...taskForm, assigneeName: e.target.value })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.id} value={m.fullName}>
                  {m.fullName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={taskForm.dueDate}
              onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={taskForm.priority}
              onChange={(e) =>
                setTaskForm({ ...taskForm, priority: e.target.value as TaskPriority })
              }
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
              <option value="urgent">Urgent priority</option>
            </select>
            <select
              value={taskForm.blockedByTaskId}
              onChange={(e) => setTaskForm({ ...taskForm, blockedByTaskId: e.target.value })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="">No blocker</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  Blocked by: {t.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="url"
              value={taskForm.figmaUrl}
              onChange={(e) => setTaskForm({ ...taskForm, figmaUrl: e.target.value })}
              placeholder="Optional Figma link"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3.5 py-2 text-xs outline-none"
            />
            <input
              type="url"
              value={taskForm.githubUrl}
              onChange={(e) => setTaskForm({ ...taskForm, githubUrl: e.target.value })}
              placeholder="Optional GitHub PR / Issue URL"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3.5 py-2 text-xs outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTaskModal(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="bd-btn px-5 py-2 text-xs">
              Create
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={inviteModal}
        onClose={() => setInviteModal(false)}
        title="Invite Teammate"
        description="Demo mode: new teammates are saved locally in your browser session."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <input
            required
            value={inviteForm.fullName}
            onChange={(e) => setInviteForm({ ...inviteForm, fullName: e.target.value })}
            placeholder="Full name"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <input
            required
            type="email"
            value={inviteForm.email}
            onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
            placeholder="Email address"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={inviteForm.department}
              onChange={(e) =>
                setInviteForm({ ...inviteForm, department: e.target.value as Department })
              }
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={inviteForm.role}
              onChange={(e) =>
                setInviteForm({ ...inviteForm, role: e.target.value as UserRole })
              }
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              <option value="member">Team Member</option>
              <option value="ops_lead">Operations Lead</option>
              <option value="admin">Admin</option>
              <option value="founder">Founder</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteModal(false)}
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
    </div>
  );
}
