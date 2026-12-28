"use client";

import {
  createDemoSeed,
  deriveCampaignSegments,
  deriveFinanceData,
  deriveOverviewData,
  deriveTeamWithCounts,
  type DemoState,
  type GitHubFeedItem,
} from "./demo-seed";
import type {
  BudgetItem,
  CampaignSegment,
  ClientRecord,
  ClientSegment,
  Department,
  DocFolder,
  EmailCampaign,
  ExpenseItem,
  SupportTicket,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TeamDocument,
  TeamMember,
  TicketMessage,
  TicketStatus,
  UserRole,
  WorkspaceConfig,
  WorkReport,
} from "./types";
import { createId } from "./utils";

const STORAGE_KEY = "asha_workspace_demo_v1";
export const DEMO_RESET_EVENT = "asha-demo-reset";
export const DEMO_UPDATED_EVENT = "asha-demo-updated";

const DEFAULT_WORKSPACE: WorkspaceConfig = {
  name: "Asha",
  tagline: "Product Operations",
  currency: "NGN",
};

function isValidState(raw: unknown): raw is DemoState {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Partial<DemoState>;
  return (
    Array.isArray(candidate.teamMembers) &&
    Array.isArray(candidate.tasks) &&
    Array.isArray(candidate.githubItems) &&
    Array.isArray(candidate.reports) &&
    Array.isArray(candidate.documents) &&
    Array.isArray(candidate.clients) &&
    Array.isArray(candidate.transactions) &&
    Array.isArray(candidate.expenses) &&
    Array.isArray(candidate.budgets) &&
    Array.isArray(candidate.tickets) &&
    Array.isArray(candidate.campaigns) &&
    Array.isArray(candidate.appPages) &&
    Boolean(candidate.mediaStorage)
  );
}

export function loadDemoState(): DemoState {
  if (typeof window === "undefined") {
    return createDemoSeed();
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as unknown;
      if (isValidState(parsed)) {
        if (!parsed.workspace?.name) {
          return { ...parsed, workspace: { ...DEFAULT_WORKSPACE } };
        }
        return parsed;
      }
    }
  } catch {
    // ignore corrupted localStorage
  }
  const fresh = createDemoSeed();
  saveDemoState(fresh);
  return fresh;
}

export function saveDemoState(state: DemoState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(DEMO_UPDATED_EVENT));
  } catch {
    // ignore quota errors
  }
}

export function resetDemoState(): DemoState {
  const fresh = createDemoSeed();
  saveDemoState(fresh);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_RESET_EVENT));
  }
  return fresh;
}

export function updateWorkspaceConfig(patch: Partial<WorkspaceConfig>): WorkspaceConfig {
  const state = loadDemoState();
  const next: WorkspaceConfig = {
    name: patch.name !== undefined ? patch.name.trim() || "Workspace" : state.workspace.name,
    tagline: patch.tagline !== undefined ? patch.tagline.trim() : state.workspace.tagline,
    currency: patch.currency ?? state.workspace.currency,
  };
  saveDemoState({ ...state, workspace: next });
  return next;
}

export function deleteReport(id: string): void {
  const state = loadDemoState();
  saveDemoState({ ...state, reports: state.reports.filter((r) => r.id !== id) });
}

export function updateDocument(
  id: string,
  patch: Partial<
    Pick<TeamDocument, "title" | "folder" | "summary" | "content" | "figmaUrl" | "sharedWith">
  >
): TeamDocument | null {
  const state = loadDemoState();
  let updated: TeamDocument | null = null;
  const documents = state.documents.map((d) => {
    if (d.id !== id) return d;
    updated = {
      ...d,
      title: patch.title !== undefined ? patch.title.trim() || d.title : d.title,
      folder: patch.folder ?? d.folder,
      summary: patch.summary !== undefined ? patch.summary.trim() : d.summary,
      content: patch.content !== undefined ? patch.content : d.content,
      figmaUrl:
        patch.figmaUrl !== undefined ? patch.figmaUrl.trim() || undefined : d.figmaUrl,
      sharedWith: patch.sharedWith ?? d.sharedWith,
      updatedAt: new Date().toISOString(),
    };
    return updated;
  });
  saveDemoState({ ...state, documents });
  return updated;
}

