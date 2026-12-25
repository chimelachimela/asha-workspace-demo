# Asha Workspace — Portfolio Demo

A standalone, interactive portfolio showcase of the **Asha Workspace** internal operations platform built with **Next.js 16**, **React 19**, **Tailwind CSS v4**, and **Cloudflare Workers** (`@opennextjs/cloudflare`).

> **Note:** This repository contains **zero real company data, credentials, or external backend connections**. All team members, clients, transactions, tickets, documents, and repository events are fictional sample data persisted locally in your browser (`localStorage`) so visitors can explore freely without touching production systems.

## Design System & Highlights

- **Monochrome Liquid-Glass UI**: Faithful to `src/app/globals.css` and `.agents/skills/asha-design-system/SKILL.md` with light/dark system theme support, frosted glass cards, and strict functional status colors (`--ok`, `--warn`, `--danger`, and `--ai` purple reserved exclusively for AI actions).
- **1-Click Demo Sign-In**: Frictionless `/login` screen with an **Enter Demo Workspace** button (no password required).
- **Role-Based Navigation & "View as" Switcher**: Preview the workspace as **Founder/Admin**, **Ops**, or **Member** straight from the sidebar to see role-ordered links and permission gating.
- **Progressive Disclosure**: Collapsible filter trays (`Filters · Open · 7d ▾`), compact `"Also covers ▾"` department tag editors, and quiet safeguard bars (`X older open items outside 7d · Show all time`).
- **Interactive Modules**:
  - **Overview** — Multi-select KPI comparison cards (`Users`, `Projects`, `ImageKit`, `Revenue`) and sample studio route telemetry.
  - **Tasks & GitHub** — Filterable task board with blockers, progress percentages, Figma/GitHub links, and a simulated multi-repo GitHub PR/Issue feed.
  - **Work Reports** — **Pull from tasks** generator + deterministic **Draft with AI** structured Markdown report builder.
  - **Docs** — Department-filtered docs with SOP templates (PRD, Design Spec, Competitor Research, Executive Memo, Ops Playbook) and Figma embed support.
  - **Finance** — Subscription revenue ledger, expense logging, and monthly category budget utilization bars.
  - **Clients** — Searchable CRM table with segment filters, notes drawer, and CSV export.
  - **Support** — Multi-message ticket inbox with live reply threading and status transitions.
  - **Email** — Audience segment counts synced with Clients and draft campaign composer.
  - **Team** — Role/department management, multi-hat `"Also covers ▾"` toggles, member editing, and demo 6-digit reset code generation.
- **Instant Reset**: Use the quiet **Reset** control in the sidebar footer anytime to restore fresh sample data.

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Enter Demo Workspace**.

## Build & Cloudflare Workers Preview

```bash
npx tsc --noEmit
npm run lint
npm run build
npm run cf:build
npx wrangler deploy --dry-run
```
