import { decryptSecretJson, encryptSecretJson, generateSecureKey, hashPassword, maskSecret, verifyPassword } from "./crypto";
import { createBlankOrgData, createConnectorCatalog, deriveOverviewData, mergeCustomMetrics, slugifyOrgName, type OrgWorkspaceData } from "./demo-seed";
import type {
  ConnectorCategory,
  ConnectorId,
  ConnectorStatus,
  CustomKpiMetric,
  Department,
  IngestKind,
  IngestLogEntry,
  OrgConnector,
  PaystackTransaction,
  SupportTicket,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TechStackPreset,
  UserRole,
  WorkspaceConfig,
  WorkspaceCurrency,
} from "./types";
import { createId, formatBytes, normalizeRole } from "./utils";

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  created_at: string;
}

interface OrgRow {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  currency: string;
  stack: string;
  ingest_key: string;
  webhook_secret: string;
  logo_data_url: string | null;
  logo_auto_invert_dark: number;
  owner_user_id: string;
  state_json: string;
  created_at: string;
  updated_at: string;
  role?: string;
  department?: string;
  secondary_departments_json?: string;
}

interface ConnectorRow {
  org_id: string;
  connector_id: string;
  status: string;
  public_config_json: string;
  secret_encrypted: string | null;
  secret_hint: string | null;
  last_synced_at: string | null;
  updated_at: string;
}

interface IngestRow {
  id: string;
  org_id: string;
  kind: string;
  status: string;
  summary: string;
  payload_json: string;
  received_at: string;
}

const VALID_CURRENCIES = new Set<WorkspaceCurrency>(["NGN", "USD", "GBP", "EUR"]);
const VALID_STACKS = new Set<TechStackPreset>([
  "nextjs",
  "react-vite",
  "node-express",
  "python-fastapi",
  "generic",
]);
const VALID_CONNECTORS = new Set<string>([
  "github",
  "linear",
  "stripe",
  "paystack",
  "figma",
  "resend",
]);

const CUSTOM_CONNECTOR_RE = /^custom_[a-z0-9_-]{2,48}$/;

function isValidConnectorId(id: string): boolean {
  return VALID_CONNECTORS.has(id) || CUSTOM_CONNECTOR_RE.test(id);
}

function normalizeCurrency(v: string | undefined): WorkspaceCurrency {
  const upper = (v || "USD").toUpperCase() as WorkspaceCurrency;
  return VALID_CURRENCIES.has(upper) ? upper : "USD";
}

function normalizeStack(v: string | undefined): TechStackPreset {
  const clean = (v || "generic") as TechStackPreset;
  return VALID_STACKS.has(clean) ? clean : "generic";
}

function parseJsonObject(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function mergeConnectors(rows: ConnectorRow[]): OrgConnector[] {
  const catalog = createConnectorCatalog([], new Date().toISOString());
  const byId = new Map(rows.map((r) => [r.connector_id, r]));

  const nativeMerged: OrgConnector[] = catalog.map((base) => {
    const row = byId.get(base.id);
    if (!row) {
      return {
        ...base,
        status: "not_connected",
        config: {},
        hasSecret: false,
        secretHint: undefined,
      };
    }
    return {
      ...base,
      status: (row.status as ConnectorStatus) || "not_connected",
      config: parseJsonObject(row.public_config_json),
      hasSecret: Boolean(row.secret_encrypted),
      secretHint: row.secret_hint || undefined,
      lastSyncedAt: row.last_synced_at || undefined,
    };
  });

  const customMerged: OrgConnector[] = rows
    .filter((r) => !VALID_CONNECTORS.has(r.connector_id) && CUSTOM_CONNECTOR_RE.test(r.connector_id))
    .map((row) => {
      const cfg = parseJsonObject(row.public_config_json);
      return {
        id: row.connector_id,
        name: cfg.customName || "Custom Connection",
        category: (cfg.customCategory as ConnectorCategory) || "Custom",
        description: cfg.customDescription || "Custom API, webhook, or embed integration.",
        status: (row.status as ConnectorStatus) || "connected",
        authType:
          cfg.customAuthType === "embed" || cfg.customAuthType === "oauth"
            ? cfg.customAuthType
            : "api_key",
        config: cfg,
        hasSecret: Boolean(row.secret_encrypted),
        secretHint: row.secret_hint || undefined,
        isCustom: true,
        lastSyncedAt: row.last_synced_at || undefined,
      };
    });

  return [...nativeMerged, ...customMerged];
}

function mapIngestRows(rows: IngestRow[]): IngestLogEntry[] {
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as IngestKind,
    status: r.status === "error" ? "error" : "ok",
    summary: r.summary,
    payloadPreview: r.payload_json.slice(0, 140),
    receivedAt: r.received_at,
  }));
}