export function updateCampaign(
  id: string,
  patch: Partial<
    Pick<EmailCampaign, "name" | "subject" | "segment" | "status" | "bodyText" | "audienceCount">
  >
): EmailCampaign | null {
  const state = loadDemoState();
  const now = new Date().toISOString();
  let updated: EmailCampaign | null = null;
  const campaigns = state.campaigns.map((c) => {
    if (c.id !== id) return c;
    const status = patch.status ?? c.status;
    updated = {
      ...c,
      name: patch.name !== undefined ? patch.name.trim() || c.name : c.name,
      subject: patch.subject !== undefined ? patch.subject.trim() || c.subject : c.subject,
      segment: patch.segment ?? c.segment,
      bodyText: patch.bodyText !== undefined ? patch.bodyText : c.bodyText,
      audienceCount:
        typeof patch.audienceCount === "number" ? patch.audienceCount : c.audienceCount,
      status,
      scheduledFor: status === "scheduled" ? c.scheduledFor || now : c.scheduledFor,
      sentAt: status === "sent" ? c.sentAt || now : c.sentAt,
    };
    return updated;
  });
  saveDemoState({ ...state, campaigns });
  return updated;
}

export function deleteCampaign(id: string): void {
  const state = loadDemoState();
  saveDemoState({ ...state, campaigns: state.campaigns.filter((c) => c.id !== id) });
}

export const getOverviewData = deriveOverviewData;
export const getFinanceData = deriveFinanceData;
export const getCampaignSegments = deriveCampaignSegments;
export const getTeamWithCounts = deriveTeamWithCounts;

// ---- Mutators ----

