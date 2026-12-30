import {
  AGILE_DEPARTMENTS,
  type AppPageMetric,
  BudgetItem,
  ClientRecord,
  type CustomKpiMetric,
  Department,
  EmailCampaign,
  ExpenseItem,
  IngestLogEntry,
  type KpiSnapshot,
  OrgConnector,
  OverviewResponse,
  PaystackTransaction,
  SupportTicket,
  TaskItem,
  TeamDocument,
  TeamMember,
  TechStackPreset,
  UserRole,
  WorkspaceConfig,
  WorkspaceCurrency,
  WorkReport,
} from "./types";
import { formatBytes } from "./utils";

export interface GitHubFeedItem {
  id: string;
  repo: string;
  number: number;
  title: string;
  type: "pr" | "issue";
  state: "open" | "draft" | "merged" | "closed";
  author: string;
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrgWorkspaceData {
  workspace: WorkspaceConfig;
  connectors: OrgConnector[];
  ingestLog: IngestLogEntry[];
  teamMembers: TeamMember[];
  tasks: TaskItem[];
  githubItems: GitHubFeedItem[];
  reports: WorkReport[];
  documents: TeamDocument[];
  clients: ClientRecord[];
  transactions: PaystackTransaction[];
  expenses: ExpenseItem[];
  budgets: BudgetItem[];
  tickets: SupportTicket[];
  campaigns: EmailCampaign[];
  appPages: AppPageMetric[];
  kpiSnapshot?: KpiSnapshot;
  customMetrics?: CustomKpiMetric[];
  mediaStorage: {
    totalFiles: number;
    usedBytes: number;
    quotaBytes: number;
    breakdown: { type: string; count: number; bytes: number }[];
  };
}

export type DemoState = OrgWorkspaceData;

export interface MultiOrgStore {
  activeOrgId: string;
  orgs: OrgWorkspaceData[];
}

export function createConnectorCatalog(connectedIds: string[] = [], nowIso?: string): OrgConnector[] {
  const catalog: Array<Omit<OrgConnector, "status" | "config" | "lastSyncedAt">> = [
    {
      id: "github",
      name: "GitHub",
      category: "Engineering",
      description: "Sync pull requests, open issues, and create issues from Tasks.",
      authType: "oauth",
    },
    {
      id: "linear",
      name: "Linear",
      category: "Engineering",
      description: "Pull sprint issues, priorities, and cycle progress into Tasks.",
      authType: "api_key",
    },
    {
      id: "stripe",
      name: "Stripe",
      category: "Payments",
      description: "Stream global subscriptions, invoices, and MRR into Finance.",
      authType: "api_key",
    },
    {
      id: "paystack",
      name: "Paystack",
      category: "Payments",
      description: "Receive NGN/GHS/KES plan payments and transfers in real time.",
      authType: "api_key",
    },
    {
      id: "figma",
      name: "Figma",
      category: "Design",
      description: "Embed live design frames inside Tasks and Docs specs.",
      authType: "embed",
    },
    {
      id: "resend",
      name: "Resend",
      category: "Email",
      description: "Send segmented campaigns and lifecycle emails from Email Studio.",
      authType: "api_key",
    },
  ];

  return catalog.map((item): OrgConnector => {
    const isConnected = connectedIds.includes(item.id);
    const config: Record<string, string> = isConnected
      ? item.id === "github"
        ? { repos: "asha-studio/studio-app, asha-studio/workspace-demo" }
        : item.id === "paystack"
          ? { mode: "demo-live", currency: "NGN" }
          : item.id === "figma"
            ? { team: "Asha Design" }
            : item.id === "resend"
              ? { fromEmail: "updates@asha-demo.studio" }
              : {}
      : {};
    return {
      ...item,
      status: isConnected ? "connected" : "not_connected",
      config,
      lastSyncedAt: isConnected ? nowIso : undefined,
    };
  });
}

export function slugifyOrgName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "workspace"
  );
}

