import {
  createMultiOrgSeed,
  deriveCampaignSegments,
  deriveFinanceData,
  deriveOverviewData,
  deriveTeamWithCounts,
  mergeCustomMetrics,
  type MultiOrgStore,
  type OrgWorkspaceData,
} from "./demo-seed";
import type { CustomKpiMetric, IngestKind, SupportTicket, TaskPriority, PaystackTransaction } from "./types";
import { createId, formatBytes } from "./utils";

const globalForDemo = globalThis as typeof globalThis & {
  __backdeskMultiOrgStore?: MultiOrgStore;
};

export function getMultiOrgServerStore(): MultiOrgStore {
  if (!globalForDemo.__backdeskMultiOrgStore) {
    globalForDemo.__backdeskMultiOrgStore = createMultiOrgSeed();
  }
  return globalForDemo.__backdeskMultiOrgStore;
}

export function getServerOrgs(): OrgWorkspaceData[] {
  return getMultiOrgServerStore().orgs;
}

export function getServerOrgBySlug(slug?: string | null): OrgWorkspaceData {
  const store = getMultiOrgServerStore();
  if (slug) {
    const clean = slug.trim().toLowerCase();
    const match = store.orgs.find((o) => o.workspace.slug.toLowerCase() === clean);
    if (match) return match;
  }
  return store.orgs.find((o) => o.workspace.id === store.activeOrgId) || store.orgs[0];
}

export function getDemoServerState(): OrgWorkspaceData {
  return getServerOrgBySlug();
}

export function resetDemoServerState(): OrgWorkspaceData {
  globalForDemo.__backdeskMultiOrgStore = createMultiOrgSeed();
  return getDemoServerState();
}

export function getServerOverview() {
  return deriveOverviewData(getDemoServerState());
}

export function getServerFinance() {
  return deriveFinanceData(getDemoServerState());
}

export function getServerCampaigns() {
  const state = getDemoServerState();
  return {
    campaigns: state.campaigns,
    segments: deriveCampaignSegments(state),
  };
}

export function getServerTeam() {
  return deriveTeamWithCounts(getDemoServerState());
}

function appendLog(
  org: OrgWorkspaceData,
  kind: IngestKind,
  summary: string,
  payload: Record<string, unknown>
) {
  org.ingestLog = [
    {
      id: createId("ing"),
      kind,
      status: "ok" as const,
      summary,
      payloadPreview: JSON.stringify(payload).slice(0, 140),
      receivedAt: new Date().toISOString(),
    },
    ...org.ingestLog,
  ].slice(0, 20);
}

export function ingestServerEvent(
  org: OrgWorkspaceData,
  input: { path: string; feature?: string; durationSeconds?: number }
) {
  const path = input.path.trim() || "/";
  const feature = input.feature?.trim() || path;
  const dur = Math.max(0, Math.round(Number(input.durationSeconds || 0)));

  const idx = org.appPages.findIndex((p) => p.path === path);
  if (idx >= 0) {
    const prev = org.appPages[idx];
    const visits = prev.visits + 1;
    const avgSeconds =
      dur > 0 ? Math.round((prev.avgSeconds * prev.visits + dur) / visits) : prev.avgSeconds;
    org.appPages[idx] = { ...prev, feature, visits, avgSeconds };
  } else {
    org.appPages = [{ path, feature, visits: 1, avgSeconds: dur || 45 }, ...org.appPages];
  }

  appendLog(org, "events", `POST /api/v1/ingest/events · ${path} (${dur || 45}s)`, {
    path,
    feature,
    durationSeconds: dur || 45,
  });

  return { path, feature, durationSeconds: dur || 45 };
}

