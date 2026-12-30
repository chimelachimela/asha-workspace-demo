"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  generateConnectKitMarkdown,
  generateShortAgentPrompt,
  STACK_LABELS,
} from "@/lib/agent-setup-kit";
import {
  addCustomConnector,
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  loadDemoState,
  recordIngestResult,
  removeCustomConnector,
  rotateIngestKeyAsync,
  syncActiveOrgFromServer,
  updateConnector,
  updateWorkspaceConfig,
} from "@/lib/demo-client-store";
import type {
  ConnectorCategory,
  IngestKind,
  IngestLogEntry,
  OrgConnector,
  TechStackPreset,
  WorkspaceConfig,
} from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { ConnectorIcon } from "@/components/BrandIcons";
import { MarkdownView } from "@/components/MarkdownView";
import { Modal } from "@/components/Modal";
import { useRole } from "@/components/RoleContext";
import { RestrictedState, StatusBadge } from "@/components/StatusBadge";

const STACK_KEYS: TechStackPreset[] = [
  "generic",
  "nextjs",
  "react-vite",
  "node-express",
  "python-fastapi",
];

const INGEST_ENDPOINTS: Array<{
  kind: IngestKind;
  path: string;
  label: string;
  description: string;
  samplePayload: Record<string, unknown>;
}> = [
  {
    kind: "events",
    path: "/api/v1/ingest/events",
    label: "Page & Feature Analytics",
    description: "Route visits and time spent from any frontend or backend.",
    samplePayload: {
      path: "/onboarding",
      feature: "Guided Setup Flow",
      durationSeconds: 95,
    },
  },
  {
    kind: "tickets",
    path: "/api/v1/ingest/tickets",
    label: "Support Tickets",
    description: "Forward in-app help forms, emails, or webhooks into Support.",
    samplePayload: {
      customerName: "Sample Reviewer",
      customerEmail: "reviewer@example.studio",
      subject: "Test ping from Connections Hub",
      priority: "medium",
      channel: "api",
      message: "Live verification ticket sent via Universal Push Ingest.",
    },
  },
  {
    kind: "metrics",
    path: "/api/v1/ingest/metrics",
    label: "Product KPIs & Custom Metrics",
    description: "Push universal user counts plus any product-specific Overview KPI cards.",
    samplePayload: {
      totalUsers: 148,
      activeUsers: 96,
      customMetrics: [
        {
          id: "kpi_active_sessions",
          label: "Weekly Active Flows",
          value: "1,240",
          sub: "Last 7 days",
          detail: "Synced via Push Ingest",
          pct: 78,
        },
      ],
    },
  },
  {
    kind: "payments",
    path: "/api/v1/ingest/payments",
    label: "Revenue & Payments",
    description: "Stream Stripe, Paystack, Flutterwave, or custom charges into Finance.",
    samplePayload: {
      amount: 120000,
      customerName: "Test Studio Account",
      customerEmail: "billing@example.studio",
      channel: "stripe",
      status: "success",
    },
  },
];

const CONNECTOR_FIELDS: Record<string, Array<{ key: string; label: string; placeholder: string; secret?: boolean }>> = {
  github: [
    { key: "token", label: "GitHub Token (demo masked)", placeholder: "ghp_••••••••", secret: true },
    { key: "repos", label: "Repositories (comma-separated)", placeholder: "org/app, org/api" },
  ],
  linear: [
    { key: "apiKey", label: "Linear API Key (demo masked)", placeholder: "lin_api_••••••••", secret: true },
    { key: "teamKey", label: "Team Key", placeholder: "e.g. ENG" },
  ],
  stripe: [
    { key: "apiKey", label: "Stripe Secret Key (demo masked)", placeholder: "sk_test_••••••••", secret: true },
    { key: "webhookUrl", label: "Webhook Target", placeholder: "https://.../api/v1/ingest/payments" },
  ],
  paystack: [
    { key: "apiKey", label: "Paystack Secret Key (demo masked)", placeholder: "sk_test_••••••••", secret: true },
    { key: "currency", label: "Default Currency", placeholder: "NGN" },
  ],
  figma: [
    { key: "team", label: "Figma Team / File Label", placeholder: "Product Design System" },
  ],
  resend: [
    { key: "apiKey", label: "Resend API Key (demo masked)", placeholder: "re_••••••••", secret: true },
    { key: "fromEmail", label: "Verified Sender Email", placeholder: "updates@yourproduct.com" },
  ],
};