export function generateDemoKey(prefix: string): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let body = "";
  for (let i = 0; i < 20; i++) {
    body += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${body}`;
}

export function mergeCustomMetrics(
  existing: CustomKpiMetric[] | undefined,
  incoming: Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }>,
  defaultSource: NonNullable<CustomKpiMetric["source"]> = "ingest"
): CustomKpiMetric[] {
  const result: CustomKpiMetric[] = Array.isArray(existing) ? [...existing] : [];
  const nowIso = new Date().toISOString();

  for (const item of incoming) {
    const label = typeof item.label === "string" ? item.label.trim() : "";
    const rawValue =
      typeof item.value === "number"
        ? Number.isFinite(item.value)
          ? item.value.toLocaleString()
          : ""
        : typeof item.value === "string"
          ? item.value.trim()
          : "";
    if (!label || !rawValue) continue;

    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : `kpi_${slugifyOrgName(label)}`;

    const pct =
      typeof item.pct === "number" && Number.isFinite(item.pct)
        ? Math.max(0, Math.min(100, Math.round(item.pct)))
        : undefined;

    const nextMetric: CustomKpiMetric = {
      id,
      label,
      value: rawValue,
      ...(typeof item.sub === "string" && item.sub.trim() ? { sub: item.sub.trim() } : {}),
      ...(typeof item.detail === "string" && item.detail.trim()
        ? { detail: item.detail.trim() }
        : {}),
      ...(typeof item.href === "string" && item.href.trim() ? { href: item.href.trim() } : {}),
      ...(typeof pct === "number" ? { pct } : {}),
      source: item.source || defaultSource,
      updatedAt: nowIso,
    };

    const matchIdx = result.findIndex(
      (m) => m.id === id || m.label.toLowerCase() === label.toLowerCase()
    );
    if (matchIdx >= 0) {
      result[matchIdx] = nextMetric;
    } else {
      result.push(nextMetric);
    }
  }

  return result.slice(0, 12);
}

export interface FinancePayload {
  paystackConnected: boolean;
  paystackMessage?: string;
  currency: string;
  grossRevenue: number;
  transactionCount: number;
  transactions: PaystackTransaction[];
  totalExpenses: number;
  netMargin: number;
  totalAllocated: number;
  budgetUtilization: number;
  expenses: ExpenseItem[];
  budgets: BudgetItem[];
}

export const DEMO_GITHUB_REPOS: string[] = [
  "asha-studio/studio-app",
  "asha-studio/marketing-web",
  "asha-studio/core-api",
  "asha-studio/workspace-demo",
];

export const DEMO_FOUNDER_USER: {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: Department;
  secondaryDepartments: Department[];
} = {
  userId: "mem_adaeze",
  email: "adaeze@asha-demo.studio",
  fullName: "Adaeze Okafor",
  role: "founder",
  department: "Executive",
  secondaryDepartments: ["Product", "Design"],
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function isoAgo(nowMs: number, deltaMs: number): string {
  return new Date(nowMs - deltaMs).toISOString();
}

function dateOffset(nowMs: number, deltaDays: number): string {
  return new Date(nowMs + deltaDays * DAY).toISOString().slice(0, 10);
}

function currentPeriod(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 7);
}

export function createDemoSeed(nowMs = Date.now()): DemoState {
  const period = currentPeriod(nowMs);

  const teamMembers: TeamMember[] = [
    {
      id: "mem_adaeze",
      fullName: "Adaeze Okafor",
      email: "adaeze@asha-demo.studio",
      title: "Founder & CEO",
      department: "Executive",
      secondaryDepartments: ["Product", "Design"],
      role: "founder",
      status: "active",
      hasPassword: true,
      createdAt: isoAgo(nowMs, 180 * DAY),
    },
    {
      id: "mem_tunde",
      fullName: "Tunde Adeyemi",
      email: "tunde@asha-demo.studio",
      title: "Head of Operations",
      department: "Operations",
      secondaryDepartments: ["Finance"],
      role: "ops_lead",
      status: "active",
      hasPassword: true,
      createdAt: isoAgo(nowMs, 150 * DAY),
    },
    {
      id: "mem_zainab",
      fullName: "Zainab Bello",
      email: "zainab@asha-demo.studio",
      title: "Staff Frontend Engineer",
      department: "Engineering",
      secondaryDepartments: ["Product"],
      role: "admin",
      status: "active",
      hasPassword: true,
      createdAt: isoAgo(nowMs, 140 * DAY),
    },
    {
      id: "mem_kofi",
      fullName: "Kofi Mensah",
      email: "kofi@asha-demo.studio",
      title: "Senior Product Designer",
      department: "Design",
      secondaryDepartments: ["Marketing"],
      role: "member",
      status: "active",
      hasPassword: true,
      createdAt: isoAgo(nowMs, 120 * DAY),
    },
    {
      id: "mem_ngozi",
      fullName: "Ngozi Eze",
      email: "ngozi@asha-demo.studio",
      title: "Growth & Lifecycle Lead",
      department: "Marketing",
      secondaryDepartments: [],
      role: "member",
      status: "active",
      hasPassword: true,
      createdAt: isoAgo(nowMs, 95 * DAY),
    },
    {
      id: "mem_david",
      fullName: "David Osei",
      email: "david@asha-demo.studio",
      title: "Finance & Ops Analyst",
      department: "Finance",
      secondaryDepartments: ["Operations"],
      role: "member",
      status: "invited",
      hasPassword: false,
      createdAt: isoAgo(nowMs, 6 * DAY),
    },
  ];

  const tasks: TaskItem[] = [
    {
      id: "task_export_presets",
      title: "Finalize 4K export presets for Studio Canvas",
      description: "Lock bitrate and color profile defaults for social and client deck exports.",
      status: "in_progress",
      priority: "urgent",
      assigneeName: "Zainab Bello",
      assigneeEmail: "zainab@asha-demo.studio",
      dueDate: dateOffset(nowMs, 2),
      moduleTag: "Editor",
      sprint: "v2.4 Canvas Launch",
      department: "Engineering",
      progress: 75,
      blockedByTaskId: null,
      figmaUrl: "https://www.figma.com/design/demoCanvasPresets/studio-export-presets",
      githubUrl: "https://github.com/asha-studio/studio-app/pull/142",
      createdAt: isoAgo(nowMs, 6 * DAY),
    },
    {
      id: "task_launch_banner",
      title: "Ship v2.4 onboarding banner and empty-state copy",
      description: "Depends on the export presets PR settling final format labels.",
      status: "todo",
      priority: "high",
      assigneeName: "Kofi Mensah",
      assigneeEmail: "kofi@asha-demo.studio",
      dueDate: dateOffset(nowMs, 4),
      moduleTag: "Onboarding",
      sprint: "v2.4 Canvas Launch",
      department: "Design",
      progress: 25,
      blockedByTaskId: "task_export_presets",
      figmaUrl: "https://www.figma.com/design/demoOnboarding/canvas-launch-banner",
      createdAt: isoAgo(nowMs, 5 * DAY),
    },
    {
      id: "task_token_audit",
      title: "Complete monochrome glass contrast pass (dark mode)",
      description: "Verify muted label legibility across Tasks, Finance, and Team cards.",
      status: "done",
      priority: "medium",
      assigneeName: "Kofi Mensah",
      assigneeEmail: "kofi@asha-demo.studio",
      dueDate: dateOffset(nowMs, -1),
      moduleTag: "Design System",
      sprint: "Workspace Polish",
      department: "Design",
      progress: 100,
      blockedByTaskId: null,
      figmaUrl: "https://www.figma.com/design/demoGlassTokens/monochrome-contrast",
      createdAt: isoAgo(nowMs, 9 * DAY),
    },
    {
      id: "task_command_k",
      title: "Refine Cmd+K role filtering and keyboard focus",
      description: "Ensure Ops and Member previews only show permitted destinations.",
      status: "review",
      priority: "medium",
      assigneeName: "Zainab Bello",
      assigneeEmail: "zainab@asha-demo.studio",
      dueDate: dateOffset(nowMs, 1),
      moduleTag: "Navigation",
      sprint: "Workspace Polish",
      department: "Engineering",
      progress: 75,
      blockedByTaskId: "task_token_audit",
      githubUrl: "https://github.com/asha-studio/workspace-demo/pull/38",
      createdAt: isoAgo(nowMs, 4 * DAY),
    },
    {
      id: "task_creator_playbook",
      title: "Publish Studio Annual migration FAQ for VIP creators",
      description: "Outline billing proration, team seats, and asset retention clearly.",
      status: "in_progress",
      priority: "high",
      assigneeName: "Tunde Adeyemi",
      assigneeEmail: "tunde@asha-demo.studio",
      dueDate: dateOffset(nowMs, 3),
      moduleTag: "Support",
      sprint: "Q4 Growth Sprint",
      department: "Operations",
      progress: 50,
      blockedByTaskId: null,
      createdAt: isoAgo(nowMs, 5 * DAY),
    },
    {
      id: "task_lifecycle_seq",
      title: "Draft 3-part win-back sequence for inactive studios",
      description: "Highlight new Canvas templates and faster mobile review links.",
      status: "todo",
      priority: "medium",
      assigneeName: "Ngozi Eze",
      assigneeEmail: "ngozi@asha-demo.studio",
      dueDate: dateOffset(nowMs, 6),
      moduleTag: "Email",
      sprint: "Q4 Growth Sprint",
      department: "Marketing",
      progress: 25,
      blockedByTaskId: null,
      createdAt: isoAgo(nowMs, 3 * DAY),
    },
    {
      id: "task_q4_budget",
      title: "Reconcile CDN & GPU rendering invoices",
      description: "Tag vendor receipts against Infrastructure and Software & SaaS budgets.",
      status: "in_progress",
      priority: "medium",
      assigneeName: "David Osei",
      assigneeEmail: "david@asha-demo.studio",
      dueDate: dateOffset(nowMs, 5),
      moduleTag: "Finance",
      sprint: "Q4 Growth Sprint",
      department: "Finance",
      progress: 50,
      blockedByTaskId: null,
      createdAt: isoAgo(nowMs, 4 * DAY),
    },
    {
      id: "task_prd_collab",
      title: "Write PRD for real-time comment threads on exports",
      description: "Include scope cuts, timestamped pins, and guest reviewer rules.",
      status: "review",
      priority: "high",
      assigneeName: "Adaeze Okafor",
      assigneeEmail: "adaeze@asha-demo.studio",
      dueDate: dateOffset(nowMs, 2),
      moduleTag: "Product",
      sprint: "v2.4 Canvas Launch",
      department: "Product",
      progress: 75,
      blockedByTaskId: null,
      createdAt: isoAgo(nowMs, 7 * DAY),
    },
    {
      id: "task_pricing_copy",
      title: "Audit Studio Annual landing page messaging",
      description: "Keep hero copy concise and highlight annual savings without clutter.",
      status: "done",
      priority: "low",
      assigneeName: "Ngozi Eze",
      assigneeEmail: "ngozi@asha-demo.studio",
      dueDate: dateOffset(nowMs, -3),
      moduleTag: "Web",
      sprint: "Q4 Growth Sprint",
      department: "Marketing",
      progress: 100,
      blockedByTaskId: null,
      createdAt: isoAgo(nowMs, 11 * DAY),
    },
    {
      id: "task_sla_triage",
      title: "Tighten VIP support triage SLA checklist",
      description: "Target under 2-hour first reply for active Studio Annual accounts.",
      status: "done",
      priority: "medium",
      assigneeName: "Tunde Adeyemi",
      assigneeEmail: "tunde@asha-demo.studio",
      dueDate: dateOffset(nowMs, -2),
      moduleTag: "Support",
      sprint: "Workspace Polish",
      department: "Operations",
      progress: 100,
      blockedByTaskId: null,
      createdAt: isoAgo(nowMs, 10 * DAY),
    },
  ];

  const githubItems: GitHubFeedItem[] = [
    // 4 recent open items (visible under default Open · 7d)
    {
      id: "gh_pr_142",
      repo: "asha-studio/studio-app",
      number: 142,
      title: "feat(export): add 4K social and deck preset profiles",
      type: "pr",
      state: "open",
      author: "zainab-b",
      url: "https://github.com/asha-studio/studio-app/pull/142",
      createdAt: isoAgo(nowMs, 3 * DAY),
      updatedAt: isoAgo(nowMs, 4 * HOUR),
    },
    {
      id: "gh_pr_38",
      repo: "asha-studio/workspace-demo",
      number: 38,
      title: "fix(nav): respect role preview when filtering Cmd+K actions",
      type: "pr",
      state: "open",
      author: "zainab-b",
      url: "https://github.com/asha-studio/workspace-demo/pull/38",
      createdAt: isoAgo(nowMs, 2 * DAY),
      updatedAt: isoAgo(nowMs, 9 * HOUR),
    },
    {
      id: "gh_issue_91",
      repo: "asha-studio/core-api",
      number: 91,
      title: "Queue retries stall when webhook payload omits retry-after",
      type: "issue",
      state: "open",
      author: "tunde-ops",
      url: "https://github.com/asha-studio/core-api/issues/91",
      createdAt: isoAgo(nowMs, 4 * DAY),
      updatedAt: isoAgo(nowMs, 2 * DAY),
    },
    {
      id: "gh_issue_67",
      repo: "asha-studio/marketing-web",
      number: 67,
      title: "Tighten mobile spacing on Studio Annual comparison table",
      type: "issue",
      state: "open",
      author: "kofi-design",
      url: "https://github.com/asha-studio/marketing-web/issues/67",
      createdAt: isoAgo(nowMs, 5 * DAY),
      updatedAt: isoAgo(nowMs, 4 * DAY),
    },
    // 2 older open items (> 7d) to demonstrate the safeguard bar
    {
      id: "gh_issue_54",
      repo: "asha-studio/core-api",
      number: 54,
      title: "Audit signed asset URL expiration edge cases on slow networks",
      type: "issue",
      state: "open",
      author: "adaeze-o",
      url: "https://github.com/asha-studio/core-api/issues/54",
      createdAt: isoAgo(nowMs, 15 * DAY),
      updatedAt: isoAgo(nowMs, 12 * DAY),
    },
    {
      id: "gh_pr_118",
      repo: "asha-studio/studio-app",
      number: 118,
      title: "chore(fonts): preload Manrope variable weights for canvas text",
      type: "pr",
      state: "open",
      author: "kofi-design",
      url: "https://github.com/asha-studio/studio-app/pull/118",
      createdAt: isoAgo(nowMs, 21 * DAY),
      updatedAt: isoAgo(nowMs, 19 * DAY),
    },
    // 2 draft PRs
    {
      id: "gh_pr_144",
      repo: "asha-studio/studio-app",
      number: 144,
      title: "wip: timestamped review pins on shared video exports",
      type: "pr",
      state: "draft",
      author: "zainab-b",
      url: "https://github.com/asha-studio/studio-app/pull/144",
      createdAt: isoAgo(nowMs, 2 * DAY),
      updatedAt: isoAgo(nowMs, 1 * DAY),
    },
    {
      id: "gh_pr_40",
      repo: "asha-studio/workspace-demo",
      number: 40,
      title: "wip(reports): keyboard shortcut to pull completed sprint tasks",
      type: "pr",
      state: "draft",
      author: "ngozi-growth",
      url: "https://github.com/asha-studio/workspace-demo/pull/40",
      createdAt: isoAgo(nowMs, 3 * DAY),
      updatedAt: isoAgo(nowMs, 2 * DAY),
    },
    // 3 merged PRs
    {
      id: "gh_pr_139",
      repo: "asha-studio/studio-app",
      number: 139,
      title: "perf(editor): cut thumbnail strip re-renders by 60%",
      type: "pr",
      state: "merged",
      author: "zainab-b",
      url: "https://github.com/asha-studio/studio-app/pull/139",
      createdAt: isoAgo(nowMs, 5 * DAY),
      updatedAt: isoAgo(nowMs, 2 * DAY),
    },
    {
      id: "gh_pr_65",
      repo: "asha-studio/marketing-web",
      number: 65,
      title: "copy(pricing): clarify Studio Annual team seat allowance",
      type: "pr",
      state: "merged",
      author: "ngozi-growth",
      url: "https://github.com/asha-studio/marketing-web/pull/65",
      createdAt: isoAgo(nowMs, 6 * DAY),
      updatedAt: isoAgo(nowMs, 3 * DAY),
    },
    {
      id: "gh_pr_36",
      repo: "asha-studio/workspace-demo",
      number: 36,
      title: "feat(team): progressive disclosure for secondary department hats",
      type: "pr",
      state: "merged",
      author: "kofi-design",
      url: "https://github.com/asha-studio/workspace-demo/pull/36",
      createdAt: isoAgo(nowMs, 7 * DAY),
      updatedAt: isoAgo(nowMs, 5 * DAY),
    },
    // 1 closed issue
    {
      id: "gh_issue_82",
      repo: "asha-studio/core-api",
      number: 82,
      title: "Standardize receipt PDF timezone formatting to WAT",
      type: "issue",
      state: "closed",
      author: "tunde-ops",
      url: "https://github.com/asha-studio/core-api/issues/82",
      createdAt: isoAgo(nowMs, 11 * DAY),
      updatedAt: isoAgo(nowMs, 8 * DAY),
    },
  ];

  const reports: WorkReport[] = [
    {
      id: "rep_canvas_w4",
      title: "Engineering Weekly — v2.4 Canvas Launch",
      authorName: "Zainab Bello",
      authorRole: "admin",
      periodLabel: "This Week",
      keyPoints:
        "- Cut thumbnail strip re-renders by 60% in studio-app\n- 4K export preset PR #142 is 75% ready\n- Blocked waiting on final QA clip matrix for mobile Safari\n- Next: ship Cmd+K preview filtering fixes",
      contentMarkdown: `## Engineering Weekly — v2.4 Canvas Launch
**Author:** Zainab Bello · admin  
**Period:** This Week

### Executive Summary
During This Week, Zainab Bello completed 2 high-impact performance and tooling deliverables supporting the v2.4 Canvas Launch while advancing export preset stability.

### Key Accomplishments
- Reduced thumbnail strip re-renders by 60% across complex timelines in \`studio-app\`
- Moved 4K social and presentation deck export presets (PR #142) to 75% completion

### Blockers & Risks
- Final validation of high-bitrate H.264 exports on mobile Safari awaits QA clip matrix

### Next Period Priorities
- Merge Cmd+K role-preview filtering fixes and close out Workspace Polish items
- Complete timestamped review pins draft PR for internal testing`,
      aiDrafted: true,
      createdAt: isoAgo(nowMs, 1 * DAY),
    },
    {
      id: "rep_ops_nov",
      title: "Operations & Support Pulse",
      authorName: "Tunde Adeyemi",
      authorRole: "ops_lead",
      periodLabel: "Last Week",
      keyPoints:
        "- Tightened VIP support triage checklist (<2h first reply)\n- Started Studio Annual migration FAQ\n- Closed timezone issue on billing receipts",
      contentMarkdown: `## Operations & Support Pulse
**Author:** Tunde Adeyemi · ops_lead  
**Period:** Last Week

### Executive Summary
Support operations kept queue health steady with tighter VIP response workflows and clearer billing receipt formatting across customer accounts.

### Key Accomplishments
- Published internal VIP triage SLA checklist targeting under 2-hour first response
- Resolved WAT timezone inconsistency in downloadable receipt PDFs
- Drafted outline for the Studio Annual migration FAQ

### Blockers & Risks
- No critical operational blockers reported this week.

### Next Period Priorities
- Finish VIP FAQ and share with Growth for onboarding lifecycle emails`,
      aiDrafted: true,
      createdAt: isoAgo(nowMs, 5 * DAY),
    },
    {
      id: "rep_growth_q4",
      title: "Growth Snapshot — Q4 Sprint",
      authorName: "Ngozi Eze",
      authorRole: "member",
      periodLabel: "Last Week",
      keyPoints:
        "- Refreshed Studio Annual pricing page messaging\n- Prepared win-back campaign segments for inactive studios",
      contentMarkdown: `## Growth Snapshot — Q4 Sprint
**Author:** Ngozi Eze · member  
**Period:** Last Week

### Summary
Refined positioning on the Studio Annual pricing table to clarify seat allowances and prepared segmented messaging for dormant creative studios.

### Next Steps
- Launch 3-part win-back email sequence once v2.4 export presets go live.`,
      aiDrafted: false,
      createdAt: isoAgo(nowMs, 7 * DAY),
    },
  ];

  const documents: TeamDocument[] = [
    {
      id: "doc_exec_memo",
      title: "Q4 Focus Memo: Speed, Trust, Craft",
      folder: "Executive",
      docType: "doc",
      authorName: "Adaeze Okafor",
      summary: "Company-wide priorities for v2.4 launch, monochrome design rigor, and creator retention.",
      content: `## Headline
Ship fewer things, polish every edge, and keep creator workflows effortless.

## Core Priorities
1. **Canvas Reliability** — Hit sub-100ms panel interactions and predictable 4K exports.
2. **Retention Over Volume** — Make Studio Annual upgrades a clear no-brainer for working teams.
3. **Calm Internal Tooling** — Keep the workspace quiet, transparent, and free of clutter.

## Cadence
Weekly written reports every Friday at 15:00 WAT; blockers surfaced early in Tasks.`,
      sharedWith: ["Tunde Adeyemi", "Zainab Bello", "Kofi Mensah", "Ngozi Eze"],
      updatedAt: isoAgo(nowMs, 2 * DAY),
    },
    {
      id: "doc_prd_comments",
      title: "PRD: Timestamped Export Review Pins",
      folder: "Product",
      docType: "doc",
      authorName: "Adaeze Okafor",
      summary: "Problem statement, guest reviewer flow, and v1 scope for inline review comments.",
      content: `## Problem
Clients currently send feedback in scattered chat screenshots, slowing final approvals.

## User Journey
1. Creator generates a shareable export link.
2. Reviewer drops a pinned comment on a frame without creating an account.
3. Creator resolves pins directly inside Studio Canvas.

## Scope (In / Out)
- In: Pin coordinates, thread replies, resolve toggle, email digest.
- Out: Live co-editing cursors, Slack sync (phase 2).

## Success Metrics
- Cut average client revision rounds from 3.4 to under 2.0.`,
      figmaUrl: "https://www.figma.com/design/demoReviewPins/export-review-pins",
      sharedWith: ["Zainab Bello", "Kofi Mensah"],
      updatedAt: isoAgo(nowMs, 3 * DAY),
    },
    {
      id: "doc_design_system",
      title: "Liquid-Glass Token & Motion Spec",
      folder: "Design",
      docType: "doc",
      authorName: "Kofi Mensah",
      summary: "Monochrome surface hierarchy, dark mode elevation, and functional status color discipline.",
      content: `## Visual Hierarchy
- Surfaces rely on subtle luminance steps and backdrop blur rather than saturated borders.
- Primary content leads; filter pills and inline controls stay collapsed at rest.

## Color Discipline
- Brand chrome stays strictly monochrome (\`--ink\`, \`--paper\`, \`--panel\`, \`--surface\`).
- Functional colors are reserved for status only: \`--ok\`, \`--warn\`, \`--danger\`.
- \`--ai\` purple belongs exclusively to AI-assisted actions.

## Icons & Metaphors
- Use \`Eye\`/\`EyeOff\` strictly for secret visibility.
- Use \`SlidersHorizontal\` + \`ChevronDown\` for filter trays and expandable tag matrices.`,
      figmaUrl: "https://www.figma.com/design/demoGlassTokens/monochrome-contrast",
      sharedWith: ["Adaeze Okafor", "Zainab Bello"],
      updatedAt: isoAgo(nowMs, 4 * DAY),
    },
    {
      id: "doc_eng_checklist",
      title: "Release Checklist — v2.4 Worker Deploy",
      folder: "Engineering",
      docType: "doc",
      authorName: "Zainab Bello",
      summary: "Pre-flight verification steps for Edge Workers builds, observability, and rollback drills.",
      content: `## Pre-Flight
- Confirm \`tsc --noEmit\`, \`npm run lint\`, and \`npm run cf:build\` pass cleanly.
- Run \`wrangler deploy --dry-run\` to verify asset bindings and compatibility date.

## Observability
- Keep structured JSON logging and trace sampling enabled in production.

## Rollback Plan
- Pin last known-good version ID before cutting traffic to new release.`,
      sharedWith: ["Tunde Adeyemi"],
      updatedAt: isoAgo(nowMs, 6 * DAY),
    },
    {
      id: "doc_ops_sla",
      title: "SOP: VIP Creator Support Triage",
      folder: "Operations",
      docType: "doc",
      authorName: "Tunde Adeyemi",
      summary: "Repeatable escalation playbook for billing, export, and onboarding issues.",
      content: `## Purpose
Keep first response under 2 hours for VIP Studio Annual creators.

## Step-by-Step Procedure
1. Tag priority as \`urgent\` for failed exports or active billing blocks.
2. Reproduce using the customer's preset metadata before escalating to Engineering.
3. Log a linked issue in Tasks > GitHub when a fix requires code changes.
4. Close the loop with a concise summary and workaround link.

## Definition of Done
- Customer confirms resolution and ticket status is marked \`resolved\`.`,
      sharedWith: ["Adaeze Okafor", "Ngozi Eze", "David Osei"],
      updatedAt: isoAgo(nowMs, 8 * DAY),
    },
    {
      id: "doc_mkt_research",
      title: "Creator Studio Workflow Benchmarks",
      folder: "Marketing",
      docType: "doc",
      authorName: "Ngozi Eze",
      summary: "Notes from 12 creator interviews on export speed, client approvals, and pricing clarity.",
      content: `## Key Takeaways
- Teams value predictable export turnaround more than extra template count.
- Clear annual pricing with zero hidden render credits increased trial-to-paid intent.

## Recommended Next Step
- Anchor Q4 lifecycle emails around real client approval speed gains.`,
      sharedWith: ["Adaeze Okafor", "Kofi Mensah"],
      updatedAt: isoAgo(nowMs, 10 * DAY),
    },
  ];

  const clients: ClientRecord[] = [
    {
      id: "cli_1",
      fullName: "Amara Nwosu",
      email: "amara@kora-frames.example.studio",
      phone: "+234 800 000 0101",
      company: "Kora Frames",
      segment: "vip",
      projectsCount: 28,
      lifetimeSpend: 960000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 3 * HOUR),
      notes: "Studio Annual account. Interested in early access to timestamped review pins.",
    },
    {
      id: "cli_2",
      fullName: "Chidi Eze",
      email: "chidi@lagosmotion.example.studio",
      phone: "+234 800 000 0102",
      company: "Lagos Motion Lab",
      segment: "vip",
      projectsCount: 34,
      lifetimeSpend: 1120000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 8 * HOUR),
      notes: "Runs 4 team seats. Requested 4K preset profiles for broadcast promos.",
    },
    {
      id: "cli_3",
      fullName: "Sade Balogun",
      email: "sade@vervevisuals.example.studio",
      phone: "+234 800 000 0103",
      company: "Verve Visuals",
      segment: "vip",
      projectsCount: 19,
      lifetimeSpend: 680000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 1 * DAY),
      notes: "High export volume every Friday; priority SLA contact.",
    },
    {
      id: "cli_4",
      fullName: "Kwame Boateng",
      email: "kwame@accraco.example.studio",
      phone: "+233 20 000 0104",
      company: "Accra Collective",
      segment: "vip",
      projectsCount: 22,
      lifetimeSpend: 740000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 2 * DAY),
      notes: "Upgraded to Team Plan after design handoff demo.",
    },
    {
      id: "cli_5",
      fullName: "Ibrahim Musa",
      email: "ibrahim@northline.example.studio",
      phone: "+234 800 000 0105",
      company: "Northline Media",
      segment: "active",
      projectsCount: 11,
      lifetimeSpend: 390000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 3 * DAY),
      notes: "Consistent weekly exports on Pro Monthly.",
    },
    {
      id: "cli_6",
      fullName: "Lara Ogunleye",
      email: "lara@solstice.example.studio",
      phone: "+234 800 000 0106",
      company: "Solstice Creative",
      segment: "active",
      projectsCount: 9,
      lifetimeSpend: 310000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 4 * DAY),
      notes: "Considering annual switch at renewal.",
    },
    {
      id: "cli_7",
      fullName: "Maya Patel",
      email: "maya@atelier-m.example.studio",
      phone: "+44 20 0000 0107",
      company: "Atelier M",
      segment: "active",
      projectsCount: 14,
      lifetimeSpend: 380000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 6 * DAY),
      notes: "Uses Canvas templates heavily for brand decks.",
    },
    {
      id: "cli_8",
      fullName: "Femi Adebayo",
      email: "femi@gridhouse.example.studio",
      phone: "+234 800 000 0108",
      company: "Gridhouse",
      segment: "active",
      projectsCount: 7,
      lifetimeSpend: 270000,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 9 * DAY),
      notes: "Active creator, submitted positive feedback on mobile previews.",
    },
    {
      id: "cli_9",
      fullName: "Elena Rossi",
      email: "elena@forma-studio.example.studio",
      phone: "+39 02 0000 0109",
      company: "Forma Studio",
      segment: "lead",
      projectsCount: 2,
      lifetimeSpend: 0,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 5 * DAY),
      notes: "Requested a guided walkthrough for 6 designers.",
    },
    {
      id: "cli_10",
      fullName: "Yusuf Danjuma",
      email: "yusuf@horizon-hq.example.studio",
      phone: "+234 800 000 0110",
      company: "Horizon HQ",
      segment: "lead",
      projectsCount: 1,
      lifetimeSpend: 0,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 11 * DAY),
      notes: "Evaluating Studio Canvas against legacy slide workflows.",
    },
    {
      id: "cli_11",
      fullName: "Rami Haddad",
      email: "rami@monolith.example.studio",
      phone: "+971 4 000 0111",
      company: "Monolith Labs",
      segment: "inactive",
      projectsCount: 4,
      lifetimeSpend: 0,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 46 * DAY),
      notes: "Candidate for Q4 win-back sequence.",
    },
    {
      id: "cli_12",
      fullName: "Tola Akinola",
      email: "tola@paperclip.example.studio",
      phone: "+234 800 000 0112",
      company: "Paperclip Post",
      segment: "inactive",
      projectsCount: 3,
      lifetimeSpend: 0,
      source: "crm",
      lastActiveAt: isoAgo(nowMs, 62 * DAY),
      notes: "Paused after seasonal campaign wrapped.",
    },
  ];

  // Gross revenue totals ₦4,850,000 across paid transactions
  const transactions: PaystackTransaction[] = [
    {
      id: "TXN_DEMO_1010",
      reference: "TXN_DEMO_1010",
      amount: 720000,
      currency: "NGN",
      status: "success",
      customerEmail: "amara@kora-frames.example.studio",
      customerName: "Amara Nwosu",
      channel: "card (Studio Annual)",
      paidAt: isoAgo(nowMs, 1 * DAY),
    },
    {
      id: "TXN_DEMO_1009",
      reference: "TXN_DEMO_1009",
      amount: 850000,
      currency: "NGN",
      status: "success",
      customerEmail: "chidi@lagosmotion.example.studio",
      customerName: "Chidi Eze",
      channel: "bank_transfer (Team Plan)",
      paidAt: isoAgo(nowMs, 2 * DAY),
    },
    {
      id: "TXN_DEMO_1008",
      reference: "TXN_DEMO_1008",
      amount: 480000,
      currency: "NGN",
      status: "success",
      customerEmail: "kwame@accraco.example.studio",
      customerName: "Kwame Boateng",
      channel: "card (Team Plan)",
      paidAt: isoAgo(nowMs, 4 * DAY),
    },
    {
      id: "TXN_DEMO_1007",
      reference: "TXN_DEMO_1007",
      amount: 540000,
      currency: "NGN",
      status: "success",
      customerEmail: "sade@vervevisuals.example.studio",
      customerName: "Sade Balogun",
      channel: "bank_transfer (Studio Annual)",
      paidAt: isoAgo(nowMs, 6 * DAY),
    },
    {
      id: "TXN_DEMO_1006",
      reference: "TXN_DEMO_1006",
      amount: 390000,
      currency: "NGN",
      status: "success",
      customerEmail: "ibrahim@northline.example.studio",
      customerName: "Ibrahim Musa",
      channel: "card (Pro Monthly)",
      paidAt: isoAgo(nowMs, 9 * DAY),
    },
    {
      id: "TXN_DEMO_1005",
      reference: "TXN_DEMO_1005",
      amount: 310000,
      currency: "NGN",
      status: "success",
      customerEmail: "lara@solstice.example.studio",
      customerName: "Lara Ogunleye",
      channel: "card (Pro Monthly)",
      paidAt: isoAgo(nowMs, 11 * DAY),
    },
    {
      id: "TXN_DEMO_1004",
      reference: "TXN_DEMO_1004",
      amount: 380000,
      currency: "NGN",
      status: "success",
      customerEmail: "maya@atelier-m.example.studio",
      customerName: "Maya Patel",
      channel: "card (Pro Monthly)",
      paidAt: isoAgo(nowMs, 14 * DAY),
    },
    {
      id: "TXN_DEMO_1003",
      reference: "TXN_DEMO_1003",
      amount: 270000,
      currency: "NGN",
      status: "success",
      customerEmail: "femi@gridhouse.example.studio",
      customerName: "Femi Adebayo",
      channel: "bank_transfer (Pro Monthly)",
      paidAt: isoAgo(nowMs, 18 * DAY),
    },
    {
      id: "TXN_DEMO_1002",
      reference: "TXN_DEMO_1002",
      amount: 520000,
      currency: "NGN",
      status: "success",
      customerEmail: "amara@kora-frames.example.studio",
      customerName: "Amara Nwosu",
      channel: "card (Seat Add-on)",
      paidAt: isoAgo(nowMs, 22 * DAY),
    },
    {
      id: "TXN_DEMO_1001",
      reference: "TXN_DEMO_1001",
      amount: 390000,
      currency: "NGN",
      status: "success",
      customerEmail: "chidi@lagosmotion.example.studio",
      customerName: "Chidi Eze",
      channel: "bank_transfer (Seat Add-on)",
      paidAt: isoAgo(nowMs, 26 * DAY),
    },
  ];

  // Expenses total ₦1,920,000 across all 6 categories
  const expenses: ExpenseItem[] = [
    {
      id: "exp_1",
      title: "Global edge compute & storage",
      category: "Infrastructure",
      vendor: "Cloud Edge Host",
      amount: 340000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -3),
      status: "paid",
    },
    {
      id: "exp_2",
      title: "Media transformation & CDN",
      category: "Infrastructure",
      vendor: "PixelCDN",
      amount: 145000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -7),
      status: "paid",
    },
    {
      id: "exp_3",
      title: "Design, issue tracking & email suite",
      category: "Software & SaaS",
      vendor: "Studio Stack Bundle",
      amount: 195000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -5),
      status: "paid",
    },
    {
      id: "exp_4",
      title: "Creator spotlight launch campaign",
      category: "Marketing",
      vendor: "Independent Creators Collective",
      amount: 270000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -9),
      status: "paid",
    },
    {
      id: "exp_5",
      title: "Contractor motion-graphics sprint",
      category: "Payroll",
      vendor: "Demo Payroll Run",
      amount: 650000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -12),
      status: "paid",
    },
    {
      id: "exp_6",
      title: "Team coworking & hardware accessories",
      category: "Operations",
      vendor: "Ikoyi WorkHub",
      amount: 205000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -15),
      status: "reimbursed",
    },
    {
      id: "exp_7",
      title: "Quarterly terms & privacy review",
      category: "Legal & Admin",
      vendor: "Harbor Legal",
      amount: 115000,
      currency: "NGN",
      spentAt: dateOffset(nowMs, -19),
      status: "paid",
    },
  ];

  // Utilization bars range realistically from ~46% to ~92%
  const budgets: BudgetItem[] = [
    {
      id: "bud_infra",
      category: "Infrastructure",
      period,
      allocated: 650000,
      currency: "NGN",
      owner: "Zainab Bello",
    },
    {
      id: "bud_saas",
      category: "Software & SaaS",
      period,
      allocated: 260000,
      currency: "NGN",
      owner: "Tunde Adeyemi",
    },
    {
      id: "bud_mkt",
      category: "Marketing",
      period,
      allocated: 300000,
      currency: "NGN",
      owner: "Ngozi Eze",
    },
    {
      id: "bud_payroll",
      category: "Payroll",
      period,
      allocated: 800000,
      currency: "NGN",
      owner: "Adaeze Okafor",
    },
    {
      id: "bud_ops",
      category: "Operations",
      period,
      allocated: 300000,
      currency: "NGN",
      owner: "Tunde Adeyemi",
    },
    {
      id: "bud_legal",
      category: "Legal & Admin",
      period,
      allocated: 250000,
      currency: "NGN",
      owner: "David Osei",
    },
  ];

  const tickets: SupportTicket[] = [
    {
      id: "tkt_104",
      ticketCode: "ASHA-104",
      customerName: "Chidi Eze",
      customerEmail: "chidi@lagosmotion.example.studio",
      subject: "4K export bitrate option missing on preset drawer",
      channel: "in_app",
      status: "open",
      priority: "urgent",
      assigneeName: "Zainab Bello",
      messages: [
        {
          id: "msg_104_1",
          sender: "customer",
          authorName: "Chidi Eze",
          body: "Hi team — we're prepping a Friday delivery and can only see 1080p in the quick export drawer.",
          createdAt: isoAgo(nowMs, 3 * HOUR),
        },
        {
          id: "msg_104_2",
          sender: "team",
          authorName: "Tunde Adeyemi",
          body: "On it! Engineering is shipping the 4K preset selector in v2.4 (PR #142). I'll share an early toggle link shortly.",
          createdAt: isoAgo(nowMs, 2 * HOUR),
        },
      ],
      createdAt: isoAgo(nowMs, 3 * HOUR),
      updatedAt: isoAgo(nowMs, 2 * HOUR),
    },
    {
      id: "tkt_103",
      ticketCode: "ASHA-103",
      customerName: "Elena Rossi",
      customerEmail: "elena@forma-studio.example.studio",
      subject: "Question about Studio Annual seats for 6 designers",
      channel: "email",
      status: "in_progress",
      priority: "medium",
      assigneeName: "Tunde Adeyemi",
      messages: [
        {
          id: "msg_103_1",
          sender: "customer",
          authorName: "Elena Rossi",
          body: "Does Studio Annual include guest reviewers without consuming paid seats?",
          createdAt: isoAgo(nowMs, 1 * DAY),
        },
        {
          id: "msg_103_2",
          sender: "team",
          authorName: "Tunde Adeyemi",
          body: "Yes! Unlimited view/comment links are free for guests. Paid seats are only for active editors.",
          createdAt: isoAgo(nowMs, 18 * HOUR),
        },
      ],
      createdAt: isoAgo(nowMs, 1 * DAY),
      updatedAt: isoAgo(nowMs, 18 * HOUR),
    },
    {
      id: "tkt_102",
      ticketCode: "ASHA-102",
      customerName: "Lara Ogunleye",
      customerEmail: "lara@solstice.example.studio",
      subject: "Prorated invoice copy for finance approval",
      channel: "whatsapp",
      status: "open",
      priority: "low",
      assigneeName: "David Osei",
      messages: [
        {
          id: "msg_102_1",
          sender: "customer",
          authorName: "Lara Ogunleye",
          body: "Could we get a single PDF summarizing our last 3 monthly charges for our accountant?",
          createdAt: isoAgo(nowMs, 2 * DAY),
        },
      ],
      createdAt: isoAgo(nowMs, 2 * DAY),
      updatedAt: isoAgo(nowMs, 2 * DAY),
    },
    {
      id: "tkt_101",
      ticketCode: "ASHA-101",
      customerName: "Amara Nwosu",
      customerEmail: "amara@kora-frames.example.studio",
      subject: "Timezone on downloadable receipts",
      channel: "in_app",
      status: "resolved",
      priority: "low",
      assigneeName: "Tunde Adeyemi",
      messages: [
        {
          id: "msg_101_1",
          sender: "customer",
          authorName: "Amara Nwosu",
          body: "Our receipts showed UTC instead of WAT for late-evening renewals.",
          createdAt: isoAgo(nowMs, 9 * DAY),
        },
        {
          id: "msg_101_2",
          sender: "team",
          authorName: "Tunde Adeyemi",
          body: "Fixed in core-api#82! All new and re-downloaded receipts now display WAT timestamps.",
          createdAt: isoAgo(nowMs, 8 * DAY),
        },
      ],
      createdAt: isoAgo(nowMs, 9 * DAY),
      updatedAt: isoAgo(nowMs, 8 * DAY),
    },
  ];

  const campaigns: EmailCampaign[] = [
    {
      id: "cmp_1",
      name: "Studio v2.4 Early Preview",
      subject: "4K presets & faster exports arrive this week",
      segment: "vip",
      audienceCount: 4,
      status: "sent",
      bodyText: "Thanks for building with Asha Studio. You're invited to test 4K social and deck export presets ahead of launch.",
      sentAt: isoAgo(nowMs, 3 * DAY),
      createdAt: isoAgo(nowMs, 4 * DAY),
    },
    {
      id: "cmp_2",
      name: "Annual Plan Seat Clarity",
      subject: "Invite unlimited reviewers on Studio Annual",
      segment: "active",
      audienceCount: 4,
      status: "scheduled",
      bodyText: "Quick note: view-only reviewers never count against your paid seats.",
      scheduledFor: isoAgo(nowMs, -2 * DAY),
      createdAt: isoAgo(nowMs, 2 * DAY),
    },
    {
      id: "cmp_3",
      name: "Q4 Inactive Win-Back #1",
      subject: "New canvas templates worth a second look",
      segment: "inactive",
      audienceCount: 2,
      status: "draft",
      bodyText: "We streamlined export presets and shaved seconds off timeline previews. Come take a look.",
      createdAt: isoAgo(nowMs, 1 * DAY),
    },
  ];

  const appPages: AppPageMetric[] = [
    { path: "/editor", feature: "Canvas & timeline editor", visits: 4820, avgSeconds: 412 },
    { path: "/desk", feature: "Creator project desk", visits: 3690, avgSeconds: 185 },
    { path: "/templates", feature: "Template library", visits: 2140, avgSeconds: 128 },
    { path: "/export", feature: "Render & share presets", visits: 1580, avgSeconds: 94 },
    { path: "/inbox", feature: "Client review threads", visits: 1295, avgSeconds: 146 },
    { path: "/settings", feature: "Billing & workspace prefs", visits: 640, avgSeconds: 72 },
  ];

  const gb = 1024 * 1024 * 1024;
  const nowIso = new Date(nowMs).toISOString();
  const totalProjects = clients.reduce((sum, c) => sum + c.projectsCount, 0);
  const mediaUsedBytes = Math.round(8.4 * gb);
  return {
    workspace: {
      id: "org_asha",
      slug: "asha-studio",
      name: "Asha",
      tagline: "Product Operations",
      currency: "NGN",
      stack: "nextjs",
      ingestKey: "wk_demo_asha_studio_9f4e2a1b",
      webhookSecret: "whsec_demo_asha_7c8d3f1e",
    },
    connectors: createConnectorCatalog(["github", "paystack", "figma", "resend"], nowIso),
    ingestLog: [
      {
        id: "ing_1",
        kind: "events",
        status: "ok",
        summary: "POST /api/v1/ingest/events · /editor (412s)",
        payloadPreview: '{"path":"/editor","feature":"Canvas & timeline editor","durationSeconds":412}',
        receivedAt: isoAgo(nowMs, 18 * 60 * 1000),
      },
      {
        id: "ing_2",
        kind: "tickets",
        status: "ok",
        summary: "POST /api/v1/ingest/tickets · ASHA-104",
        payloadPreview: '{"subject":"4K export bitrate option missing","priority":"urgent"}',
        receivedAt: isoAgo(nowMs, 3 * HOUR),
      },
    ],
    teamMembers,
    tasks,
    githubItems,
    reports,
    documents,
    clients,
    transactions,
    expenses,
    budgets,
    tickets,
    campaigns,
    appPages,
    customMetrics: [
      {
        id: "kpi_projects",
        label: "Projects",
        value: totalProjects.toLocaleString(),
        sub: "Created in Asha",
        detail: "Total active workspaces across client accounts",
        source: "demo",
        updatedAt: nowIso,
      },
      {
        id: "kpi_media_cdn",
        label: "Media CDN",
        value: formatBytes(mediaUsedBytes),
        sub: "3,420 files of 20 GB",
        detail: "42% of reference 20 GB storage tier used",
        pct: 42,
        source: "demo",
        updatedAt: nowIso,
      },
    ],
    mediaStorage: {
      totalFiles: 3420,
      usedBytes: mediaUsedBytes,
      quotaBytes: 20 * gb,
      breakdown: [
        { type: "Images", count: 2510, bytes: Math.round(4.1 * gb) },
        { type: "Videos", count: 480, bytes: Math.round(3.6 * gb) },
        { type: "Other Assets", count: 430, bytes: Math.round(0.7 * gb) },
      ],
    },
  };
}