export function addTask(input: {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeName?: string;
  assigneeEmail?: string;
  dueDate?: string;
  moduleTag?: string;
  sprint?: string;
  department?: Department;
  progress?: number;
  blockedByTaskId?: string | null;
  figmaUrl?: string;
  githubUrl?: string;
}): TaskItem {
  const state = loadDemoState();
  const status = input.status ?? "todo";
  const task: TaskItem = {
    id: createId("task"),
    title: input.title.trim(),
    description: (input.description || "").trim(),
    status,
    priority: input.priority ?? "medium",
    assigneeName: (input.assigneeName || "").trim() || "Unassigned",
    assigneeEmail: (input.assigneeEmail || "").trim(),
    dueDate: input.dueDate || "",
    moduleTag: input.moduleTag || "General",
    sprint: (input.sprint || "").trim(),
    department: input.department ?? "Product",
    progress: status === "done" ? 100 : Math.min(100, Math.max(0, input.progress ?? 0)),
    blockedByTaskId: input.blockedByTaskId || null,
    figmaUrl: input.figmaUrl?.trim() || undefined,
    githubUrl: input.githubUrl?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  saveDemoState({ ...state, tasks: [task, ...state.tasks] });
  return task;
}

export function patchTask(id: string, patch: Partial<TaskItem>): void {
  const state = loadDemoState();
  const tasks = state.tasks.map((t) => {
    if (t.id !== id) return t;
    const nextStatus = patch.status ?? t.status;
    const nextProgress =
      nextStatus === "done"
        ? 100
        : typeof patch.progress === "number"
          ? Math.min(100, Math.max(0, Math.round(patch.progress)))
          : t.progress;
    return { ...t, ...patch, status: nextStatus, progress: nextProgress };
  });
  saveDemoState({ ...state, tasks });
}

export function deleteTask(id: string): void {
  const state = loadDemoState();
  const tasks = state.tasks
    .filter((t) => t.id !== id)
    .map((t) => (t.blockedByTaskId === id ? { ...t, blockedByTaskId: null } : t));
  saveDemoState({ ...state, tasks });
}

export function addGithubIssue(input: {
  repo: string;
  title: string;
  author?: string;
}): GitHubFeedItem {
  const state = loadDemoState();
  const repoItems = state.githubItems.filter((i) => i.repo === input.repo);
  const nextNumber = repoItems.reduce((max, i) => Math.max(max, i.number), 100) + 1;
  const now = new Date().toISOString();
  const item: GitHubFeedItem = {
    id: createId("gh_issue"),
    repo: input.repo,
    number: nextNumber,
    title: input.title.trim(),
    type: "issue",
    state: "open",
    author: input.author || "adaeze-o",
    url: `https://github.com/${input.repo}/issues/${nextNumber}`,
    createdAt: now,
    updatedAt: now,
  };
  saveDemoState({ ...state, githubItems: [item, ...state.githubItems] });
  return item;
}

export function addReport(input: {
  title: string;
  authorName: string;
  authorRole: string;
  periodLabel: string;
  keyPoints: string;
  contentMarkdown: string;
  aiDrafted?: boolean;
}): WorkReport {
  const state = loadDemoState();
  const report: WorkReport = {
    id: createId("rep"),
    title: input.title.trim(),
    authorName: input.authorName || "Adaeze Okafor",
    authorRole: input.authorRole || "founder",
    periodLabel: input.periodLabel || "This Week",
    keyPoints: input.keyPoints || "",
    contentMarkdown: input.contentMarkdown,
    aiDrafted: Boolean(input.aiDrafted),
    createdAt: new Date().toISOString(),
  };
  saveDemoState({ ...state, reports: [report, ...state.reports] });
  return report;
}

export function addDocument(input: {
  title: string;
  folder: DocFolder;
  authorName: string;
  summary: string;
  content: string;
  figmaUrl?: string;
  sharedWith?: string[];
}): TeamDocument {
  const state = loadDemoState();
  const doc: TeamDocument = {
    id: createId("doc"),
    title: input.title.trim(),
    folder: input.folder,
    docType: "doc",
    authorName: input.authorName || "Adaeze Okafor",
    summary: input.summary.trim() || input.content.trim().slice(0, 120),
    content: input.content.trim(),
    figmaUrl: input.figmaUrl?.trim() || undefined,
    sharedWith: input.sharedWith || [],
    updatedAt: new Date().toISOString(),
  };
  saveDemoState({ ...state, documents: [doc, ...state.documents] });
  return doc;
}

export function deleteDocument(id: string): void {
  const state = loadDemoState();
  saveDemoState({ ...state, documents: state.documents.filter((d) => d.id !== id) });
}

export function addExpense(input: {
  title: string;
  vendor: string;
  category: string;
  amount: number;
  currency?: string;
  spentAt: string;
  status?: ExpenseItem["status"];
}): ExpenseItem {
  const state = loadDemoState();
  const exp: ExpenseItem = {
    id: createId("exp"),
    title: input.title.trim(),
    vendor: input.vendor.trim(),
    category: input.category,
    amount: Math.max(0, Number(input.amount) || 0),
    currency: input.currency === "USD" ? "USD" : "NGN",
    spentAt: input.spentAt || new Date().toISOString().slice(0, 10),
    status: input.status || "paid",
  };
  saveDemoState({ ...state, expenses: [exp, ...state.expenses] });
  return exp;
}

export function deleteExpense(id: string): void {
  const state = loadDemoState();
  saveDemoState({ ...state, expenses: state.expenses.filter((e) => e.id !== id) });
}

export function upsertBudget(input: {
  category: string;
  allocated: number;
  period: string;
  owner?: string;
  currency?: string;
}): BudgetItem {
  const state = loadDemoState();
  const idx = state.budgets.findIndex((b) => b.category === input.category);
  const item: BudgetItem = {
    id: idx >= 0 ? state.budgets[idx].id : createId("bud"),
    category: input.category,
    period: input.period || new Date().toISOString().slice(0, 7),
    allocated: Math.max(1, Number(input.allocated) || 1),
    currency: input.currency === "USD" ? "USD" : "NGN",
    owner: input.owner?.trim() || (idx >= 0 ? state.budgets[idx].owner : ""),
  };
  const budgets =
    idx >= 0
      ? state.budgets.map((b, i) => (i === idx ? item : b))
      : [...state.budgets, item];
  saveDemoState({ ...state, budgets });
  return item;
}

export function upsertClient(input: Partial<ClientRecord> & { email: string }): void {
  const state = loadDemoState();
  const email = input.email.trim().toLowerCase();
  const idx = state.clients.findIndex((c) => c.email.toLowerCase() === email);
  if (idx >= 0) {
    const existing = state.clients[idx];
    const updated: ClientRecord = {
      ...existing,
      fullName: input.fullName ?? existing.fullName,
      phone: input.phone ?? existing.phone,
      company: input.company ?? existing.company,
      segment: (input.segment ?? existing.segment) as ClientSegment,
      notes: input.notes ?? existing.notes,
    };
    const clients = state.clients.map((c, i) => (i === idx ? updated : c));
    saveDemoState({ ...state, clients });
  } else {
    const record: ClientRecord = {
      id: createId("cli"),
      fullName: input.fullName || email.split("@")[0],
      email,
      phone: input.phone || "",
      company: input.company || "",
      segment: (input.segment || "lead") as ClientSegment,
      projectsCount: input.projectsCount ?? 0,
      lifetimeSpend: input.lifetimeSpend ?? 0,
      source: "crm",
      lastActiveAt: new Date().toISOString(),
      notes: input.notes || "",
    };
    saveDemoState({ ...state, clients: [record, ...state.clients] });
  }
}

export function addTicket(input: {
  customerName: string;
  customerEmail: string;
  subject: string;
  priority?: TaskPriority;
  channel?: SupportTicket["channel"];
  message: string;
}): SupportTicket {
  const state = loadDemoState();
  const now = new Date().toISOString();
  const code = `ASHA-${101 + state.tickets.length}`;
  const msg: TicketMessage = {
    id: createId("msg"),
    sender: "customer",
    authorName: input.customerName.trim(),
    body: input.message.trim(),
    createdAt: now,
  };
  const ticket: SupportTicket = {
    id: createId("tkt"),
    ticketCode: code,
    customerName: input.customerName.trim(),
    customerEmail: input.customerEmail.trim(),
    subject: input.subject.trim(),
    channel: input.channel ?? "in_app",
    status: "open",
    priority: input.priority ?? "medium",
    assigneeName: "Unassigned",
    messages: [msg],
    createdAt: now,
    updatedAt: now,
  };
  saveDemoState({ ...state, tickets: [ticket, ...state.tickets] });
  return ticket;
}

export function patchTicket(
  id: string,
  patch: {
    status?: TicketStatus;
    priority?: TaskPriority;
    assigneeName?: string;
    replyBody?: string;
    replyAuthor?: string;
  }
): void {
  const state = loadDemoState();
  const now = new Date().toISOString();
  const tickets = state.tickets.map((t) => {
    if (t.id !== id) return t;
    const messages = patch.replyBody?.trim()
      ? [
          ...t.messages,
          {
            id: createId("msg"),
            sender: "team" as const,
            authorName: patch.replyAuthor?.trim() || "Adaeze Okafor",
            body: patch.replyBody.trim(),
            createdAt: now,
          },
        ]
      : t.messages;
    return {
      ...t,
      status: patch.status ?? t.status,
      priority: patch.priority ?? t.priority,
      assigneeName: patch.assigneeName ?? t.assigneeName,
      messages,
      updatedAt: now,
    };
  });
  saveDemoState({ ...state, tickets });
}

export function addCampaign(input: {
  name: string;
  subject: string;
  segment: CampaignSegment;
  status: EmailCampaign["status"];
  bodyText: string;
  audienceCount: number;
}): EmailCampaign {
  const state = loadDemoState();
  const now = new Date().toISOString();
  const cmp: EmailCampaign = {
    id: createId("cmp"),
    name: input.name.trim(),
    subject: input.subject.trim(),
    segment: input.segment,
    audienceCount: input.audienceCount,
    status: input.status,
    bodyText: input.bodyText.trim(),
    sentAt: input.status === "sent" ? now : undefined,
    createdAt: now,
  };
  saveDemoState({ ...state, campaigns: [cmp, ...state.campaigns] });
  return cmp;
}

export function inviteMember(input: {
  fullName: string;
  email: string;
  title?: string;
  department: Department;
  secondaryDepartments?: Department[];
  role: UserRole;
}): TeamMember {
  const state = loadDemoState();
  const secondary = (input.secondaryDepartments || []).filter((d) => d !== input.department);
  const member: TeamMember = {
    id: createId("mem"),
    fullName: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    title: (input.title || "Team Member").trim(),
    department: input.department,
    secondaryDepartments: secondary,
    role: input.role,
    status: "invited",
    hasPassword: false,
    createdAt: new Date().toISOString(),
  };
  saveDemoState({ ...state, teamMembers: [...state.teamMembers, member] });
  return member;
}

export function patchMember(
  id: string,
  patch: {
    fullName?: string;
    email?: string;
    title?: string;
    department?: Department;
    secondaryDepartments?: Department[];
    role?: UserRole;
    status?: TeamMember["status"];
  }
): void {
  const state = loadDemoState();
  const teamMembers = state.teamMembers.map((m) => {
    if (m.id !== id) return m;
    const department = patch.department ?? m.department;
    const rawSecondary = patch.secondaryDepartments ?? m.secondaryDepartments;
    const secondaryDepartments = Array.from(new Set(rawSecondary.filter((d) => d !== department)));
    return {
      ...m,
      fullName: patch.fullName?.trim() || m.fullName,
      email: patch.email?.trim().toLowerCase() || m.email,
      title: patch.title?.trim() || m.title,
      department,
      secondaryDepartments,
      role: patch.role ?? m.role,
      status: patch.status ?? m.status,
    };
  });
  saveDemoState({ ...state, teamMembers });
}
