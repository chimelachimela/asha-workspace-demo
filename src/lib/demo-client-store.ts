"use client";

import {
  createBlankOrgData,
  createConnectorCatalog,
  createMultiOrgSeed,
  deriveCampaignSegments,
  deriveFinanceData,
  deriveOverviewData,
  deriveTeamWithCounts,
  generateDemoKey,
  mergeCustomMetrics,
  slugifyOrgName,
  type DemoState,
  type GitHubFeedItem,
  type MultiOrgStore,
  type OrgWorkspaceData,
} from "./demo-seed";
import {
  AGILE_DEPARTMENTS,
  type BudgetItem,
  type CampaignSegment,
  type ClientRecord,
  type ClientSegment,
  type ConnectorCategory,
  type ConnectorId,
  type CustomKpiMetric,
  type Department,
  type DocFolder,
  type EmailCampaign,
  type ExpenseItem,
  type IngestKind,
  type OrgConnector,
  type PaystackTransaction,
  type SupportTicket,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type TeamDocument,
  type TeamMember,
  type TechStackPreset,
  type TicketMessage,
  type TicketStatus,
  type UserRole,
  type WorkspaceConfig,
  type WorkspaceCurrency,
  type WorkReport,
} from "./types";
import { createId, formatBytes } from "./utils";

const STORAGE_KEY_V3 = "backdesk_demo_v3";
const STORAGE_KEY_V2 = "asha_workspace_demo_v2";
const STORAGE_KEY_V1 = "asha_workspace_demo_v1";
const CLOUD_ACTIVE_ORG_KEY = "backdesk_active_org_id";
export const DEMO_RESET_EVENT = "backdesk-demo-reset";
export const DEMO_UPDATED_EVENT = "backdesk-demo-updated";
export const CLOUD_SYNC_EVENT = "backdesk-cloud-sync";
export const OPEN_WORKSPACE_SETTINGS_EVENT = "backdesk-open-workspace-settings";

export type WorkspaceMode = "demo" | "cloud";
export type CloudSyncState = "idle" | "saving" | "saved" | "error";

let workspaceMode: WorkspaceMode = "demo";
let cloudStore: MultiOrgStore | null = null;
let cloudSyncState: CloudSyncState = "idle";
let syncTimer: number | null = null;
let pendingSyncOrg: OrgWorkspaceData | null = null;

function emitCloudSync(state: CloudSyncState) {
  cloudSyncState = state;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CLOUD_SYNC_EVENT, { detail: { state } }));
  }
}

export function getWorkspaceMode(): WorkspaceMode {
  return workspaceMode;
}

export function getCloudSyncState(): CloudSyncState {
  return cloudSyncState;
}

export function hydrateCloudWorkspace(orgs: OrgWorkspaceData[]): void {
  workspaceMode = "cloud";
  const remembered =
    typeof window !== "undefined" ? window.sessionStorage.getItem(CLOUD_ACTIVE_ORG_KEY) : null;
  const activeOrgId =
    orgs.find((o) => o.workspace.id === remembered)?.workspace.id ||
    orgs[0]?.workspace.id ||
    "";
  cloudStore = { activeOrgId, orgs };
  emitCloudSync("saved");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(DEMO_RESET_EVENT));
  }
}

export function clearCloudWorkspace(): void {
  if (syncTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(syncTimer);
    syncTimer = null;
  }
  pendingSyncOrg = null;
  workspaceMode = "demo";
  cloudStore = null;
  emitCloudSync("idle");
}

async function flushCloudSync(org: OrgWorkspaceData): Promise<void> {
  emitCloudSync("saving");
  try {
    const res = await fetch("/api/workspace/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ org }),
    });
    if (!res.ok) {
      emitCloudSync("error");
      return;
    }
    emitCloudSync("saved");
  } catch {
    emitCloudSync("error");
  }
}

export async function retryCloudSync(): Promise<void> {
  if (workspaceMode !== "cloud") return;
  const target = pendingSyncOrg || (cloudStore ? loadDemoState() : null);
  if (!target) return;
  await flushCloudSync(target);
}

function scheduleCloudSave(org: OrgWorkspaceData): void {
  if (typeof window === "undefined") return;
  pendingSyncOrg = org;
  emitCloudSync("saving");
  if (syncTimer !== null) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    const toSave = pendingSyncOrg;
    if (toSave) void flushCloudSync(toSave);
  }, 350);
}