export function deriveOverviewData(state: DemoState): OverviewResponse {
  const grossRevenue = state.transactions.reduce((sum, tx) => {
    const s = tx.status.toLowerCase();
    return s === "success" || s === "paid" || s === "completed" ? sum + tx.amount : sum;
  }, 0);
  const monthlyExpenses = state.expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalUsers =
    typeof state.kpiSnapshot?.totalUsers === "number"
      ? state.kpiSnapshot.totalUsers
      : state.clients.length;
  const activeUsers =
    typeof state.kpiSnapshot?.activeUsers === "number"
      ? state.kpiSnapshot.activeUsers
      : state.clients.filter((c) => c.segment === "vip" || c.segment === "active").length;
  const totalProjects = state.clients.reduce((sum, c) => sum + c.projectsCount, 0);
  const openTickets = state.tickets.filter((t) => t.status !== "resolved").length;
  const activeTasks = state.tasks.filter((t) => t.status !== "done").length;

  const totalAppVisits = state.appPages.reduce((sum, p) => sum + p.visits, 0);
  const weightedSec = state.appPages.reduce((sum, p) => sum + p.visits * p.avgSeconds, 0);
  const avgTimeSpentSeconds = totalAppVisits > 0 ? Math.round(weightedSec / totalAppVisits) : 0;

  const { totalFiles, usedBytes, quotaBytes, breakdown } = state.mediaStorage;
  const usagePercent = quotaBytes > 0 ? Number(Math.min((usedBytes / quotaBytes) * 100, 100).toFixed(1)) : 0;

  const customMetrics: CustomKpiMetric[] = Array.isArray(state.customMetrics)
    ? state.customMetrics
    : state.workspace?.id === "org_asha"
      ? [
          {
            id: "kpi_projects",
            label: "Projects",
            value: totalProjects.toLocaleString(),
            sub: `Created in ${state.workspace.name}`,
            detail: "Total active workspaces across client accounts",
            source: "demo",
          },
          {
            id: "kpi_media_cdn",
            label: "Media CDN",
            value: formatBytes(usedBytes),
            sub: `${totalFiles.toLocaleString()} files of ${formatBytes(quotaBytes)}`,
            detail: `${usagePercent}% of reference 20 GB storage tier used`,
            pct: Math.max(usagePercent, totalFiles > 0 ? 2 : 0),
            source: "demo",
          },
        ]
      : [];

  return {
    integrations: {
      supabase: true,
      imagekit: true,
      paystack: true,
      siteAnalytics: true,
      messages: {},
    },
    kpis: {
      totalUsers,
      activeUsers,
      totalProjects,
      imageKitFiles: totalFiles,
      imageKitUsedBytes: usedBytes,
      imageKitQuotaBytes: quotaBytes,
      imageKitUsagePercent: usagePercent,
      imageKitBreakdown: breakdown,
      grossRevenue,
      revenueCurrency: state.workspace?.currency || "NGN",
      monthlyExpenses,
      netCashflow: grossRevenue - monthlyExpenses,
      openTickets,
      activeTasks,
    },
    customMetrics,
    appAnalytics: {
      avgTimeSpentSeconds,
      totalAppVisits,
      appPages: state.appPages,
      posthogConfigured: true,
    },
    recentTransactions: state.transactions.slice(0, 6),
  };
}

