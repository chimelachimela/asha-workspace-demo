export type UserRole = "founder" | "admin" | "ops_lead" | "member";

export type WorkspaceCurrency = "NGN" | "USD" | "GBP" | "EUR";

export type TechStackPreset =
  | "nextjs"
  | "react-vite"
  | "node-express"
  | "python-fastapi"
  | "generic";

export type NativeConnectorId =
  | "github"
  | "linear"
  | "stripe"
  | "paystack"
  | "figma"
  | "resend";

export type ConnectorId = NativeConnectorId | (string & {});

export type ConnectorStatus = "connected" | "configured" | "not_connected";

export type ConnectorCategory =
  | "Engineering"
  | "Payments"
  | "Design"
  | "Email"
  | "Analytics"
  | "Support"
  | "Custom";

export interface OrgConnector {
  id: ConnectorId;
  name: string;
  category: ConnectorCategory;
  description: string;
  status: ConnectorStatus;
  authType: "oauth" | "api_key" | "embed";
  config: Record<string, string>;
  hasSecret?: boolean;
  secretHint?: string;
  isCustom?: boolean;
  lastSyncedAt?: string;
}

export type IngestKind = "events" | "tickets" | "metrics" | "payments";

export interface IngestLogEntry {
  id: string;
  kind: IngestKind;
  status: "ok" | "error";
  summary: string;
  payloadPreview: string;
  receivedAt: string;
}

export interface WorkspaceConfig {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  currency: WorkspaceCurrency;
  stack: TechStackPreset;
  ingestKey: string;
  webhookSecret: string;
  logoDataUrl?: string;
  logoAutoInvertDark?: boolean;
  departments?: string[];
  onboardingDismissed?: boolean;
}

export interface IntegrationStatus {
  supabase: boolean;
  imagekit: boolean;
  paystack: boolean;
  siteAnalytics: boolean;
  messages: {
    supabase?: string;
    imagekit?: string;
    paystack?: string;
  };
}

export type Department = string;

export const AGILE_DEPARTMENTS: Department[] = [
  "Executive",
  "Product",
  "Design",
  "Engineering",
  "Marketing",
  "Operations",
  "Finance",
];

export interface TeamMember {
  id: string;
  fullName: string;
  email: string;
  title: string;
  department: Department;
  secondaryDepartments: Department[];
  role: UserRole;
  status: "active" | "invited" | "inactive";
  hasPassword?: boolean;
  openTasksCount?: number;
  createdAt: string;
}

export interface ExpenseItem {
  id: string;
  title: string;
  category: string;
  vendor: string;
  amount: number;
  currency: string;
  spentAt: string;
  status: "paid" | "pending" | "reimbursed";
  notes?: string;
}

export interface BudgetItem {
  id: string;
  category: string;
  period: string;
  allocated: number;
  currency: string;
  owner: string;
}

export interface PaystackTransaction {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  customerEmail: string;
  customerName: string;
  channel: string;
  paidAt: string;
}

export type TaskStatus = "todo" | "in_progress" | "review" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeName: string;
  assigneeEmail: string;
  dueDate: string;
  moduleTag: string;
  sprint: string;
  department: Department;
  progress: number;
  blockedByTaskId: string | null;
  figmaUrl?: string;
  githubUrl?: string;
  createdAt: string;
}

export interface WorkReport {
  id: string;
  title: string;
  authorName: string;
  authorRole: string;
  periodLabel: string;
  keyPoints: string;
  contentMarkdown: string;
  aiDrafted: boolean;
  createdAt: string;
}

export type ClientSegment = "vip" | "active" | "lead" | "inactive";

export interface ClientRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  segment: ClientSegment;
  projectsCount: number;
  lifetimeSpend: number;
  source: "supabase" | "crm";
  lastActiveAt: string;
  notes: string;
}

export interface TicketMessage {
  id: string;
  sender: "customer" | "team";
  authorName: string;
  body: string;
  createdAt: string;
}

export type TicketStatus = "open" | "in_progress" | "resolved";

export interface SupportTicket {
  id: string;
  ticketCode: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  channel: "in_app" | "email" | "whatsapp" | "api";
  status: TicketStatus;
  priority: TaskPriority;
  assigneeName: string;
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export type CampaignSegment = "all" | "active" | "vip" | "inactive";

export interface EmailCampaign {
  id: string;
  name: string;
  subject: string;
  segment: CampaignSegment;
  audienceCount: number;
  status: "draft" | "scheduled" | "sent";
  bodyText: string;
  scheduledFor?: string;
  sentAt?: string;
  openRate?: number;
  clickRate?: number;
  createdAt: string;
}

export type DocFolder = Department;

export interface TeamDocument {
  id: string;
  title: string;
  folder: DocFolder;
  docType: "doc" | "file" | "sheet" | "pdf";
  authorName: string;
  summary: string;
  content: string;
  fileUrl?: string;
  figmaUrl?: string;
  sharedWith: string[];
  updatedAt: string;
}

export interface AppPageMetric {
  path: string;
  feature: string;
  visits: number;
  avgSeconds: number;
}

export interface CustomKpiMetric {
  id: string;
  label: string;
  value: string;
  sub?: string;
  detail?: string;
  pct?: number;
  source?: "manual" | "ingest" | "mcp" | "demo";
  href?: string;
  updatedAt?: string;
}

export interface KpiSnapshot {
  totalUsers?: number;
  activeUsers?: number;
  updatedAt?: string;
}

export interface OverviewResponse {
  integrations: IntegrationStatus;
  kpis: {
    totalUsers: number;
    activeUsers: number;
    totalProjects: number;
    imageKitFiles: number;
    imageKitUsedBytes: number;
    imageKitQuotaBytes: number;
    imageKitUsagePercent: number;
    imageKitBreakdown: { type: string; count: number; bytes: number }[];
    grossRevenue: number;
    revenueCurrency: string;
    monthlyExpenses: number;
    netCashflow: number;
    openTickets: number;
    activeTasks: number;
  };
  customMetrics: CustomKpiMetric[];
  appAnalytics: {
    avgTimeSpentSeconds: number;
    totalAppVisits: number;
    appPages: AppPageMetric[];
    posthogConfigured: boolean;
  };
  recentTransactions: PaystackTransaction[];
}
