import {
  createMultiOrgSeed,
  deriveCampaignSegments,
  deriveFinanceData,
  deriveOverviewData,
  deriveTeamWithCounts,
  type MultiOrgStore,
  type OrgWorkspaceData,
} from "./demo-seed";
import type { IngestKind, SupportTicket, TaskPriority, PaystackTransaction } from "./types";
import { createId } from "./utils";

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
  }
) {
  if (typeof input.storageUsedBytes === "number" && input.storageUsedBytes >= 0) {
    org.mediaStorage.usedBytes = input.storageUsedBytes;
  }
  if (typeof input.storageFiles === "number" && input.storageFiles >= 0) {
    org.mediaStorage.totalFiles = input.storageFiles;
  }
  appendLog(org, "metrics", "POST /api/v1/ingest/metrics · snapshot updated", { ...input });
  return input;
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