export function deriveFinanceData(state: DemoState): FinancePayload {
  const grossRevenue = state.transactions.reduce((sum, tx) => {
    const s = tx.status.toLowerCase();
    return s === "success" || s === "paid" || s === "completed" ? sum + tx.amount : sum;
  }, 0);
  const totalExpenses = state.expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalAllocated = state.budgets.reduce((sum, b) => sum + b.allocated, 0);

  return {
    paystackConnected: true,
    currency: state.workspace?.currency || "NGN",
    grossRevenue,
    transactionCount: state.transactions.length,
    transactions: state.transactions,
    totalExpenses,
    netMargin: grossRevenue - totalExpenses,
    totalAllocated,
    budgetUtilization: totalAllocated > 0 ? Number(((totalExpenses / totalAllocated) * 100).toFixed(1)) : 0,
    expenses: state.expenses,
    budgets: state.budgets,
  };
}

export function deriveCampaignSegments(state: DemoState) {
  return {
    all: state.clients.length,
    active: state.clients.filter((c) => c.segment === "active").length,
    vip: state.clients.filter((c) => c.segment === "vip").length,
    inactive: state.clients.filter((c) => c.segment === "inactive").length,
  };
}

export function deriveTeamWithCounts(state: DemoState): TeamMember[] {
  const taskCounts: Record<string, number> = {};
  for (const t of state.tasks) {
    if (t.status === "done") continue;
    const email = (t.assigneeEmail || "").trim().toLowerCase();
    if (email) taskCounts[email] = (taskCounts[email] ?? 0) + 1;
  }
  return state.teamMembers.map((m) => ({
    ...m,
    openTasksCount: taskCounts[m.email.toLowerCase()] ?? 0,
  }));
}

