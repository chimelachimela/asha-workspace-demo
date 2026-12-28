# Backdesk — Product Operations Workspace

A plug-and-play, multi-tenant **product operations workspace** built with **Next.js 16**, **React 19**, **Tailwind CSS v4**, and **Cloudflare Workers + D1** (`@opennextjs/cloudflare`).

**Live URL:** https://backdesk.chimela.workers.dev

## What It Does

Backdesk gives founders, product teams, and indie hackers a single calm, monochrome liquid-glass desk to manage their product — regardless of what frontend, backend, or database powers their app.

- **Real Multi-Tenant Accounts + 1-Click Demo**: Sign up with email & password (PBKDF2-SHA256) backed by **Cloudflare D1**, create multiple organization workspaces, or click **Enter Demo Workspace** on `/login` to explore instantly with zero setup.
- **Universal Push Ingest APIs (`/api/v1/ingest/*`)**: Four scoped endpoints (`events`, `tickets`, `metrics`, `payments`) authenticated via `x-workspace-key` (`wk_live_...` in Cloud mode, `wk_demo_...` in Demo mode) that persist incoming data directly into Cloudflare D1.
- **Encrypted Native Connectors (`/connections`)**: Connect **GitHub**, **Linear**, **Stripe**, **Paystack**, **Figma**, and **Resend**. API tokens are encrypted at rest using **AES-256-GCM** in Cloudflare D1 and can be live-verified with **Test & Save** before storing.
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

## Design System

Grounded in monochrome liquid-glass tokens (`src/app/globals.css`) and `.agents/skills/asha-design-system/SKILL.md`:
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

## Worker Secrets (Production)

```bash
npx wrangler secret put SESSION_SECRET
npx wrangler secret put CONNECTOR_ENCRYPTION_KEY
```

## Build, Verify & Deploy

```bash
npx tsc --noEmit
npm run lint
npm run cf:build
npx wrangler deploy --dry-run --profile chimela-personal
npx wrangler deploy --profile chimela-personal
```
