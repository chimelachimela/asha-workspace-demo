# Backdesk — Product Operations Workspace

An open-source, plug-and-play, multi-tenant **product operations workspace** built with **Next.js 16**, **React 19**, **Tailwind CSS v4**, and **Cloudflare Workers + D1** (`@opennextjs/cloudflare`).

**Live Demo & Sandbox:** https://backdesk.chimela.workers.dev

## What It Does

Backdesk gives founders, product teams, and indie hackers one calm, monochrome liquid-glass desk to manage their product — regardless of what frontend, backend, or database powers their app.

- **Real Multi-Tenant Accounts + 1-Click Demo**: Sign up with email & password (PBKDF2-SHA256) backed by **Cloudflare D1**, create multiple organization workspaces, or click **Enter Demo Workspace** on `/login` to explore instantly with zero setup.
- **Universal Push Ingest APIs (`/api/v1/ingest/*`)**: Four scoped endpoints (`events`, `tickets`, `metrics`, `payments`) authenticated via `x-workspace-key` (`wk_live_...` in Cloud mode, `wk_demo_...` in Demo mode) that persist incoming data directly into Cloudflare D1.
  - **Free-tier safeguard:** Hosted instances cap ingest at **500 events/day per organization** (HTTP `429` beyond limit) to protect shared Cloudflare free-tier quotas. For high-volume telemetry, batch metrics hourly or self-host on your own Cloudflare account.
- **Encrypted Native Connectors (`/connections`)**: Connect **GitHub**, **Linear**, **Stripe**, **Paystack**, **Figma**, and **Resend**. API tokens are encrypted at rest using **AES-256-GCM** in Cloudflare D1 and live-verified with **Test & Save** before storing.
- **Agent Setup Kit (`WORKSPACE_CONNECT.md`)**: Auto-generated setup guide and one-click agent prompt tailored for Next.js, React/Vite, Node/Express, Python/FastAPI, or generic cURL.
- **Custom Brand Lockup**: Upload your own logo (SVG/PNG/JPG/WebP) with optional dark-mode auto-inversion — rendered vertically centered beside `backdesk`.
- **Full Operations Suite**:
  - **Overview** — Sabigo top pulse strip (`open tasks · open tickets`), KPI comparison cards, and page/feature telemetry.
  - **Tasks & GitHub** — Linear-style eye sequence with Task Detail Drawer and live GitHub PR/Issue feed when connected.
  - **Work Reports** — Split-pane reader with Markdown rendering, **Pull from tasks**, and **Draft with AI**.
  - **Docs** — Searchable library with full Markdown reader/editor and `.md`, `.doc`, and `PDF` export.
  - **Finance** — Revenue ledger, expense logging, and monthly category budgets.
  - **Clients** — Searchable CRM table with segment filters, notes drawer, and CSV export.
  - **Support** — Viewport-locked 2-pane ticket inbox with reply threading and status transitions.
  - **Email** — Split-pane Email Studio synced with client segments.
  - **Team** — Role/department management, multi-hat `"Also covers ▾"` editors, and RBAC `"View as"` previewing.

## Self-Host on Your Own Cloudflare Account (\$0)

Anyone can run their own isolated Backdesk instance on Cloudflare's free tier — your data, your D1 database, your URL, your bill (\$0/month at typical team traffic):

```bash
git clone https://github.com/chimelachimela/backdesk.git
cd backdesk
npm install

# 1. Create your own D1 database and paste the returned database_id into wrangler.jsonc
npx wrangler d1 create backdesk-db

# 2. Apply the multi-tenant schema
npx wrangler d1 migrations apply backdesk-db --remote

# 3. Set strong random secrets (never commit these)
npx wrangler secret put SESSION_SECRET
npx wrangler secret put CONNECTOR_ENCRYPTION_KEY

# 4. Build & deploy to your own *.workers.dev URL
npm run cf:build
npx wrangler deploy
```

> **Optional custom domain:** Point a wildcard route like `*.backdesk.yourdomain.com` if you want per-organization subdomains (`acme.backdesk.yourdomain.com`). On free `*.workers.dev`, Cloudflare SSL supports single-level names (`your-backdesk.your-subdomain.workers.dev`).

## Connect AI Agents via MCP (`/api/mcp`)

Backdesk ships a built-in **Remote MCP Server** (Streamable HTTP JSON-RPC 2.0) authenticated with your workspace key (`wk_live_...` or `wk_demo_...`). Add this to Claude, Cursor, Antigravity, or any MCP-compatible client:

```json
{
  "mcpServers": {
    "backdesk": {
      "url": "https://backdesk.chimela.workers.dev/api/mcp",
      "headers": {
        "Authorization": "Bearer wk_your_workspace_key"
      }
    }
  }
}
```

Tools exposed: `backdesk_get_overview`, `backdesk_list_tasks`, `backdesk_create_task`, `backdesk_list_tickets`, `backdesk_push_event`, `backdesk_create_ticket`, `backdesk_log_payment`, and `backdesk_get_connect_kit`.

## Design System

Grounded in monochrome liquid-glass tokens (`src/app/globals.css`, `bd-*` utilities) and `.agents/skills/asha-design-system/SKILL.md`:
- Functional status colors only (`--ok`, `--warn`, `--danger`).
- `--ai` purple reserved strictly for AI actions.
- `Eye`/`EyeOff` strictly for secret visibility; `Settings` gear for Branding & Settings.

## Local Development

```bash
npm install
npx wrangler d1 migrations apply backdesk-db --local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to sign in, create an account, or enter the 1-click demo workspace.

## Build & Verify

```bash
npx tsc --noEmit
npm run lint
npm run cf:build
npx wrangler deploy --dry-run
```