export async function syncActiveOrgFromServer(orgId?: string): Promise<void> {
  if (workspaceMode !== "cloud") return;
  try {
    const res = await fetch("/api/workspace/state", { cache: "no-store" });
    if (!res.ok) return;
    const json = (await res.json()) as { mode?: WorkspaceMode; orgs?: OrgWorkspaceData[] };
    if (json.mode === "cloud" && Array.isArray(json.orgs)) {
      const targetId =
        orgId ||
        cloudStore?.activeOrgId ||
        json.orgs[0]?.workspace.id ||
        "";
      const activeOrgId = json.orgs.some((o) => o.workspace.id === targetId)
        ? targetId
        : json.orgs[0]?.workspace.id || "";
      cloudStore = { activeOrgId, orgs: json.orgs };
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(DEMO_UPDATED_EVENT));
      }
      emitCloudSync("saved");
    }
  } catch {
    emitCloudSync("error");
  }
}

function isValidOrgData(raw: unknown): raw is DemoState {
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

function normalizeOrg(raw: OrgWorkspaceData): OrgWorkspaceData {
  const name = raw.workspace?.name?.trim() || "Asha";
  const slug = raw.workspace?.slug?.trim() || slugifyOrgName(name);
  const workspace: WorkspaceConfig = {
    id: raw.workspace?.id || (slug === "asha" ? "org_asha" : `org_${slug}`),
    slug: slug === "asha" ? "asha-studio" : slug,
    name,
    tagline: raw.workspace?.tagline || "Product Operations",
    currency: raw.workspace?.currency || "NGN",
    stack: raw.workspace?.stack || "generic",
    ingestKey: raw.workspace?.ingestKey || "wk_demo_asha_studio_9f4e2a1b",
    webhookSecret: raw.workspace?.webhookSecret || "whsec_demo_asha_7c8d3f1e",
    logoDataUrl: raw.workspace?.logoDataUrl,
    logoAutoInvertDark: raw.workspace?.logoAutoInvertDark,
    departments:
      Array.isArray(raw.workspace?.departments) && raw.workspace.departments.length > 0
        ? raw.workspace.departments
        : [...AGILE_DEPARTMENTS],
    onboardingDismissed: Boolean(raw.workspace?.onboardingDismissed),
  };
  const connectors =
    Array.isArray(raw.connectors) && raw.connectors.length > 0
      ? raw.connectors
      : createConnectorCatalog(["github", "paystack", "figma", "resend"], new Date().toISOString());
  const ingestLog = Array.isArray(raw.ingestLog) ? raw.ingestLog : [];
  return { ...raw, workspace, connectors, ingestLog };
}

export function loadMultiOrgStore(): MultiOrgStore {
  if (workspaceMode === "cloud" && cloudStore && cloudStore.orgs.length > 0) {
    return cloudStore;
  }
  if (typeof window === "undefined") {
    return createMultiOrgSeed();
  }
  try {
    const v3 = window.localStorage.getItem(STORAGE_KEY_V3);
    if (v3) {
      const parsed = JSON.parse(v3) as Partial<MultiOrgStore>;
      if (parsed && Array.isArray(parsed.orgs) && parsed.orgs.length > 0) {
        const orgs = parsed.orgs.filter(isValidOrgData).map(normalizeOrg);
        if (orgs.length > 0) {
          const activeOrgId = orgs.some((o) => o.workspace.id === parsed.activeOrgId)
            ? (parsed.activeOrgId as string)
            : orgs[0].workspace.id;
          return { activeOrgId, orgs };
        }
      }
    }

    // Graceful migration from v2 storage key
    const v2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (v2) {
      const parsed = JSON.parse(v2) as Partial<MultiOrgStore>;
      if (parsed && Array.isArray(parsed.orgs) && parsed.orgs.length > 0) {
        const orgs = parsed.orgs.filter(isValidOrgData).map(normalizeOrg);
        if (orgs.length > 0) {
          const activeOrgId = orgs.some((o) => o.workspace.id === parsed.activeOrgId)
            ? (parsed.activeOrgId as string)
            : orgs[0].workspace.id;
          const migrated: MultiOrgStore = { activeOrgId, orgs };
          saveMultiOrgStore(migrated);
          return migrated;
        }
      }
    }

    // Graceful migration from v1 single-org storage
    const v1 = window.localStorage.getItem(STORAGE_KEY_V1);
    if (v1) {
      const parsedV1 = JSON.parse(v1) as unknown;
      if (isValidOrgData(parsedV1)) {
        const migrated = normalizeOrg(parsedV1);
        const seed = createMultiOrgSeed();
        const starter = seed.orgs.find((o) => o.workspace.id === "org_starter");
        const nextStore: MultiOrgStore = {
          activeOrgId: migrated.workspace.id,
          orgs: starter ? [migrated, starter] : [migrated],
        };
        saveMultiOrgStore(nextStore);
        return nextStore;
      }
    }
  } catch {
    // ignore corrupted localStorage
  }

  const fresh = createMultiOrgSeed();
  saveMultiOrgStore(fresh);
  return fresh;
}

export function saveMultiOrgStore(store: MultiOrgStore): void {
  if (typeof window === "undefined") return;
  if (workspaceMode === "cloud") {
    cloudStore = store;
    try {
      window.sessionStorage.setItem(CLOUD_ACTIVE_ORG_KEY, store.activeOrgId);
    } catch {
      // ignore sessionStorage errors
    }
    window.dispatchEvent(new CustomEvent(DEMO_UPDATED_EVENT));
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent(DEMO_UPDATED_EVENT));
  } catch {
    // ignore quota errors
  }
}