function hydrateOrgRow(
  row: OrgRow,
  connectorRows: ConnectorRow[],
  ingestRows: IngestRow[]
): OrgWorkspaceData {
  let parsed: OrgWorkspaceData;
  try {
    parsed = JSON.parse(row.state_json) as OrgWorkspaceData;
  } catch {
    parsed = createBlankOrgData({
      id: row.id,
      name: row.name,
      tagline: row.tagline,
      currency: normalizeCurrency(row.currency),
      stack: normalizeStack(row.stack),
    });
  }

  const workspace: WorkspaceConfig = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    currency: normalizeCurrency(row.currency),
    stack: normalizeStack(row.stack),
    ingestKey: row.ingest_key,
    webhookSecret: row.webhook_secret,
    logoDataUrl: row.logo_data_url || undefined,
    logoAutoInvertDark: row.logo_auto_invert_dark !== 0,
    departments: Array.isArray(parsed.workspace?.departments)
      ? parsed.workspace.departments
      : undefined,
    onboardingDismissed: Boolean(parsed.workspace?.onboardingDismissed),
  };

  return {
    ...parsed,
    workspace,
    connectors: mergeConnectors(connectorRows),
    ingestLog: mapIngestRows(ingestRows),
  };
}

async function ensureUniqueSlug(db: D1Database, rawName: string): Promise<string> {
  const base = slugifyOrgName(rawName) || "workspace";
  const existing = await db
    .prepare("SELECT id FROM organizations WHERE slug = ?")
    .bind(base)
    .first<{ id: string }>();
  if (!existing) return base;
  const suffix = generateSecureKey("s").slice(-4);
  return `${base}-${suffix}`;
}

export interface AuthMemberResult {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: Department;
  secondaryDepartments: Department[];
}

export async function getUserWithPrimaryMembership(
  db: D1Database,
  userId: string
): Promise<AuthMemberResult | null> {
  const user = await db
    .prepare("SELECT id, email, full_name FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string; email: string; full_name: string }>();
  if (!user) return null;

  const mem = await db
    .prepare(
      "SELECT role, department, secondary_departments_json FROM org_memberships WHERE user_id = ? LIMIT 1"
    )
    .bind(userId)
    .first<{ role: string; department: string; secondary_departments_json: string }>();

  let secondaryDepartments: Department[] = [];
  if (mem?.secondary_departments_json) {
    try {
      const parsed = JSON.parse(mem.secondary_departments_json) as unknown;
      if (Array.isArray(parsed)) {
        secondaryDepartments = parsed.filter((d): d is Department => typeof d === "string");
      }
    } catch {
      secondaryDepartments = [];
    }
  }

  return {
    userId: user.id,
    email: user.email,
    fullName: user.full_name,
    role: normalizeRole(mem?.role || "founder"),
    department: (mem?.department || "Executive") as Department,
    secondaryDepartments,
  };
}

export async function createUserWithOrg(
  db: D1Database,
  input: {
    fullName: string;
    email: string;
    password: string;
    orgName: string;
    tagline?: string;
    currency?: WorkspaceCurrency;
    stack?: TechStackPreset;
  }
): Promise<{ user: AuthMemberResult; org: OrgWorkspaceData } | { error: string; status: number }> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const orgName = input.orgName.trim() || `${fullName.split(" ")[0]}'s Product`;
  const currency = normalizeCurrency(input.currency);
  const stack = normalizeStack(input.stack);

  const existing = await db
    .prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();
  if (existing) {
    return { error: "An account with this email already exists. Try signing in instead.", status: 409 };
  }

  const dayStartIso = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
  const [dailyCountRow, totalCountRow] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE created_at >= ?")
      .bind(dayStartIso)
      .first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) as cnt FROM users").first<{ cnt: number }>(),
  ]);
  if ((dailyCountRow?.cnt ?? 0) >= MAX_DAILY_GLOBAL_SIGNUPS) {
    return {
      error:
        "Daily free signup limit reached on this hosted instance. Try the 1-click Demo Workspace or self-host Backdesk free on your own Cloudflare account.",
      status: 429,
    };
  }
  if ((totalCountRow?.cnt ?? 0) >= MAX_TOTAL_HOSTED_USERS) {
    return {
      error:
        "This free hosted showcase is currently at capacity. Self-host Backdesk free on your own Cloudflare account or try the Demo Workspace.",
      status: 429,
    };
  }

  const userId = `usr_${generateSecureKey("u").slice(-16)}`;
  const orgId = `org_${generateSecureKey("o").slice(-16)}`;
  const slug = await ensureUniqueSlug(db, orgName);
  const ingestKey = generateSecureKey("wk_live");
  const webhookSecret = generateSecureKey("whsec");
  const nowIso = new Date().toISOString();
  const passwordHash = await hashPassword(input.password);

  const blank = createBlankOrgData({
    id: orgId,
    name: orgName,
    tagline: input.tagline?.trim() || "Product Operations",
    currency,
    stack,
    founderName: fullName,
    founderEmail: email,
  });
  blank.workspace.slug = slug;
  blank.workspace.ingestKey = ingestKey;
  blank.workspace.webhookSecret = webhookSecret;

  const catalog = createConnectorCatalog([], nowIso);
  const stmts = [
    db
      .prepare(
        "INSERT INTO users (id, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .bind(userId, email, fullName, passwordHash, nowIso),
    db
      .prepare(
        `INSERT INTO organizations (
          id, slug, name, tagline, currency, stack, ingest_key, webhook_secret,
          logo_data_url, logo_auto_invert_dark, owner_user_id, state_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, ?, ?)`
      )
      .bind(
        orgId,
        slug,
        orgName,
        blank.workspace.tagline,
        currency,
        stack,
        ingestKey,
        webhookSecret,
        userId,
        JSON.stringify(blank),
        nowIso,
        nowIso
      ),
    db
      .prepare(
        `INSERT INTO org_memberships (org_id, user_id, role, department, secondary_departments_json)
         VALUES (?, ?, 'founder', 'Executive', '["Product","Engineering"]')`
      )
      .bind(orgId, userId),
    ...catalog.map((c) =>
      db
        .prepare(
          `INSERT INTO org_connectors (org_id, connector_id, status, public_config_json, secret_encrypted, secret_hint, last_synced_at, updated_at)
           VALUES (?, ?, 'not_connected', '{}', NULL, NULL, NULL, ?)`
        )
        .bind(orgId, c.id, nowIso)
    ),
  ];

  await db.batch(stmts);

  return {
    user: {
      userId,
      email,
      fullName,
      role: "founder",
      department: "Executive",
      secondaryDepartments: ["Product", "Engineering"],
    },
    org: {
      ...blank,
      connectors: catalog.map((c) => ({ ...c, status: "not_connected", config: {}, hasSecret: false })),
      ingestLog: [],
    },
  };
}