export function createBlankOrgData(
  input: {
    id?: string;
    name: string;
    tagline?: string;
    currency: WorkspaceCurrency;
    stack?: TechStackPreset;
    founderName?: string;
    founderEmail?: string;
  },
  nowMs = Date.now()
): OrgWorkspaceData {
  const cleanName = input.name.trim() || "New Product";
  const slug = slugifyOrgName(cleanName);
  const id = input.id || `org_${slug}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date(nowMs).toISOString();
  const founderName = input.founderName?.trim() || "Adaeze Okafor";
  const founderEmail = input.founderEmail?.trim() || `founder@${slug}.studio`;
  const gb = 1024 * 1024 * 1024;

  return {
    workspace: {
      id,
      slug,
      name: cleanName,
      tagline: input.tagline?.trim() || "Plug-and-play product workspace",
      currency: input.currency,
      stack: input.stack || "generic",
      ingestKey:
        id === "org_starter"
          ? "wk_demo_starter_app_3a7c9d2e"
          : generateDemoKey("wk_demo"),
      webhookSecret:
        id === "org_starter"
          ? "whsec_demo_starter_4b8e1f0a"
          : generateDemoKey("whsec_demo"),
      departments: [...AGILE_DEPARTMENTS],
      onboardingDismissed: false,
    },
    connectors: createConnectorCatalog([], nowIso),
    ingestLog: [],
    teamMembers: [
      {
        id: `mem_${slug}_founder`,
        fullName: founderName,
        email: founderEmail,
        title: "Founder",
        department: "Executive",
        secondaryDepartments: ["Product", "Engineering"],
        role: "founder",
        status: "active",
        hasPassword: true,
        createdAt: nowIso,
      },
    ],
    tasks: [
      {
        id: `task_${slug}_brand`,
        title: `Customize ${cleanName} logo, departments, and display currency`,
        description:
          "Click the top-left workspace menu (or the gear icon on Overview) to upload your logo, set currency, and tailor departments for Team, Tasks, and Docs.",
        status: "todo",
        priority: "medium",
        assigneeName: founderName,
        assigneeEmail: founderEmail,
        dueDate: new Date(nowMs + 1 * DAY).toISOString().slice(0, 10),
        moduleTag: "Onboarding",
        sprint: "Day 1 Setup",
        department: "Design",
        progress: 0,
        blockedByTaskId: null,
        createdAt: nowIso,
      },
      {
        id: `task_${slug}_connect`,
        title: `Connect ${cleanName} codebase via MCP or WORKSPACE_CONNECT.md`,
        description:
          "Open Connections to connect Claude, Cursor, ChatGPT, or Antigravity directly over MCP — or copy the Auto / Any Stack setup kit into your repo so your agent can infer custom Overview KPIs and app pages.",
        status: "todo",
        priority: "high",
        assigneeName: founderName,
        assigneeEmail: founderEmail,
        dueDate: new Date(nowMs + 2 * DAY).toISOString().slice(0, 10),
        moduleTag: "Onboarding",
        sprint: "Day 1 Setup",
        department: "Engineering",
        progress: 0,
        blockedByTaskId: null,
        createdAt: nowIso,
      },
      {
        id: `task_${slug}_team`,
        title: `Connect GitHub or payments and invite your first teammate`,
        description:
          "Add a native or custom connector in Connections, then invite teammates in Team so tasks and support tickets can be assigned.",
        status: "todo",
        priority: "medium",
        assigneeName: founderName,
        assigneeEmail: founderEmail,
        dueDate: new Date(nowMs + 3 * DAY).toISOString().slice(0, 10),
        moduleTag: "Onboarding",
        sprint: "Day 1 Setup",
        department: "Operations",
        progress: 0,
        blockedByTaskId: null,
        createdAt: nowIso,
      },
    ],
    githubItems: [],
    reports: [],
    documents: [],
    clients: [],
    transactions: [],
    expenses: [],
    budgets: [],
    tickets: [],
    campaigns: [],
    appPages: [],
    customMetrics: [],
    mediaStorage: {
      totalFiles: 0,
      usedBytes: 0,
      quotaBytes: 20 * gb,
      breakdown: [],
    },
  };
}

export function createMultiOrgSeed(nowMs = Date.now()): MultiOrgStore {
  const asha = createDemoSeed(nowMs);
  const starter = createBlankOrgData(
    {
      id: "org_starter",
      name: "Starter Product",
      tagline: "Day 1 blank SaaS workspace",
      currency: "USD",
      stack: "generic",
    },
    nowMs
  );
  return {
    activeOrgId: asha.workspace.id,
    orgs: [asha, starter],
  };
}