export function ingestServerTicket(
  org: OrgWorkspaceData,
  input: {
    customerName: string;
    customerEmail: string;
    subject: string;
    message: string;
    priority?: TaskPriority;
    channel?: SupportTicket["channel"];
  }
): SupportTicket {
  const now = new Date().toISOString();
  const ticket: SupportTicket = {
    id: createId("tkt"),
    ticketCode: `${org.workspace.slug.slice(0, 4).toUpperCase()}-${101 + org.tickets.length}`,
    customerName: input.customerName.trim(),
    customerEmail: input.customerEmail.trim(),
    subject: input.subject.trim(),
    channel: input.channel || "api",
    status: "open",
    priority: input.priority || "medium",
    assigneeName: "Unassigned",
    messages: [
      {
        id: createId("msg"),
        sender: "customer",
        authorName: input.customerName.trim(),
        body: input.message.trim(),
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  org.tickets = [ticket, ...org.tickets];
  appendLog(org, "tickets", `POST /api/v1/ingest/tickets · ${ticket.ticketCode}`, {
    subject: ticket.subject,
    priority: ticket.priority,
  });
  return ticket;
}

export function ingestServerMetrics(
  org: OrgWorkspaceData,
  input: {
    totalUsers?: number;
    activeUsers?: number;
    totalProjects?: number;
    storageUsedBytes?: number;
    storageFiles?: number;
    customMetrics?: Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }>;
    source?: NonNullable<CustomKpiMetric["source"]>;
  }
) {
  const source: NonNullable<CustomKpiMetric["source"]> = input.source || "ingest";
  const nowIso = new Date().toISOString();
  const totalUsers =
    typeof input.totalUsers === "number" && Number.isFinite(input.totalUsers) && input.totalUsers >= 0
      ? Math.round(input.totalUsers)
      : undefined;
  const activeUsers =
    typeof input.activeUsers === "number" && Number.isFinite(input.activeUsers) && input.activeUsers >= 0
      ? Math.round(input.activeUsers)
      : undefined;

  if (totalUsers !== undefined || activeUsers !== undefined) {
    org.kpiSnapshot = {
      ...org.kpiSnapshot,
      ...(totalUsers !== undefined ? { totalUsers } : {}),
      ...(activeUsers !== undefined ? { activeUsers } : {}),
      updatedAt: nowIso,
    };
  }

  const baseMetrics = Array.isArray(org.customMetrics)
    ? org.customMetrics
    : deriveOverviewData(org).customMetrics;
  const incoming: Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }> = [];

  if (Array.isArray(input.customMetrics)) {
    for (const item of input.customMetrics) {
      if (item && typeof item.label === "string" && (typeof item.value === "string" || typeof item.value === "number")) {
        incoming.push(item);
      }
    }
  }

  const hasBytes =
    typeof input.storageUsedBytes === "number" &&
    Number.isFinite(input.storageUsedBytes) &&
    input.storageUsedBytes >= 0;
  const hasFiles =
    typeof input.storageFiles === "number" &&
    Number.isFinite(input.storageFiles) &&
    input.storageFiles >= 0;
  if (hasBytes || hasFiles) {
    if (hasBytes) org.mediaStorage.usedBytes = input.storageUsedBytes as number;
    if (hasFiles) org.mediaStorage.totalFiles = input.storageFiles as number;
    const quota = org.mediaStorage.quotaBytes || 20 * 1024 * 1024 * 1024;
    const pct = quota > 0 ? Math.min(100, Math.round((org.mediaStorage.usedBytes / quota) * 100)) : 0;
    incoming.push({
      id: "kpi_media_cdn",
      label: "Media CDN",
      value: formatBytes(org.mediaStorage.usedBytes),
      sub: `${org.mediaStorage.totalFiles.toLocaleString()} files of ${formatBytes(quota)}`,
      detail: `${pct}% of reference storage tier used`,
      pct: Math.max(pct, org.mediaStorage.totalFiles > 0 ? 2 : 0),
      source,
    });
  }

  if (
    typeof input.totalProjects === "number" &&
    Number.isFinite(input.totalProjects) &&
    input.totalProjects >= 0
  ) {
    incoming.push({
      id: "kpi_projects",
      label: "Projects",
      value: Math.round(input.totalProjects).toLocaleString(),
      sub: `Created in ${org.workspace.name}`,
      detail: source === "mcp" ? "Synced via MCP" : "Synced via Push Ingest",
      source,
    });
  }

  if (incoming.length > 0) {
    org.customMetrics = mergeCustomMetrics(baseMetrics, incoming, source);
  }

  const updatedCount =
    incoming.length + (totalUsers !== undefined ? 1 : 0) + (activeUsers !== undefined ? 1 : 0);
  appendLog(
    org,
    "metrics",
    `POST /api/v1/ingest/metrics · ${updatedCount} KPI${updatedCount === 1 ? "" : "s"} updated`,
    {
      ...(totalUsers !== undefined ? { totalUsers } : {}),
      ...(activeUsers !== undefined ? { activeUsers } : {}),
      customMetricsCount: incoming.length,
    }
  );
  return {
    ...(totalUsers !== undefined ? { totalUsers } : {}),
    ...(activeUsers !== undefined ? { activeUsers } : {}),
    customMetrics: org.customMetrics || [],
  };
}

export function ingestServerPayment(
  org: OrgWorkspaceData,
  input: {
    reference?: string;
    amount: number;
    currency?: string;
    customerName: string;
    customerEmail: string;
    channel?: string;
    status?: string;
  }
): PaystackTransaction {
  const ref = input.reference?.trim() || `PAY_${Date.now().toString(36).toUpperCase()}`;
  const tx: PaystackTransaction = {
    id: ref,
    reference: ref,
    amount: Math.max(0, Number(input.amount) || 0),
    currency: input.currency || org.workspace.currency,
    status: input.status || "success",
    customerName: input.customerName.trim(),
    customerEmail: input.customerEmail.trim(),
    channel: input.channel?.trim() || "api",
    paidAt: new Date().toISOString(),
  };
  org.transactions = [tx, ...org.transactions];
  appendLog(org, "payments", `POST /api/v1/ingest/payments · ${ref} (${tx.currency} ${tx.amount})`, {
    reference: ref,
    amount: tx.amount,
    currency: tx.currency,
  });
  return tx;
}