export async function authenticateUser(
  db: D1Database,
  emailInput: string,
  password: string
): Promise<AuthMemberResult | null> {
  const email = emailInput.trim().toLowerCase();
  const user = await db
    .prepare("SELECT id, email, full_name, password_hash FROM users WHERE email = ?")
    .bind(email)
    .first<UserRow>();
  if (!user) return null;

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) return null;

  return getUserWithPrimaryMembership(db, user.id);
}

export async function getUserOrgs(db: D1Database, userId: string): Promise<OrgWorkspaceData[]> {
  const { results: orgRows } = await db
    .prepare(
      `SELECT o.*, m.role, m.department, m.secondary_departments_json
       FROM organizations o
       INNER JOIN org_memberships m ON m.org_id = o.id
       WHERE m.user_id = ?
       ORDER BY o.created_at ASC`
    )
    .bind(userId)
    .all<OrgRow>();

  if (!orgRows || orgRows.length === 0) return [];

  const orgs: OrgWorkspaceData[] = [];
  for (const row of orgRows) {
    const [{ results: connectorRows }, { results: ingestRows }] = await Promise.all([
      db
        .prepare("SELECT * FROM org_connectors WHERE org_id = ?")
        .bind(row.id)
        .all<ConnectorRow>(),
      db
        .prepare(
          "SELECT * FROM ingest_events WHERE org_id = ? AND kind != 'mcp_read' ORDER BY received_at DESC LIMIT 20"
        )
        .bind(row.id)
        .all<IngestRow>(),
    ]);
    orgs.push(hydrateOrgRow(row, connectorRows || [], ingestRows || []));
  }

  return orgs;
}

export async function createUserOrg(
  db: D1Database,
  userId: string,
  input: {
    name: string;
    tagline?: string;
    currency?: WorkspaceCurrency;
    stack?: TechStackPreset;
  }
): Promise<OrgWorkspaceData | { error: string; status: number }> {
  const countRow = await db
    .prepare("SELECT COUNT(*) as cnt FROM organizations WHERE owner_user_id = ?")
    .bind(userId)
    .first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) >= MAX_ORGS_PER_USER) {
    return {
      error:
        "Free tier includes up to 3 workspaces per account. Self-host Backdesk free on your own Cloudflare account for unlimited workspaces.",
      status: 429,
    };
  }

  const user = await db
    .prepare("SELECT email, full_name FROM users WHERE id = ?")
    .bind(userId)
    .first<{ email: string; full_name: string }>();

  const orgName = input.name.trim() || "New Product";
  const orgId = `org_${generateSecureKey("o").slice(-16)}`;
  const slug = await ensureUniqueSlug(db, orgName);
  const currency = normalizeCurrency(input.currency);
  const stack = normalizeStack(input.stack);
  const ingestKey = generateSecureKey("wk_live");
  const webhookSecret = generateSecureKey("whsec");
  const nowIso = new Date().toISOString();

  const blank = createBlankOrgData({
    id: orgId,
    name: orgName,
    tagline: input.tagline?.trim() || "Product Operations",
    currency,
    stack,
    founderName: user?.full_name || "Founder",
    founderEmail: user?.email || `founder@${slug}.studio`,
  });
  blank.workspace.slug = slug;
  blank.workspace.ingestKey = ingestKey;
  blank.workspace.webhookSecret = webhookSecret;

  const catalog = createConnectorCatalog([], nowIso);
  await db.batch([
    db
      .prepare(
        `INSERT INTO organizations (
          id, slug, name, tagline, currency, stack, ingest_key, webhook_secret,
          logo_data_url, logo_auto_invert_dark, owner_user_id, state_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, ?, ?)`
      )
      .bind(
        orgId,
        slug,
        orgName,
        blank.workspace.tagline,
        currency,
        stack,
        ingestKey,
        webhookSecret,
        userId,
        JSON.stringify(blank),
        nowIso,
        nowIso
      ),
    db
      .prepare(
        `INSERT INTO org_memberships (org_id, user_id, role, department, secondary_departments_json)
         VALUES (?, ?, 'founder', 'Executive', '["Product","Engineering"]')`
      )
      .bind(orgId, userId),
    ...catalog.map((c) =>
      db
        .prepare(
          `INSERT INTO org_connectors (org_id, connector_id, status, public_config_json, secret_encrypted, secret_hint, last_synced_at, updated_at)
           VALUES (?, ?, 'not_connected', '{}', NULL, NULL, NULL, ?)`
        )
        .bind(orgId, c.id, nowIso)
    ),
  ]);

  return {
    ...blank,
    connectors: catalog.map((c) => ({ ...c, status: "not_connected", config: {}, hasSecret: false })),
    ingestLog: [],
  };
}