const CUSTOM_FIELDS: Array<{ key: string; label: string; placeholder: string; secret?: boolean }> = [
  { key: "url", label: "Endpoint / App URL (optional)", placeholder: "https://api.example.com" },
  { key: "apiKey", label: "API Key / Secret (optional)", placeholder: "key_••••••••", secret: true },
];

const CONNECTOR_GUIDES: Record<string, { steps: string[]; docsUrl: string; docsLabel: string }> = {
  github: {
    steps: [
      "Open GitHub → Settings → Developer settings → Personal access tokens (classic or fine-grained).",
      "Generate a token with 'repo' scope (read-only is enough to view PRs/issues).",
      "Enter repos as owner/name, separated by commas (e.g. acme/web, acme/api).",
    ],
    docsUrl: "https://github.com/settings/tokens",
    docsLabel: "Open GitHub tokens",
  },
  linear: {
    steps: [
      "Open Linear → Settings → Security & access → Personal API keys.",
      "Create a key labeled 'Backdesk' and copy it.",
      "Enter your Team Key from Linear URL (e.g. ENG).",
    ],
    docsUrl: "https://linear.app/settings/api",
    docsLabel: "Open Linear API settings",
  },
  stripe: {
    steps: [
      "Open Stripe Dashboard → Developers → API keys.",
      "Copy a restricted or secret key (sk_test_... or sk_live_...).",
      "Optionally copy your /api/v1/ingest/payments webhook URL below.",
    ],
    docsUrl: "https://dashboard.stripe.com/apikeys",
    docsLabel: "Open Stripe API keys",
  },
  paystack: {
    steps: [
      "Open Paystack Dashboard → Settings → API Keys & Webhooks.",
      "Copy your Test or Live Secret Key (sk_test_... or sk_live_...).",
      "Set default currency (NGN, GHS, KES, or USD).",
    ],
    docsUrl: "https://dashboard.paystack.com/#/settings/developers",
    docsLabel: "Open Paystack keys",
  },
  figma: {
    steps: [
      "Open any Figma design file, click Share → Copy link.",
      "Paste Figma links directly inside Tasks or Docs to embed interactive previews.",
      "Enter a team label below so teammates know which design system is linked.",
    ],
    docsUrl: "https://www.figma.com/developers/embed",
    docsLabel: "Figma embed docs",
  },
  resend: {
    steps: [
      "Open Resend Dashboard → API Keys → Create API Key.",
      "Verify your sending domain under Domains before sending campaigns.",
      "Enter the verified sender email (e.g. hello@yourproduct.com).",
    ],
    docsUrl: "https://resend.com/api-keys",
    docsLabel: "Open Resend API keys",
  },
};

const CUSTOM_CATEGORIES: ConnectorCategory[] = [
  "Analytics",
  "Support",
  "Engineering",
  "Payments",
  "Design",
  "Email",
  "Custom",
];