export function loadDemoState(): DemoState {
  const store = loadMultiOrgStore();
  return store.orgs.find((o) => o.workspace.id === store.activeOrgId) || store.orgs[0];
}

export function saveDemoState(state: DemoState): void {
  if (typeof window === "undefined") return;
  const store = loadMultiOrgStore();
  const idx = store.orgs.findIndex((o) => o.workspace.id === state.workspace.id);
  const orgs =
    idx >= 0
      ? store.orgs.map((o, i) => (i === idx ? state : o))
      : [...store.orgs, state];
  saveMultiOrgStore({
    activeOrgId: store.activeOrgId,
    orgs,
  });
  if (workspaceMode === "cloud") {
    scheduleCloudSave(state);
  }
}

export function resetDemoState(): DemoState {
  const fresh = createMultiOrgSeed();
  saveMultiOrgStore(fresh);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_RESET_EVENT));
  }
  return fresh.orgs[0];
}

export function switchActiveOrg(orgId: string): OrgWorkspaceData | null {
  const store = loadMultiOrgStore();
  const target = store.orgs.find((o) => o.workspace.id === orgId);
  if (!target) return null;
  saveMultiOrgStore({ ...store, activeOrgId: target.workspace.id });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_RESET_EVENT));
  }
  return target;
}

export function createOrganization(input: {
  name: string;
  tagline?: string;
  currency: WorkspaceCurrency;
  stack: TechStackPreset;
}): OrgWorkspaceData {
  const store = loadMultiOrgStore();
  const created = createBlankOrgData(input);
  saveMultiOrgStore({
    activeOrgId: created.workspace.id,
    orgs: [...store.orgs, created],
  });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_RESET_EVENT));
  }
  return created;
}

export async function createOrganizationAsync(input: {
  name: string;
  tagline?: string;
  currency: WorkspaceCurrency;
  stack: TechStackPreset;
}): Promise<{ org?: OrgWorkspaceData; error?: string }> {
  if (workspaceMode !== "cloud") {
    return { org: createOrganization(input) };
  }
  try {
    const res = await fetch("/api/workspace/orgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const json = (await res.json().catch(() => ({}))) as {
      org?: OrgWorkspaceData;
      error?: string;
    };
    if (!res.ok || !json.org) {
      return { error: json.error || "Could not create organization." };
    }
    const store = loadMultiOrgStore();
    saveMultiOrgStore({
      activeOrgId: json.org.workspace.id,
      orgs: [...store.orgs, json.org],
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(DEMO_RESET_EVENT));
    }
    return { org: json.org };
  } catch {
    return { error: "Network error while creating organization." };
  }
}

export function getWorkspaceDepartments(state?: OrgWorkspaceData): string[] {
  const s = state || loadDemoState();
  const list = s.workspace?.departments;
  if (Array.isArray(list) && list.length > 0) {
    return list;
  }
  return [...AGILE_DEPARTMENTS];
}