export async function verifyOrgMembership(
  db: D1Database,
  userId: string,
  orgId: string
): Promise<boolean> {
  const row = await db
    .prepare("SELECT org_id FROM org_memberships WHERE org_id = ? AND user_id = ?")
    .bind(orgId, userId)
    .first<{ org_id: string }>();
  return Boolean(row);
}

export async function saveUserOrgState(
  db: D1Database,
  userId: string,
  org: OrgWorkspaceData
): Promise<{ ok: boolean; updatedAt?: string }> {
  const orgId = org?.workspace?.id;
  if (!orgId) return { ok: false };

  const allowed = await verifyOrgMembership(db, userId, orgId);
  if (!allowed) return { ok: false };

  const existing = await db
    .prepare("SELECT ingest_key, webhook_secret, slug FROM organizations WHERE id = ?")
    .bind(orgId)
    .first<{ ingest_key: string; webhook_secret: string; slug: string }>();
  if (!existing) return { ok: false };

  const nowIso = new Date().toISOString();
  const safeName = org.workspace.name.trim() || "Workspace";
  const safeTagline = org.workspace.tagline?.trim() || "";
  const safeCurrency = normalizeCurrency(org.workspace.currency);
  const safeStack = normalizeStack(org.workspace.stack);
  const logoDataUrl = org.workspace.logoDataUrl || null;
  const logoAutoInvertDark = org.workspace.logoAutoInvertDark !== false ? 1 : 0;

  // Never let client-supplied state overwrite server-managed ingest key, webhook secret, or connector secrets
  const sanitizedState: OrgWorkspaceData = {
    ...org,
    workspace: {
      ...org.workspace,
      id: orgId,
      slug: existing.slug,
      name: safeName,
      tagline: safeTagline,
      currency: safeCurrency,
      stack: safeStack,
      ingestKey: existing.ingest_key,
      webhookSecret: existing.webhook_secret,
      logoDataUrl: logoDataUrl || undefined,
      logoAutoInvertDark: logoAutoInvertDark === 1,
    },
    connectors: [],
    ingestLog: [],
  };

  await db
    .prepare(
      `UPDATE organizations
       SET name = ?, tagline = ?, currency = ?, stack = ?,
           logo_data_url = ?, logo_auto_invert_dark = ?, state_json = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      safeName,
      safeTagline,
      safeCurrency,
      safeStack,
      logoDataUrl,
      logoAutoInvertDark,
      JSON.stringify(sanitizedState),
      nowIso,
      orgId
    )
    .run();

  return { ok: true, updatedAt: nowIso };
}

export async function rotateUserOrgIngestKey(
  db: D1Database,
  userId: string,
  orgId: string
): Promise<string | null> {
  const allowed = await verifyOrgMembership(db, userId, orgId);
  if (!allowed) return null;

  const row = await db
    .prepare("SELECT state_json FROM organizations WHERE id = ?")
    .bind(orgId)
    .first<{ state_json: string }>();
  if (!row) return null;

  const newKey = generateSecureKey("wk_live");
  const nowIso = new Date().toISOString();

  let updatedStateJson = row.state_json;
  try {
    const parsed = JSON.parse(row.state_json) as OrgWorkspaceData;
    parsed.workspace.ingestKey = newKey;
    updatedStateJson = JSON.stringify(parsed);
  } catch {
    // keep raw JSON if unparseable
  }

  await db
    .prepare(
      "UPDATE organizations SET ingest_key = ?, state_json = ?, updated_at = ? WHERE id = ?"
    )
    .bind(newKey, updatedStateJson, nowIso, orgId)
    .run();

  return newKey;
}

export async function getDecryptedConnectorConfig(
  db: D1Database,
  orgId: string,
  connectorId: ConnectorId,
  encryptionKey: string
): Promise<{
  status: ConnectorStatus;
  publicConfig: Record<string, string>;
  secrets: Record<string, string>;
  secretHint: string | null;
}> {
  const row = await db
    .prepare("SELECT * FROM org_connectors WHERE org_id = ? AND connector_id = ?")
    .bind(orgId, connectorId)
    .first<ConnectorRow>();
  if (!row) {
    return { status: "not_connected", publicConfig: {}, secrets: {}, secretHint: null };
  }
  const secrets = await decryptSecretJson(row.secret_encrypted, encryptionKey);
  return {
    status: (row.status as ConnectorStatus) || "not_connected",
    publicConfig: parseJsonObject(row.public_config_json),
    secrets,
    secretHint: row.secret_hint,
  };
}

export async function saveOrgConnector(
  db: D1Database,
  userId: string,
  orgId: string,
  connectorId: ConnectorId,
  params: {
    publicConfig: Record<string, string>;
    secretValues: Record<string, string>;
    status: ConnectorStatus;
    lastSyncedAt?: string;
    encryptionKey: string;
  }
): Promise<OrgConnector | null> {
  if (!isValidConnectorId(connectorId)) return null;
  const allowed = await verifyOrgMembership(db, userId, orgId);
  if (!allowed) return null;

  const existing = await db
    .prepare("SELECT * FROM org_connectors WHERE org_id = ? AND connector_id = ?")
    .bind(orgId, connectorId)
    .first<ConnectorRow>();

  const existingSecrets = await decryptSecretJson(existing?.secret_encrypted, params.encryptionKey);
  const mergedSecrets: Record<string, string> = { ...existingSecrets };
  let firstNewSecret = "";
  for (const [k, v] of Object.entries(params.secretValues)) {
    const clean = v.trim();
    if (clean) {
      mergedSecrets[k] = clean;
      if (!firstNewSecret) firstNewSecret = clean;
    }
  }

  const hasAnySecret = Object.values(mergedSecrets).some((v) => v.trim().length > 0);
  const secretEncrypted = hasAnySecret
    ? await encryptSecretJson(mergedSecrets, params.encryptionKey)
    : existing?.secret_encrypted ?? null;
  const secretHint = firstNewSecret
    ? maskSecret(firstNewSecret)
    : existing?.secret_hint ?? null;

  const nowIso = new Date().toISOString();
  const syncedAt = params.lastSyncedAt ?? nowIso;

  await db
    .prepare(
      `INSERT INTO org_connectors (org_id, connector_id, status, public_config_json, secret_encrypted, secret_hint, last_synced_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(org_id, connector_id) DO UPDATE SET
         status = excluded.status,
         public_config_json = excluded.public_config_json,
         secret_encrypted = excluded.secret_encrypted,
         secret_hint = excluded.secret_hint,
         last_synced_at = excluded.last_synced_at,
         updated_at = excluded.updated_at`
    )
    .bind(
      orgId,
      connectorId,
      params.status,
      JSON.stringify(params.publicConfig),
      secretEncrypted,
      secretHint,
      syncedAt,
      nowIso
    )
    .run();

  const nativeBase = createConnectorCatalog([], nowIso).find((c) => c.id === connectorId);
  if (nativeBase) {
    return {
      ...nativeBase,
      status: params.status,
      config: params.publicConfig,
      hasSecret: Boolean(secretEncrypted),
      secretHint: secretHint || undefined,
      lastSyncedAt: syncedAt,
    };
  }

  return {
    id: connectorId,
    name: params.publicConfig.customName || "Custom Connection",
    category: (params.publicConfig.customCategory as ConnectorCategory) || "Custom",
    description:
      params.publicConfig.customDescription || "Custom API, webhook, or embed integration.",
    status: params.status,
    authType:
      params.publicConfig.customAuthType === "embed" ||
      params.publicConfig.customAuthType === "oauth"
        ? params.publicConfig.customAuthType
        : "api_key",
    config: params.publicConfig,
    hasSecret: Boolean(secretEncrypted),
    secretHint: secretHint || undefined,
    isCustom: true,
    lastSyncedAt: syncedAt,
  };
}

export async function disconnectOrgConnector(
  db: D1Database,
  userId: string,
  orgId: string,
  connectorId: ConnectorId
): Promise<OrgConnector | null> {
  if (!isValidConnectorId(connectorId)) return null;
  const allowed = await verifyOrgMembership(db, userId, orgId);
  if (!allowed) return null;

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO org_connectors (org_id, connector_id, status, public_config_json, secret_encrypted, secret_hint, last_synced_at, updated_at)
       VALUES (?, ?, 'not_connected', '{}', NULL, NULL, NULL, ?)
       ON CONFLICT(org_id, connector_id) DO UPDATE SET
         status = 'not_connected',
         public_config_json = '{}',
         secret_encrypted = NULL,
         secret_hint = NULL,
         last_synced_at = NULL,
         updated_at = excluded.updated_at`
    )
    .bind(orgId, connectorId, nowIso)
    .run();

  const nativeBase = createConnectorCatalog([], nowIso).find((c) => c.id === connectorId);
  if (!nativeBase) {
    return {
      id: connectorId,
      name: "Custom Connection",
      category: "Custom",
      description: "Custom API, webhook, or embed integration.",
      status: "not_connected",
      authType: "api_key",
      config: {},
      isCustom: true,
    };
  }
  return {
    ...nativeBase,
    status: "not_connected",
    config: {},
    hasSecret: false,
    secretHint: undefined,
    lastSyncedAt: undefined,
  };
}

export async function deleteOrgConnector(
  db: D1Database,
  userId: string,
  orgId: string,
  connectorId: ConnectorId
): Promise<boolean> {
  if (!CUSTOM_CONNECTOR_RE.test(connectorId)) return false;
  const allowed = await verifyOrgMembership(db, userId, orgId);
  if (!allowed) return false;
  await db
    .prepare("DELETE FROM org_connectors WHERE org_id = ? AND connector_id = ?")
    .bind(orgId, connectorId)
    .run();
  return true;
}

export async function findD1OrgByIngestKey(
  db: D1Database,
  ingestKey: string
): Promise<OrgWorkspaceData | null> {
  const row = await db
    .prepare("SELECT * FROM organizations WHERE ingest_key = ?")
    .bind(ingestKey)
    .first<OrgRow>();
  if (!row) return null;

  const [{ results: connectorRows }, { results: ingestRows }] = await Promise.all([
    db.prepare("SELECT * FROM org_connectors WHERE org_id = ?").bind(row.id).all<ConnectorRow>(),
    db
      .prepare("SELECT * FROM ingest_events WHERE org_id = ? AND kind != 'mcp_read' ORDER BY received_at DESC LIMIT 20")
      .bind(row.id)
      .all<IngestRow>(),
  ]);

  return hydrateOrgRow(row, connectorRows || [], ingestRows || []);
}

export async function findD1OrgBySlug(
  db: D1Database,
  slug: string
): Promise<OrgWorkspaceData | null> {
  const clean = slug.trim().toLowerCase();
  const row = await db
    .prepare("SELECT * FROM organizations WHERE slug = ?")
    .bind(clean)
    .first<OrgRow>();
  if (!row) return null;

  const [{ results: connectorRows }, { results: ingestRows }] = await Promise.all([
    db.prepare("SELECT * FROM org_connectors WHERE org_id = ?").bind(row.id).all<ConnectorRow>(),
    db
      .prepare("SELECT * FROM ingest_events WHERE org_id = ? AND kind != 'mcp_read' ORDER BY received_at DESC LIMIT 20")
      .bind(row.id)
      .all<IngestRow>(),
  ]);

  return hydrateOrgRow(row, connectorRows || [], ingestRows || []);
}

export const MAX_DAILY_INGEST_PER_ORG = 500;
export const MAX_DAILY_MCP_READS_PER_ORG = 300;
export const MAX_ORGS_PER_USER = 3;
export const MAX_DAILY_GLOBAL_SIGNUPS = 25;
export const MAX_TOTAL_HOSTED_USERS = 250;

export async function checkAndRecordD1McpRead(
  db: D1Database,
  orgId: string,
  toolName: string
): Promise<{ ok: true } | { rateLimited: true; limit: number }> {
  const dayStartIso = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
  const countRow = await db
    .prepare(
      "SELECT COUNT(*) as cnt FROM ingest_events WHERE org_id = ? AND kind = 'mcp_read' AND received_at >= ?"
    )
    .bind(orgId, dayStartIso)
    .first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) >= MAX_DAILY_MCP_READS_PER_ORG) {
    return { rateLimited: true, limit: MAX_DAILY_MCP_READS_PER_ORG };
  }

  const nowIso = new Date().toISOString();
  const eventId = `mcpr_${generateSecureKey("r").slice(-16)}`;
  await db
    .prepare(
      "INSERT INTO ingest_events (id, org_id, kind, status, summary, payload_json, received_at) VALUES (?, ?, 'mcp_read', 'ok', ?, '{}', ?)"
    )
    .bind(eventId, orgId, `MCP ${toolName}`.slice(0, 120), nowIso)
    .run();

  return { ok: true };
}

