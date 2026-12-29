"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import {
  generateConnectKitMarkdown,
  generateShortAgentPrompt,
  STACK_LABELS,
} from "@/lib/agent-setup-kit";
import {
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  loadDemoState,
  recordIngestResult,
  rotateIngestKeyAsync,
  syncActiveOrgFromServer,
  updateConnector,
  updateWorkspaceConfig,
} from "@/lib/demo-client-store";
import type {
  ConnectorId,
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
  "nextjs",
  "react-vite",
  "node-express",
  "python-fastapi",
  "generic",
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
    label: "KPIs & Storage",
    description: "Push periodic snapshots for users, projects, or media storage.",
    samplePayload: {
      storageUsedBytes: 9126805504,
      storageFiles: 3488,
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

const CONNECTOR_FIELDS: Record<ConnectorId, Array<{ key: string; label: string; placeholder: string; secret?: boolean }>> = {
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

  const submitConnectorAction = async (action: "save" | "test_and_save" | "disconnect") => {
    if (!activeConnector) return;
    setConnectorError("");
    setConnectorSuccess("");

    if (!isCloud) {
      if (action === "disconnect") {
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

      {/* Section 2: Native Connectors */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-[var(--ink)]">
              Native Connectors
            </h2>
            <p className="text-xs text-[var(--muted)]">
              {connectedCount} of {connectors.length} configured for {workspace.name}{" "}
              {isCloud
                ? "(credentials encrypted at rest)."
                : "(demo mode — stored locally in browser)."}
            </p>
          </div>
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
            Exposes 8 workspace tools: overview KPIs, tasks (list &amp; create), tickets (list &amp; create), analytics events, payments, and setup kit.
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
                Point Antigravity, Cursor, Claude Code, or Codex at this file to wire up your codebase automatically.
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
            {isCloud && activeConnector.hasSecret && (
              <div className="rounded-xl border border-[var(--ok)]/25 bg-[var(--ok)]/10 px-3 py-2 text-[11px] font-semibold text-[var(--ok)]">
                Saved secret: <span className="font-mono">{activeConnector.secretHint || "••••••••"}</span> (leave blank to keep)
              </div>
            )}

            {CONNECTOR_FIELDS[activeConnector.id].map((field) => {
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
              {activeConnector.status === "connected" ? (
                <button
                  type="button"
                  disabled={connectorBusy}
                  onClick={handleDisconnectConnector}
                  className="text-xs font-semibold text-[var(--danger)] hover:underline disabled:opacity-50"
                >
                  Disconnect
                </button>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap gap-2">
                {isCloud && (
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
                    : isCloud
                      ? "Test & Save"
                      : "Save & Connect"}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
