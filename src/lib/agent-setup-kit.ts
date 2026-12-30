import type { OrgConnector, TechStackPreset } from "./types";

export const STACK_LABELS: Record<TechStackPreset, string> = {
  generic: "Auto / Any Stack",
  nextjs: "Next.js",
  "react-vite": "React / Vite",
  "node-express": "Node / Express",
  "python-fastapi": "Python / FastAPI",
};

function buildSnippet(stack: TechStackPreset): string {
  switch (stack) {
    case "nextjs":
      return `### Next.js (App Router) — Server & Client Helper

Create \`lib/workspace.ts\` (never import your ingest key in client components):

\`\`\`ts
const BASE_URL = process.env.WORKSPACE_BASE_URL!;
const ORG_SLUG = process.env.WORKSPACE_ORG_SLUG!;
const INGEST_KEY = process.env.WORKSPACE_INGEST_KEY!;

async function push(kind: "events" | "tickets" | "metrics" | "payments", body: Record<string, unknown>) {
  await fetch(\`\${BASE_URL}/api/v1/ingest/\${kind}\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-workspace-key": INGEST_KEY,
      "x-workspace-org": ORG_SLUG,
    },
    body: JSON.stringify(body),
  });
}

export const trackPageView = (path: string, feature: string, durationSeconds: number) =>
  push("events", { path, feature, durationSeconds });

export const forwardTicket = (ticket: {
  customerName: string;
  customerEmail: string;
  subject: string;
  message: string;
  priority?: "low" | "medium" | "high" | "urgent";
}) => push("tickets", { ...ticket, channel: "in_app" });
\`\`\``;

    case "react-vite":
      return `### React / Vite — Proxy via Your Backend

Send events from your SPA to your own backend route (e.g. \`/api/workspace-event\`), then forward server-side using \`WORKSPACE_INGEST_KEY\`:

\`\`\`ts
export function reportScreenTime(path: string, feature: string, durationSeconds: number) {
  navigator.sendBeacon(
    "/api/workspace-event",
    new Blob([JSON.stringify({ path, feature, durationSeconds })], {
      type: "application/json",
    })
  );
}
\`\`\`

> Keep \`WORKSPACE_INGEST_KEY\` strictly on the server — never expose it in \`VITE_*\` client env vars.`;

    case "node-express":
      return `### Node / Express — Middleware & Ticket Forwarding

\`\`\`js
export async function pushWorkspaceEvent(kind, payload) {
  const res = await fetch(\`\${process.env.WORKSPACE_BASE_URL}/api/v1/ingest/\${kind}\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-workspace-key": process.env.WORKSPACE_INGEST_KEY,
      "x-workspace-org": process.env.WORKSPACE_ORG_SLUG,
    },
    body: JSON.stringify(payload),
  });
  return res.json();
}
\`\`\``;

    case "python-fastapi":
      return `### Python / FastAPI — Async Ingest Client

\`\`\`python
import os
import httpx

async def push_workspace(kind: str, payload: dict):
    url = f"{os.environ['WORKSPACE_BASE_URL']}/api/v1/ingest/{kind}"
    headers = {
        "x-workspace-key": os.environ["WORKSPACE_INGEST_KEY"],
        "x-workspace-org": os.environ["WORKSPACE_ORG_SLUG"],
    }
    async with httpx.AsyncClient(timeout=5.0) as client:
        res = await client.post(url, json=payload, headers=headers)
        res.raise_for_status()
        return res.json()
\`\`\``;

    default:
      return `### Auto-Detect Your Stack (Works With Any Codebase)

Inspect this repository's existing language, framework, and HTTP client (Next.js, React/Vite, Node/Express, Python/FastAPI, Go, Rails, Laravel, Flutter, or custom backend). Then wire up the 4 endpoints below using **server-side environment variables only** (never expose \`WORKSPACE_INGEST_KEY\` in browser/client bundles):

1. Locate where page/screen transitions happen and send rolled-up events to \`POST /api/v1/ingest/events\` (or push periodic KPI snapshots to \`POST /api/v1/ingest/metrics\`).
2. Locate your support / contact / bug-report form handler and forward submissions to \`POST /api/v1/ingest/tickets\`.
3. Locate your Stripe, Paystack, Flutterwave, or billing webhook handler and mirror confirmed charges to \`POST /api/v1/ingest/payments\`.
4. Run the verification \`curl\` ping below to confirm \`{"ok":true}\` before finishing.`;
  }
}