export async function applyD1Ingest(
  db: D1Database,
  orgId: string,
  kind: IngestKind,
  payload: Record<string, unknown>
): Promise<{ summary: string; data: unknown } | { rateLimited: true; limit: number } | null> {
  const row = await db
    .prepare("SELECT * FROM organizations WHERE id = ?")
    .bind(orgId)
    .first<OrgRow>();
  if (!row) return null;

  const dayStartIso = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
  const countRow = await db
    .prepare("SELECT COUNT(*) as cnt FROM ingest_events WHERE org_id = ? AND kind != 'mcp_read' AND received_at >= ?")
    .bind(orgId, dayStartIso)
    .first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) >= MAX_DAILY_INGEST_PER_ORG) {
    return { rateLimited: true, limit: MAX_DAILY_INGEST_PER_ORG };
  }

  let state: OrgWorkspaceData;
  try {
    state = JSON.parse(row.state_json) as OrgWorkspaceData;
  } catch {
    state = createBlankOrgData({
      id: row.id,
      name: row.name,
      tagline: row.tagline,
      currency: normalizeCurrency(row.currency),
      stack: normalizeStack(row.stack),
    });
  }

  const nowIso = new Date().toISOString();
  let summary = `POST /api/v1/ingest/${kind}`;
  let data: unknown = payload;

  if (kind === "events") {
    const path = String(payload.path || "/").trim() || "/";
    const feature = String(payload.feature || path).trim() || path;
    const dur = Math.max(0, Math.round(Number(payload.durationSeconds || 0)));
    const idx = state.appPages.findIndex((p) => p.path === path);
    if (idx >= 0) {
      const prev = state.appPages[idx];
      const visits = prev.visits + 1;
      const avgSeconds =
        dur > 0 ? Math.round((prev.avgSeconds * prev.visits + dur) / visits) : prev.avgSeconds;
      state.appPages[idx] = { ...prev, feature, visits, avgSeconds };
    } else {
      state.appPages = [{ path, feature, visits: 1, avgSeconds: dur || 45 }, ...state.appPages];
    }
    summary = `POST /api/v1/ingest/events · ${path} (${dur || 45}s)`;
    data = { path, feature, durationSeconds: dur || 45 };
  } else if (kind === "tickets") {
    const ticket: SupportTicket = {
      id: createId("tkt"),
      ticketCode: `${row.slug.slice(0, 4).toUpperCase()}-${101 + state.tickets.length}`,
      customerName: String(payload.customerName || "Customer").trim(),
      customerEmail: String(payload.customerEmail || "customer@example.com").trim(),
      subject: String(payload.subject || "Support request").trim(),
      channel: (String(payload.channel || "api") as SupportTicket["channel"]),
      status: "open",
      priority: (String(payload.priority || "medium") as TaskPriority),
      assigneeName: "Unassigned",
      messages: [
        {
          id: createId("msg"),
          sender: "customer",
          authorName: String(payload.customerName || "Customer").trim(),
          body: String(payload.message || "").trim(),
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.tickets = [ticket, ...state.tickets];
    summary = `POST /api/v1/ingest/tickets · ${ticket.ticketCode}`;
    data = ticket;
  } else if (kind === "metrics") {
    const source: NonNullable<CustomKpiMetric["source"]> =
      payload._source === "mcp" ? "mcp" : "ingest";
    const totalUsers =
      typeof payload.totalUsers === "number" && Number.isFinite(payload.totalUsers) && payload.totalUsers >= 0
        ? Math.round(payload.totalUsers)
        : undefined;
    const activeUsers =
      typeof payload.activeUsers === "number" && Number.isFinite(payload.activeUsers) && payload.activeUsers >= 0
        ? Math.round(payload.activeUsers)
        : undefined;
    if (totalUsers !== undefined || activeUsers !== undefined) {
      state.kpiSnapshot = {
        ...state.kpiSnapshot,
        ...(totalUsers !== undefined ? { totalUsers } : {}),
        ...(activeUsers !== undefined ? { activeUsers } : {}),
        updatedAt: nowIso,
      };
    }

    const baseMetrics = Array.isArray(state.customMetrics)
      ? state.customMetrics
      : deriveOverviewData(state).customMetrics;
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

    const hasBytes =
      typeof payload.storageUsedBytes === "number" &&
      Number.isFinite(payload.storageUsedBytes) &&
      payload.storageUsedBytes >= 0;
    const hasFiles =
      typeof payload.storageFiles === "number" &&
      Number.isFinite(payload.storageFiles) &&
      payload.storageFiles >= 0;
    if (hasBytes || hasFiles) {
      if (hasBytes) state.mediaStorage.usedBytes = payload.storageUsedBytes as number;
      if (hasFiles) state.mediaStorage.totalFiles = payload.storageFiles as number;
      const quota = state.mediaStorage.quotaBytes || 20 * 1024 * 1024 * 1024;
      const pct = quota > 0 ? Math.min(100, Math.round((state.mediaStorage.usedBytes / quota) * 100)) : 0;
      incoming.push({
        id: "kpi_media_cdn",
        label: "Media CDN",
        value: formatBytes(state.mediaStorage.usedBytes),
        sub: `${state.mediaStorage.totalFiles.toLocaleString()} files of ${formatBytes(quota)}`,
        detail: `${pct}% of reference storage tier used`,
        pct: Math.max(pct, state.mediaStorage.totalFiles > 0 ? 2 : 0),
        source,
      });
    }

    if (
      typeof payload.totalProjects === "number" &&
      Number.isFinite(payload.totalProjects) &&
      payload.totalProjects >= 0
    ) {
      incoming.push({
        id: "kpi_projects",
        label: "Projects",
        value: Math.round(payload.totalProjects).toLocaleString(),
        sub: `Created in ${row.name}`,
        detail: source === "mcp" ? "Synced via MCP" : "Synced via Push Ingest",
        source,
      });
    }

    if (incoming.length > 0) {
      state.customMetrics = mergeCustomMetrics(baseMetrics, incoming, source);
    }

    const updatedCount =
      incoming.length + (totalUsers !== undefined ? 1 : 0) + (activeUsers !== undefined ? 1 : 0);
    summary = `POST /api/v1/ingest/metrics · ${updatedCount} KPI${updatedCount === 1 ? "" : "s"} updated`;
    data = {
      ...(totalUsers !== undefined ? { totalUsers } : {}),
      ...(activeUsers !== undefined ? { activeUsers } : {}),
      customMetrics: state.customMetrics || [],
    };
  } else if (kind === "payments") {
    const ref =
      typeof payload.reference === "string" && payload.reference.trim()
        ? payload.reference.trim()
        : `PAY_${Date.now().toString(36).toUpperCase()}`;
    const tx: PaystackTransaction = {
      id: ref,
      reference: ref,
      amount: Math.max(0, Number(payload.amount) || 0),
      currency: String(payload.currency || row.currency || "USD"),
      status: String(payload.status || "success"),
      customerName: String(payload.customerName || "Customer").trim(),
      customerEmail: String(payload.customerEmail || "billing@example.com").trim(),
      channel: String(payload.channel || "api").trim(),
      paidAt: nowIso,
    };
    state.transactions = [tx, ...state.transactions];
    summary = `POST /api/v1/ingest/payments · ${ref} (${tx.currency} ${tx.amount})`;
    data = tx;
  }

  const eventId = `ing_${generateSecureKey("e").slice(-16)}`;
  await db.batch([
    db
      .prepare("UPDATE organizations SET state_json = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(state), nowIso, orgId),
    db
      .prepare(
        "INSERT INTO ingest_events (id, org_id, kind, status, summary, payload_json, received_at) VALUES (?, ?, ?, 'ok', ?, ?, ?)"
      )
      .bind(eventId, orgId, kind, summary, JSON.stringify(payload).slice(0, 1000), nowIso),
  ]);

  return { summary, data };
}

export async function createD1Task(
  db: D1Database,
  orgId: string,
  input: {
    title: string;
    description?: string;
    priority?: TaskPriority;
    department?: Department;
    status?: TaskStatus;
    dueDate?: string;
    assigneeName?: string;
    figmaUrl?: string;
    githubUrl?: string;
  }
): Promise<TaskItem | { rateLimited: true; limit: number } | null> {
  const row = await db
    .prepare("SELECT * FROM organizations WHERE id = ?")
    .bind(orgId)
    .first<OrgRow>();
  if (!row) return null;

  const dayStartIso = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
  const countRow = await db
    .prepare("SELECT COUNT(*) as cnt FROM ingest_events WHERE org_id = ? AND kind != 'mcp_read' AND received_at >= ?")
    .bind(orgId, dayStartIso)
    .first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) >= MAX_DAILY_INGEST_PER_ORG) {
    return { rateLimited: true, limit: MAX_DAILY_INGEST_PER_ORG };
  }

  let state: OrgWorkspaceData;
  try {
    state = JSON.parse(row.state_json) as OrgWorkspaceData;
  } catch {
    state = createBlankOrgData({
      id: row.id,
      name: row.name,
      tagline: row.tagline,
      currency: normalizeCurrency(row.currency),
      stack: normalizeStack(row.stack),
    });
  }

  const nowIso = new Date().toISOString();
  const status: TaskStatus = input.status || "todo";
  const task: TaskItem = {
    id: createId("task"),
    title: input.title.trim(),
    description: (input.description || "").trim(),
    status,
    priority: input.priority || "medium",
    assigneeName: (input.assigneeName || "").trim() || "Unassigned",
    assigneeEmail: "",
    dueDate: input.dueDate || "",
    moduleTag: "MCP",
    sprint: "",
    department: input.department || "Product",
    progress: status === "done" ? 100 : 0,
    blockedByTaskId: null,
    figmaUrl: input.figmaUrl?.trim() || undefined,
    githubUrl: input.githubUrl?.trim() || undefined,
    createdAt: nowIso,
  };

  state.tasks = [task, ...state.tasks];
  const eventId = `ing_${generateSecureKey("e").slice(-16)}`;
  await db.batch([
    db
      .prepare("UPDATE organizations SET state_json = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(state), nowIso, orgId),
    db
      .prepare(
        "INSERT INTO ingest_events (id, org_id, kind, status, summary, payload_json, received_at) VALUES (?, ?, 'events', 'ok', ?, ?, ?)"
      )
      .bind(
        eventId,
        orgId,
        `MCP backdesk_create_task · ${task.title}`.slice(0, 120),
        JSON.stringify({ title: task.title, department: task.department }).slice(0, 1000),
        nowIso
      ),
  ]);

  return task;
}