export default function ConnectionsPage() {
  const { user, meta, loading: roleLoading } = useRole();
  const isCloud = user?.isDemo === false;
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const [connectors, setConnectors] = useState<OrgConnector[]>([]);
  const [ingestLog, setIngestLog] = useState<IngestLogEntry[]>([]);
  const [origin, setOrigin] = useState("https://backdesk.chimela.workers.dev");
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedMcpUrl, setCopiedMcpUrl] = useState(false);
  const [copiedMcpConfig, setCopiedMcpConfig] = useState(false);
  const [mcpTesting, setMcpTesting] = useState(false);
  const [mcpStatus, setMcpStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKit, setCopiedKit] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [kitMode, setKitMode] = useState<"preview" | "raw">("preview");
  const [pinging, setPinging] = useState<IngestKind | null>(null);
  const [pingToast, setPingToast] = useState("");
  const [activeConnector, setActiveConnector] = useState<OrgConnector | null>(null);
  const [connectorDraft, setConnectorDraft] = useState<Record<string, string>>({});
  const [connectorBusy, setConnectorBusy] = useState(false);
  const [connectorError, setConnectorError] = useState("");
  const [connectorSuccess, setConnectorSuccess] = useState("");
  const [revealSecretFields, setRevealSecretFields] = useState<Record<string, boolean>>({});
  const [addCustomOpen, setAddCustomOpen] = useState(false);
  const [customBusy, setCustomBusy] = useState(false);
  const [customError, setCustomError] = useState("");
  const [customForm, setCustomForm] = useState<{
    name: string;
    category: ConnectorCategory;
    description: string;
    authType: "api_key" | "embed";
    url: string;
    apiKey: string;
  }>({
    name: "",
    category: "Custom",
    description: "",
    authType: "api_key",
    url: "",
    apiKey: "",
  });

  const load = useCallback(() => {
    const state = loadDemoState();
    setWorkspace(state.workspace);
    setConnectors(state.connectors);
    setIngestLog(state.ingestLog);
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(load, 0);
    window.addEventListener(DEMO_RESET_EVENT, load);
    window.addEventListener(DEMO_UPDATED_EVENT, load);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, load);
      window.removeEventListener(DEMO_UPDATED_EVENT, load);
    };
  }, [load]);

  const kitMarkdown = useMemo(() => {
    if (!workspace) return "";
    return generateConnectKitMarkdown({
      orgName: workspace.name,
      orgSlug: workspace.slug,
      baseUrl: origin,
      stack: workspace.stack,
      connectors,
    });
  }, [workspace, origin, connectors]);

  if (roleLoading || !workspace) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-48 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="bd-card h-56 animate-pulse opacity-60" />
      </div>
    );
  }

  if (!meta.canAccessClients) {
    return (
      <RestrictedState
        moduleName="Connections"
        allowedRoles="Founder, Admin, or Operations Lead"
      />
    );
  }

  const copyText = async (text: string, setFlag: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRotateKey = async () => {
    const next = await rotateIngestKeyAsync();
    if (next) {
      setShowKey(true);
      load();
    }
  };

  const handleTestPing = async (ep: (typeof INGEST_ENDPOINTS)[number]) => {
    setPinging(ep.kind);
    setPingToast("");
    try {
      const payload =
        ep.kind === "payments"
          ? { ...ep.samplePayload, currency: workspace.currency }
          : ep.samplePayload;
      const res = await fetch(ep.path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-key": workspace.ingestKey,
          "x-workspace-org": workspace.slug,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        if (isCloud) {
          await syncActiveOrgFromServer(workspace.id);
        } else {
          recordIngestResult(
            ep.kind,
            payload,
            `POST ${ep.path} · test ping received (200)`
          );
        }
        setPingToast(
          isCloud
            ? `Live ping saved at ${ep.path}!`
            : `Live ping received at ${ep.path} — check Overview, Support, or Finance!`
        );
        setTimeout(() => setPingToast(""), 3500);
        load();
      } else {
        setPingToast(`Ping returned HTTP ${res.status}.`);
      }
    } catch {
      setPingToast("Network error while sending ping.");
    } finally {
      setPinging(null);
    }
  };

  const openConnectorModal = (c: OrgConnector) => {
    setActiveConnector(c);
    setConnectorDraft({ ...c.config });
    setConnectorError("");
    setConnectorSuccess("");
    setRevealSecretFields({});
  };

  const submitConnectorAction = async (
    action: "save" | "test_and_save" | "disconnect" | "delete_custom"
  ) => {
    if (!activeConnector) return;
    setConnectorError("");
    setConnectorSuccess("");

    if (!isCloud) {
      if (action === "delete_custom") {
        removeCustomConnector(activeConnector.id);
      } else if (action === "disconnect") {
        updateConnector(activeConnector.id, {
          status: "not_connected",
          config: {},
          lastSyncedAt: undefined,
        });
      } else {
        updateConnector(activeConnector.id, {
          status: "connected",
          config: connectorDraft,
          lastSyncedAt: new Date().toISOString(),
        });
      }
      setActiveConnector(null);
      load();
      return;
    }

    setConnectorBusy(true);
    try {
      const res = await fetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: workspace.id,
          connectorId: activeConnector.id,
          action,
          config: connectorDraft,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        verificationMessage?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setConnectorError(json.error || "Could not update connector.");
        return;
      }
      await syncActiveOrgFromServer(workspace.id);
      load();
      if (action === "test_and_save" && json.verificationMessage) {
        setConnectorSuccess(json.verificationMessage);
        setTimeout(() => setActiveConnector(null), 900);
      } else {
        setActiveConnector(null);
      }
    } catch {
      setConnectorError("Network error while updating connector.");
    } finally {
      setConnectorBusy(false);
    }
  };

  const handleSaveConnector = (e: React.FormEvent) => {
    e.preventDefault();
    void submitConnectorAction(isCloud ? "test_and_save" : "save");
  };

  const handleDisconnectConnector = () => {
    void submitConnectorAction("disconnect");
  };

  const handleAddCustomConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customForm.name.trim()) return;
    setCustomError("");

    if (!isCloud) {
      addCustomConnector(customForm);
      setAddCustomOpen(false);
      setCustomForm({
        name: "",
        category: "Custom",
        description: "",
        authType: "api_key",
        url: "",
        apiKey: "",
      });
      load();
      return;
    }

    setCustomBusy(true);
    try {
      const slug = customForm.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 20) || "app";
      const connectorId = `custom_${slug}_${Date.now().toString(36).slice(-4)}`;
      const res = await fetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: workspace.id,
          connectorId,
          action: "save",
          config: {
            customName: customForm.name.trim(),
            customCategory: customForm.category,
            customDescription:
              customForm.description.trim() ||
              "Custom API, webhook, or embed integration.",
            customAuthType: customForm.authType,
            ...(customForm.url.trim() ? { url: customForm.url.trim() } : {}),
            ...(customForm.apiKey.trim() ? { apiKey: customForm.apiKey.trim() } : {}),
          },
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setCustomError(json.error || "Could not add custom connection.");
        return;
      }
      await syncActiveOrgFromServer(workspace.id);
      setAddCustomOpen(false);
      setCustomForm({
        name: "",
        category: "Custom",
        description: "",
        authType: "api_key",
        url: "",
        apiKey: "",
      });
      load();
    } catch {
      setCustomError("Network error while adding custom connection.");
    } finally {
      setCustomBusy(false);
    }
  };

  const handleStackChange = (stack: TechStackPreset) => {
    updateWorkspaceConfig({ stack });
    load();
  };

  const downloadKit = () => {
    const blob = new Blob([kitMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "WORKSPACE_CONNECT.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const kitUrl = `${origin}/api/v1/connect-kit?org=${encodeURIComponent(workspace.slug)}&stack=${workspace.stack}`;
  const mcpUrl = `${origin}/api/mcp`;
  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        backdesk: {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${workspace.ingestKey}`,
          },
        },
      },
    },
    null,
    2
  );

  const handleTestMcp = async () => {
    setMcpTesting(true);
    setMcpStatus(null);
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${workspace.ingestKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        result?: { tools?: unknown[] };
        error?: { message?: string };
      };
      if (res.ok && Array.isArray(json.result?.tools)) {
        setMcpStatus({
          ok: true,
          text: `MCP ready · ${json.result.tools.length} tools discovered`,
        });
      } else {
        setMcpStatus({
          ok: false,
          text: json.error?.message || `MCP check returned HTTP ${res.status}.`,
        });
      }
    } catch {
      setMcpStatus({ ok: false, text: "Network error while checking MCP endpoint." });
    } finally {
      setMcpTesting(false);
    }
  };
  const connectedCount = connectors.filter((c) => c.status === "connected").length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Connections</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Plug <strong className="text-[var(--ink)]">{workspace.name}</strong> into any backend, database, or product using Universal Push Ingest or native connectors.
        </p>
      </div>

      {/* Section 1: Universal Push Ingest API */}
      <section className="bd-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-[var(--ink)]">Universal Push Ingest API</h2>
            <p className="text-xs text-[var(--muted)]">
              Works with Supabase, Firebase, Postgres, MongoDB, Rails, FastAPI, or custom backends.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--paper)] px-3 py-1.5 font-mono text-[11px] text-[var(--ink)]">
              <span>
                {showKey
                  ? workspace.ingestKey
                  : `${workspace.ingestKey.slice(0, 7)}••••••••••••`}
              </span>
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide ingest key" : "Show ingest key"}
                className="text-[var(--muted)] hover:text-[var(--ink)]"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => copyText(workspace.ingestKey, setCopiedKey)}
              className="bd-btn-ghost px-3 py-1.5 text-[11px]"
            >
              {copiedKey ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedKey ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={handleRotateKey}
              className="bd-btn-ghost px-3 py-1.5 text-[11px]"
              title="Generate a new demo ingest key"
            >
              <RefreshCw className="h-3 w-3" /> Rotate
            </button>
          </div>
        </div>

        {pingToast && (
          <div className="border-b border-[var(--ok)]/20 bg-[var(--ok)]/10 px-6 py-2.5 text-xs font-semibold text-[var(--ok)]">
            {pingToast}
          </div>
        )}

        <div className="divide-y divide-[var(--border)]">
          {INGEST_ENDPOINTS.map((ep) => (
            <div
              key={ep.kind}
              className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--ink)]">{ep.label}</span>
                  <code className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--muted)]">
                    POST {ep.path}
                  </code>
                </div>
                <p className="mt-0.5 text-xs text-[var(--muted)]">{ep.description}</p>
              </div>
              <button
                type="button"
                disabled={pinging === ep.kind}
                onClick={() => void handleTestPing(ep)}
                className="bd-btn-ghost shrink-0 px-3.5 py-1.5 text-xs disabled:opacity-50"
              >
                <Send className="h-3 w-3" />
                {pinging === ep.kind ? "Sending..." : "Send Test Ping"}
              </button>
            </div>
          ))}
        </div>

        {ingestLog.length > 0 && (
          <div className="border-t border-[var(--border)] bg-[var(--panel)]/45 px-6 py-3.5">
            <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-[var(--faint)]">
              Recent Ingest Activity
            </p>
            <div className="space-y-1.5">
              {ingestLog.slice(0, 4).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[var(--ink)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
                    {entry.summary}
                  </span>
                  <span className="text-[11px] text-[var(--faint)]">
                    {formatRelativeDate(entry.receivedAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Native & Custom Connectors */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-[var(--ink)]">
              Native &amp; Custom Connectors
            </h2>
            <p className="text-xs text-[var(--muted)]">
              {connectedCount} of {connectors.length} configured for {workspace.name}{" "}
              {isCloud
                ? "(credentials encrypted at rest)."
                : "(demo mode — stored locally in browser)."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCustomError("");
              setAddCustomOpen(true);
            }}
            className="bd-btn-ghost px-3.5 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Custom Connection
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {connectors.map((c) => {
            const isConnected = c.status === "connected";
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => openConnectorModal(c)}
                className="bd-card flex flex-col items-start p-5 text-left transition hover:-translate-y-0.5"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--ink)]">
                      <ConnectorIcon id={c.id} className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--ink)]">{c.name}</p>
                      <p className="text-[10.5px] font-medium text-[var(--faint)]">
                        {c.category} · {c.authType.replace("_", " ")}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    label={isConnected ? "Connected" : "Not connected"}
                    tone={isConnected ? "emerald" : "neutral"}
                    dot={isConnected}
                  />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
                  {c.description}
                </p>
                {isConnected && c.lastSyncedAt && (
                  <p className="mt-2.5 text-[10.5px] text-[var(--faint)]">
                    Last synced {formatRelativeDate(c.lastSyncedAt)}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 3: Direct AI Agent Connection (MCP) */}
      <section className="bd-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Sparkles className="h-4 w-4 text-[#7b17e8]" />
              Connect AI Agent (MCP)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Let Claude, ChatGPT, Cursor, or Antigravity connect directly to{" "}
              <strong className="text-[var(--ink)]">{workspace.name}</strong> — no prompt pasting needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={mcpTesting}
              onClick={() => void handleTestMcp()}
              className="bd-btn-ghost px-3 py-1.5 text-xs disabled:opacity-50"
            >
              <Send className="h-3 w-3" />
              {mcpTesting ? "Testing..." : "Test MCP"}
            </button>
            <button
              type="button"
              onClick={() => copyText(mcpConfigJson, setCopiedMcpConfig)}
              className="bd-chip bg-[#7b17e8] px-3.5 py-1.5 text-xs text-white"
            >
              {copiedMcpConfig ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedMcpConfig ? "Config Copied" : "Copy MCP Config"}
            </button>
          </div>
        </div>

        <div className="space-y-3 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--paper)] px-4 py-2.5">
            <code className="break-all font-mono text-[11.5px] text-[var(--ink)]">{mcpUrl}</code>
            <button
              type="button"
              onClick={() => copyText(mcpUrl, setCopiedMcpUrl)}
              className="bd-btn-ghost shrink-0 px-3 py-1 text-[11px]"
            >
              {copiedMcpUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedMcpUrl ? "Copied" : "Copy URL"}
            </button>
          </div>

          {mcpStatus && (
            <p
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                mcpStatus.ok
                  ? "bg-[var(--ok)]/10 text-[var(--ok)]"
                  : "bg-[var(--danger)]/10 text-[var(--danger)]"
              }`}
            >
              {mcpStatus.text}
            </p>
          )}

          <p className="text-[11px] text-[var(--muted)]">
            <strong>Live two-way connection</strong> — your AI agent can read KPIs, infer &amp; publish custom Overview metrics, create tasks, inspect tickets, and send test pings directly. Use the Agent Setup Kit below when wiring HTTP push calls inside your app&apos;s own source code.
          </p>
        </div>
      </section>

      {/* Section 4: Agent Setup Kit (WORKSPACE_CONNECT.md) */}
      <section className="bd-card overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-[var(--border)] px-6 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                <FileCode2 className="h-4 w-4" />
                Agent Setup Kit (WORKSPACE_CONNECT.md)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                Static setup guide for wiring push events inside your app&apos;s source code. Defaults to <strong>Auto / Any Stack</strong> so your coding agent detects your framework automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    generateShortAgentPrompt(workspace.name, kitUrl),
                    setCopiedPrompt
                  )
                }
                className="bd-chip bg-[#7b17e8] px-3.5 py-1.5 text-xs text-white"
              >
                {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                {copiedPrompt ? "Prompt Copied" : "Copy Agent Prompt"}
              </button>
              <button
                type="button"
                onClick={downloadKit}
                className="bd-btn-ghost px-3 py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Download .md
              </button>
              <button
                type="button"
                onClick={() => copyText(kitMarkdown, setCopiedKit)}
                className="bd-btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKit ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKit ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {STACK_KEYS.map((st) => {
                const active = workspace.stack === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleStackChange(st)}
                    className={`bd-chip px-3 py-1 text-[11px] ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "border border-[var(--border-strong)] bg-[var(--paper)] text-[var(--muted)]"
                    }`}
                  >
                    {STACK_LABELS[st]}
                  </button>
                );
              })}
            </div>

            <div className="flex rounded-full border border-[var(--border-strong)] bg-[var(--paper)] p-0.5">
              <button
                type="button"
                onClick={() => setKitMode("preview")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  kitMode === "preview"
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "text-[var(--muted)]"
                }`}
              >
                <Eye className="h-3 w-3" /> Preview
              </button>
              <button
                type="button"
                onClick={() => setKitMode("raw")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  kitMode === "raw"
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "text-[var(--muted)]"
                }`}
              >
                <Code2 className="h-3 w-3" /> Raw
              </button>
            </div>
          </div>
        </div>

        <div className="max-h-[460px] overflow-y-auto px-6 py-6">
          {kitMode === "raw" ? (
            <pre className="whitespace-pre-wrap rounded-2xl bg-[var(--paper)] p-4 font-mono text-[11.5px] leading-relaxed text-[var(--ink)]">
              {kitMarkdown}
            </pre>
          ) : (
            <MarkdownView content={kitMarkdown} />
          )}
        </div>
      </section>

      {/* Connector Configuration Modal */}
      <Modal
        open={Boolean(activeConnector)}
        onClose={() => setActiveConnector(null)}
        title={activeConnector ? `Configure ${activeConnector.name}` : ""}
        description={
          activeConnector
            ? isCloud
              ? `${activeConnector.description} Credentials are encrypted at rest.`
              : `${activeConnector.description} (Demo mode: saved only in browser localStorage.)`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {activeConnector && (
          <form onSubmit={handleSaveConnector} className="space-y-4">
            {CONNECTOR_GUIDES[activeConnector.id] && (
              <div className="space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-3.5 text-[11.5px] text-[var(--muted)]">
                <p className="font-bold text-[var(--ink)]">Where to find this</p>
                <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
                  {CONNECTOR_GUIDES[activeConnector.id].steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
                <a
                  href={CONNECTOR_GUIDES[activeConnector.id].docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--ink)] hover:underline"
                >
                  {CONNECTOR_GUIDES[activeConnector.id].docsLabel}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {isCloud && activeConnector.hasSecret && (
              <div className="rounded-xl border border-[var(--ok)]/25 bg-[var(--ok)]/10 px-3 py-2 text-[11px] font-semibold text-[var(--ok)]">
                Saved secret: <span className="font-mono">{activeConnector.secretHint || "••••••••"}</span> (leave blank to keep)
              </div>
            )}

            {(CONNECTOR_FIELDS[activeConnector.id] || CUSTOM_FIELDS).map((field) => {
              const revealed = Boolean(revealSecretFields[field.key]);
              return (
                <div key={field.key} className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--ink)]">
                    {isCloud ? field.label.replace(" (demo masked)", "") : field.label}
                  </label>
                  <div className="relative">
                    <input
                      type={field.secret && !revealed ? "password" : "text"}
                      value={connectorDraft[field.key] || ""}
                      onChange={(e) =>
                        setConnectorDraft({ ...connectorDraft, [field.key]: e.target.value })
                      }
                      placeholder={
                        field.secret && isCloud && activeConnector.hasSecret
                          ? "Leave blank to keep saved secret"
                          : field.placeholder
                      }
                      className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] py-2.5 pl-4 pr-10 text-sm outline-none focus:border-[var(--ink)]"
                    />
                    {field.secret && (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealSecretFields((prev) => ({
                            ...prev,
                            [field.key]: !prev[field.key],
                          }))
                        }
                        aria-label={revealed ? "Hide value" : "Show value"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)]"
                      >
                        {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {connectorError && (
              <p className="rounded-xl bg-[var(--danger)]/10 px-3 py-2 text-xs font-semibold text-[var(--danger)]">
                {connectorError}
              </p>
            )}
            {connectorSuccess && (
              <p className="rounded-xl bg-[var(--ok)]/10 px-3 py-2 text-xs font-semibold text-[var(--ok)]">
                {connectorSuccess}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-3">
                {activeConnector.isCustom ? (
                  <button
                    type="button"
                    disabled={connectorBusy}
                    onClick={() => void submitConnectorAction("delete_custom")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)] hover:underline disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                ) : activeConnector.status === "connected" ? (
                  <button
                    type="button"
                    disabled={connectorBusy}
                    onClick={handleDisconnectConnector}
                    className="text-xs font-semibold text-[var(--danger)] hover:underline disabled:opacity-50"
                  >
                    Disconnect
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {isCloud && !activeConnector.isCustom && (
                  <button
                    type="button"
                    disabled={connectorBusy}
                    onClick={() => void submitConnectorAction("save")}
                    className="bd-btn-ghost px-3.5 py-2 text-xs disabled:opacity-50"
                  >
                    Save without testing
                  </button>
                )}
                <button
                  type="submit"
                  disabled={connectorBusy}
                  className="bd-btn px-5 py-2 text-xs disabled:opacity-60"
                >
                  {connectorBusy
                    ? "Verifying..."
                    : isCloud && !activeConnector.isCustom
                      ? "Test & Save"
                      : "Save & Connect"}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Custom Connection Modal */}
      <Modal
        open={addCustomOpen}
        onClose={() => setAddCustomOpen(false)}
        title="Add Custom Connection"
        description="Connect any API, analytics tool, payment provider, webhook, or embed link outside the 6 built-in connectors."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddCustomConnector} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Tool / Connection name
            </label>
            <input
              required
              value={customForm.name}
              onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
              placeholder="e.g. Flutterwave, PostHog, Slack, Intercom"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--ink)]">Category</label>
              <select
                value={customForm.category}
                onChange={(e) =>
                  setCustomForm({
                    ...customForm,
                    category: e.target.value as ConnectorCategory,
                  })
                }
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
              >
                {CUSTOM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--ink)]">Type</label>
              <select
                value={customForm.authType}
                onChange={(e) =>
                  setCustomForm({
                    ...customForm,
                    authType: e.target.value as "api_key" | "embed",
                  })
                }
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
              >
                <option value="api_key">API Key / Webhook</option>
                <option value="embed">Embed Link</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Description (optional)
            </label>
            <input
              value={customForm.description}
              onChange={(e) => setCustomForm({ ...customForm, description: e.target.value })}
              placeholder="What does this tool sync or link to?"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Endpoint / URL (optional)
            </label>
            <input
              value={customForm.url}
              onChange={(e) => setCustomForm({ ...customForm, url: e.target.value })}
              placeholder="https://api.example.com"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          {customForm.authType === "api_key" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--ink)]">
                API Key / Secret (optional)
              </label>
              <input
                type="password"
                value={customForm.apiKey}
                onChange={(e) => setCustomForm({ ...customForm, apiKey: e.target.value })}
                placeholder="Encrypted at rest in cloud mode"
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
              />
            </div>
          )}

          {customError && (
            <p className="rounded-xl bg-[var(--danger)]/10 px-3 py-2 text-xs font-semibold text-[var(--danger)]">
              {customError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddCustomOpen(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={customBusy}
              className="bd-btn px-5 py-2 text-xs disabled:opacity-60"
            >
              {customBusy ? "Adding..." : "Add Connection"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