export function generateConnectKitMarkdown(params: {
  orgName: string;
  orgSlug: string;
  baseUrl: string;
  stack: TechStackPreset;
  connectors: OrgConnector[];
}): string {
  const { orgName, orgSlug, baseUrl, stack, connectors } = params;
  const cleanBase = baseUrl.replace(/\/$/, "");

  const connectorLines = connectors
    .map((c) => {
      const done = c.status === "connected";
      return `- [${done ? "x" : " "}] **${c.name}** (${c.category}) — ${
        done ? "Connected" : "Optional / not connected yet"
      }`;
    })
    .join("\n");

  return `# WORKSPACE_CONNECT.md — ${orgName} (Backdesk)

> Hand this file to your coding agent (Antigravity, Cursor, Claude Code, Codex) to connect **${orgName}**'s codebase to your Backdesk workspace.
> **Works with any backend or database** (Supabase, Firebase, Postgres, MongoDB, Rails, FastAPI, Node, custom).

## 1. Environment Variables (Never Commit Secrets)

Add these to your app's server-side environment (e.g. \`.env.local\`, Cloudflare Secrets, Vercel Env):

\`\`\`env
WORKSPACE_BASE_URL=${cleanBase}
WORKSPACE_ORG_SLUG=${orgSlug}
WORKSPACE_INGEST_KEY=wk_your_scoped_key_from_connections_page
\`\`\`

## 2. Universal Push Ingest Contracts

All 4 endpoints accept \`POST\` with JSON and authenticate via \`x-workspace-key\` (or \`Authorization: Bearer <key>\`).

### Page & Feature Analytics — \`POST /api/v1/ingest/events\`
\`\`\`json
{
  "path": "/editor",
  "feature": "Canvas Editor",
  "durationSeconds": 180
}
\`\`\`

### Support Tickets — \`POST /api/v1/ingest/tickets\`
\`\`\`json
{
  "customerName": "Adaeze",
  "customerEmail": "user@example.com",
  "subject": "Export stalled on Safari",
  "priority": "high",
  "channel": "in_app",
  "message": "Full customer message goes here."
}
\`\`\`

### Product KPIs & Custom Overview Metrics — \`POST /api/v1/ingest/metrics\`
\`\`\`json
{
  "totalUsers": 142,
  "activeUsers": 89,
  "customMetrics": [
    {
      "id": "orders_30d",
      "label": "Orders (30d)",
      "value": "1,284",
      "sub": "+18% vs last month",
      "detail": "Completed checkouts"
    },
    {
      "id": "api_requests",
      "label": "API Requests",
      "value": "482k",
      "sub": "99.94% success",
      "pct": 99
    }
  ]
}
\`\`\`

> **Inferring Overview KPIs for Your Product:** Inspect this codebase's frontend routes, backend endpoints, database tables/models, and external APIs to identify the 2–4 core operational metrics that matter for **${orgName}** (never assume projects or media storage unless this product actually uses them). Push them to \`POST /api/v1/ingest/metrics\` (or call \`backdesk_upsert_metrics\` via MCP).

### Revenue & Payments — \`POST /api/v1/ingest/payments\`
\`\`\`json
{
  "reference": "PAY_123456",
  "amount": 25000,
  "currency": "NGN",
  "customerName": "Studio Customer",
  "customerEmail": "billing@example.com",
  "channel": "stripe",
  "status": "success"
}
\`\`\`

## 3. Stack Setup (${STACK_LABELS[stack]})

${buildSnippet(stack)}

## 4. Connector Checklist for ${orgName}

${connectorLines}

## 5. Verify Connection

Run this command after wiring your env vars (expected response: \`{"ok":true,...}\`):

\`\`\`bash
curl -X POST "${cleanBase}/api/v1/ingest/events" \\
  -H "Content-Type: application/json" \\
  -H "x-workspace-key: $WORKSPACE_INGEST_KEY" \\
  -H "x-workspace-org: ${orgSlug}" \\
  -d '{"path":"/health-check","feature":"Setup Ping","durationSeconds":12}'
\`\`\`

Once verified, live traffic and tickets appear automatically in Overview, Support, and Finance.`;
}

export function generateShortAgentPrompt(orgName: string, kitUrl: string): string {
  return `Read ${kitUrl} and inspect our codebase's frontend routes, backend endpoints, database schema, and APIs to infer the 2–4 core operational KPIs that matter for "${orgName}" (never assume projects or media storage unless our app uses them). Wire up our codebase to push those custom Overview KPIs via customMetrics to POST /api/v1/ingest/metrics (or backdesk_upsert_metrics via MCP), along with page/feature analytics events, support tickets, and payment webhooks. Put secrets in server-side env vars only (never commit keys), then run the verification curl ping and report the result.`;
}