export function updateWorkspaceConfig(patch: Partial<WorkspaceConfig>): WorkspaceConfig {
  const state = loadDemoState();
  const next: WorkspaceConfig = {
    ...state.workspace,
    name: patch.name !== undefined ? patch.name.trim() || "Workspace" : state.workspace.name,
    tagline: patch.tagline !== undefined ? patch.tagline.trim() : state.workspace.tagline,
    currency: patch.currency ?? state.workspace.currency,
    stack: patch.stack ?? state.workspace.stack,
    logoDataUrl:
      patch.logoDataUrl !== undefined
        ? patch.logoDataUrl || undefined
        : state.workspace.logoDataUrl,
    logoAutoInvertDark:
      patch.logoAutoInvertDark !== undefined
        ? patch.logoAutoInvertDark
        : state.workspace.logoAutoInvertDark,
    departments:
      patch.departments !== undefined
        ? patch.departments.length > 0
          ? patch.departments
          : [...AGILE_DEPARTMENTS]
        : state.workspace.departments,
    onboardingDismissed:
      patch.onboardingDismissed !== undefined
        ? patch.onboardingDismissed
        : state.workspace.onboardingDismissed,
  };
  saveDemoState({ ...state, workspace: next });
  return next;
}

export function addWorkspaceDepartment(name: string): string[] {
  const state = loadDemoState();
  const clean = name.trim();
  const current = getWorkspaceDepartments(state);
  if (!clean || current.some((d) => d.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const next = [...current, clean];
  updateWorkspaceConfig({ departments: next });
  return next;
}

export function renameWorkspaceDepartment(oldName: string, newName: string): string[] {
  const state = loadDemoState();
  const clean = newName.trim();
  const current = getWorkspaceDepartments(state);
  if (
    !clean ||
    clean === oldName ||
    current.some((d) => d.toLowerCase() === clean.toLowerCase())
  ) {
    return current;
  }
  const nextDepartments = current.map((d) => (d === oldName ? clean : d));
  saveDemoState({
    ...state,
    workspace: { ...state.workspace, departments: nextDepartments },
    teamMembers: state.teamMembers.map((m) => ({
      ...m,
      department: m.department === oldName ? clean : m.department,
      secondaryDepartments: m.secondaryDepartments.map((d) => (d === oldName ? clean : d)),
    })),
    tasks: state.tasks.map((t) =>
      t.department === oldName ? { ...t, department: clean } : t
    ),
    documents: state.documents.map((doc) =>
      doc.folder === oldName ? { ...doc, folder: clean } : doc
    ),
  });
  return nextDepartments;
}

export function deleteWorkspaceDepartment(name: string): string[] {
  const state = loadDemoState();
  const current = getWorkspaceDepartments(state);
  if (current.length <= 1) return current;
  const nextDepartments = current.filter((d) => d !== name);
  if (nextDepartments.length === current.length) return current;
  const fallback = nextDepartments[0];
  saveDemoState({
    ...state,
    workspace: { ...state.workspace, departments: nextDepartments },
    teamMembers: state.teamMembers.map((m) => ({
      ...m,
      department: m.department === name ? fallback : m.department,
      secondaryDepartments: m.secondaryDepartments.filter((d) => d !== name),
    })),
    tasks: state.tasks.map((t) =>
      t.department === name ? { ...t, department: fallback } : t
    ),
    documents: state.documents.map((doc) =>
      doc.folder === name ? { ...doc, folder: fallback } : doc
    ),
  });
  return nextDepartments;
}

export function addCustomConnector(input: {
  name: string;
  category: ConnectorCategory;
  description?: string;
  authType: "api_key" | "embed";
  url?: string;
  apiKey?: string;
}): OrgConnector {
  const state = loadDemoState();
  const slug = slugifyOrgName(input.name).slice(0, 24) || "app";
  const id = `custom_${slug}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const connector: OrgConnector = {
    id,
    name: input.name.trim(),
    category: input.category,
    description:
      input.description?.trim() || "Custom API, webhook, or embed integration.",
    status: "connected",
    authType: input.authType,
    config: {
      customName: input.name.trim(),
      customCategory: input.category,
      customDescription:
        input.description?.trim() || "Custom API, webhook, or embed integration.",
      customAuthType: input.authType,
      ...(input.url?.trim() ? { url: input.url.trim() } : {}),
    },
    hasSecret: Boolean(input.apiKey?.trim()),
    secretHint: input.apiKey?.trim() ? "••••••••" : undefined,
    isCustom: true,
    lastSyncedAt: nowIso,
  };
  saveDemoState({ ...state, connectors: [...state.connectors, connector] });
  return connector;
}

export function removeCustomConnector(id: ConnectorId): void {
  const state = loadDemoState();
  saveDemoState({
    ...state,
    connectors: state.connectors.filter((c) => c.id !== id),
  });
}

export function rotateIngestKey(): string {
  const state = loadDemoState();
  const ingestKey = generateDemoKey("wk_demo");
  saveDemoState({
    ...state,
    workspace: { ...state.workspace, ingestKey },
  });
  return ingestKey;
}

export async function rotateIngestKeyAsync(): Promise<string | null> {
  if (workspaceMode !== "cloud") {
    return rotateIngestKey();
  }
  const state = loadDemoState();
  const res = await fetch("/api/workspace/rotate-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId: state.workspace.id }),
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { ingestKey?: string };
  if (!json.ingestKey) return null;
  if (cloudStore) {
    cloudStore = {
      ...cloudStore,
      orgs: cloudStore.orgs.map((o) =>
        o.workspace.id === state.workspace.id
          ? { ...o, workspace: { ...o.workspace, ingestKey: json.ingestKey as string } }
          : o
      ),
    };
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(DEMO_UPDATED_EVENT));
    }
  }
  return json.ingestKey;
}

export function updateConnector(
  id: ConnectorId,
  patch: Partial<Pick<OrgConnector, "status" | "config" | "lastSyncedAt">>
): void {
  const state = loadDemoState();
  const connectors = state.connectors.map((c) => {
    if (c.id !== id) return c;
    return {
      ...c,
      status: patch.status ?? c.status,
      config: patch.config ?? c.config,
      lastSyncedAt:
        patch.lastSyncedAt !== undefined
          ? patch.lastSyncedAt
          : patch.status === "connected"
            ? new Date().toISOString()
            : c.lastSyncedAt,
    };
  });
  saveDemoState({ ...state, connectors });
}

export function recordIngestResult(
  kind: IngestKind,
  payload: Record<string, unknown>,
  summary: string
): void {
  const state = loadDemoState();
  const now = new Date().toISOString();
  const next: OrgWorkspaceData = {
    ...state,
    ingestLog: [
      {
        id: createId("ing"),
        kind,
        status: "ok" as const,
        summary,
        payloadPreview: JSON.stringify(payload).slice(0, 140),
        receivedAt: now,
      },
      ...state.ingestLog,
    ].slice(0, 20),
  };

  if (kind === "events") {
    const path = String(payload.path || "/ping");
    const feature = String(payload.feature || "Test Event");
    const dur = Math.max(1, Number(payload.durationSeconds || 60));
    const idx = next.appPages.findIndex((p) => p.path === path);
    if (idx >= 0) {
      const prev = next.appPages[idx];
      const visits = prev.visits + 1;
      const avgSeconds = Math.round((prev.avgSeconds * prev.visits + dur) / visits);
      next.appPages = next.appPages.map((p, i) =>
        i === idx ? { ...prev, feature, visits, avgSeconds } : p
      );
    } else {
      next.appPages = [{ path, feature, visits: 1, avgSeconds: dur }, ...next.appPages];
    }
  } else if (kind === "tickets") {
    const ticket: SupportTicket = {
      id: createId("tkt"),
      ticketCode: `${state.workspace.slug.slice(0, 4).toUpperCase()}-${101 + state.tickets.length}`,
      customerName: String(payload.customerName || "Test Customer"),
      customerEmail: String(payload.customerEmail || "customer@example.studio"),
      subject: String(payload.subject || "Webhook test ticket"),
      channel: "api",
      status: "open",
      priority: (String(payload.priority || "medium") as TaskPriority),
      assigneeName: "Unassigned",
      messages: [
        {
          id: createId("msg"),
          sender: "customer",
          authorName: String(payload.customerName || "Test Customer"),
          body: String(payload.message || "Sent via Universal Push Ingest test ping."),
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    next.tickets = [ticket, ...next.tickets];
  } else if (kind === "metrics") {
    const totalUsers =
      typeof payload.totalUsers === "number" && Number.isFinite(payload.totalUsers) && payload.totalUsers >= 0
        ? Math.round(payload.totalUsers)
        : undefined;
    const activeUsers =
      typeof payload.activeUsers === "number" && Number.isFinite(payload.activeUsers) && payload.activeUsers >= 0
        ? Math.round(payload.activeUsers)
        : undefined;
    if (totalUsers !== undefined || activeUsers !== undefined) {
      next.kpiSnapshot = {
        ...next.kpiSnapshot,
        ...(totalUsers !== undefined ? { totalUsers } : {}),
        ...(activeUsers !== undefined ? { activeUsers } : {}),
        updatedAt: now,
      };
    }

    const baseMetrics = Array.isArray(next.customMetrics)
      ? next.customMetrics
      : deriveOverviewData(next).customMetrics;
    const incoming: Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }> = [];

    if (Array.isArray(payload.customMetrics)) {
      for (const item of payload.customMetrics) {
        if (item && typeof item === "object") {
          const rec = item as Partial<CustomKpiMetric> & { label?: unknown; value?: unknown };
          if (typeof rec.label === "string" && (typeof rec.value === "string" || typeof rec.value === "number")) {
            incoming.push({ ...rec, label: rec.label, value: rec.value });
          }
        }
      }
    }

    const bytes = Number(payload.storageUsedBytes);
    const files = Number(payload.storageFiles);
    const hasBytes = Number.isFinite(bytes) && bytes >= 0 && payload.storageUsedBytes !== undefined;
    const hasFiles = Number.isFinite(files) && files >= 0 && payload.storageFiles !== undefined;
    if (hasBytes || hasFiles) {
      next.mediaStorage = {
        ...next.mediaStorage,
        usedBytes: hasBytes ? bytes : next.mediaStorage.usedBytes,
        totalFiles: hasFiles ? files : next.mediaStorage.totalFiles,
      };
      const quota = next.mediaStorage.quotaBytes || 20 * 1024 * 1024 * 1024;
      const pct = quota > 0 ? Math.min(100, Math.round((next.mediaStorage.usedBytes / quota) * 100)) : 0;
      incoming.push({
        id: "kpi_media_cdn",
        label: "Media CDN",
        value: formatBytes(next.mediaStorage.usedBytes),
        sub: `${next.mediaStorage.totalFiles.toLocaleString()} files of ${formatBytes(quota)}`,
        detail: `${pct}% of reference storage tier used`,
        pct: Math.max(pct, next.mediaStorage.totalFiles > 0 ? 2 : 0),
        source: "ingest",
      });
    }

    if (typeof payload.totalProjects === "number" && Number.isFinite(payload.totalProjects) && payload.totalProjects >= 0) {
      incoming.push({
        id: "kpi_projects",
        label: "Projects",
        value: Math.round(payload.totalProjects).toLocaleString(),
        sub: `Created in ${state.workspace.name}`,
        detail: "Synced via Push Ingest",
        source: "ingest",
      });
    }

    if (incoming.length > 0) {
      next.customMetrics = mergeCustomMetrics(baseMetrics, incoming, "ingest");
    }
  } else if (kind === "payments") {
    const ref = String(payload.reference || `PING_${Date.now().toString(36).toUpperCase()}`);
    const tx: PaystackTransaction = {
      id: ref,
      reference: ref,
      amount: Math.max(0, Number(payload.amount) || 0),
      currency: String(payload.currency || state.workspace.currency),
      status: String(payload.status || "success"),
      customerName: String(payload.customerName || "Test Buyer"),
      customerEmail: String(payload.customerEmail || "buyer@example.studio"),
      channel: String(payload.channel || "stripe"),
      paidAt: now,
    };
    next.transactions = [tx, ...next.transactions];
  }

  saveDemoState(next);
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

export function upsertCustomMetric(input: {
  id?: string;
  label: string;
  value: string;
  sub?: string;
  detail?: string;
  pct?: number;
  href?: string;
  source?: CustomKpiMetric["source"];
}): CustomKpiMetric[] {
  const state = loadDemoState();
  const baseMetrics = Array.isArray(state.customMetrics)
    ? state.customMetrics
    : deriveOverviewData(state).customMetrics;
  const nextMetrics = mergeCustomMetrics(baseMetrics, [input], input.source || "manual");
  saveDemoState({ ...state, customMetrics: nextMetrics });
  return nextMetrics;
}

export function deleteCustomMetric(id: string): CustomKpiMetric[] {
  const state = loadDemoState();
  const baseMetrics = Array.isArray(state.customMetrics)
    ? state.customMetrics
    : deriveOverviewData(state).customMetrics;
  const nextMetrics = baseMetrics.filter((m) => m.id !== id);
  saveDemoState({ ...state, customMetrics: nextMetrics });
  return nextMetrics;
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
  const code = `${state.workspace.slug.slice(0, 4).toUpperCase()}-${101 + state.tickets.length}`;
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
