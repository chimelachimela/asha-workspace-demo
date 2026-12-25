---
name: asha-design-system
description: Design language, visual hierarchy, progressive disclosure, and UX pushback rules for Asha Workspace. Read before designing, refactoring, or adding any frontend screen, card, filter bar, or component.
---

# Asha Workspace Design System & UX Rules

Apply these rules on **every** UI/frontend change across `asha-workspace`, grounded in Asha's monochrome liquid-glass system and our Sabigo visual-hierarchy research (Gestalt, Hick's Law, Jakob's Law, Progressive Disclosure).

## 1. Visual Language & Brand Fidelity
- Use the monochrome liquid-glass tokens from `src/app/globals.css` (`--ink`, `--paper`, `--panel`, `--surface`, `--border`, `--border-strong`, `--muted`, `--faint`, `--accent`).
- Use the CEO's black-and-white SVG assets (`asha-logo-light.svg`, `asha-logo-dark.svg`, `favicon-light.svg`, `favicon-dark.svg`). Never substitute colored/generic marks.
- Reserve color **strictly** for functional status (`--ok`, `--warn`, `--danger`, `--ai` purple for AI actions only) — never decorative gradients or competing accents.

## 2. Visual Hierarchy & Attention Balance
- One clear focal point per view (cards/list content lead; secondary controls whisper).
- Never let filter strips, toolbars, or inline editors visually compete with the primary data (Gestalt Figure-Ground + Hick's Law).
- Zero fake/placeholder/seeded data anywhere — empty states must tell the truth cleanly.

## 3. Progressive Disclosure (Default Clean, Expand on Demand)
- **Filter bars:** Collapse multi-axis filters behind a single quiet pill showing the active summary, e.g. `Filters · Open · 7d ▾` (with `SlidersHorizontal` + rotating `ChevronDown`). Keep them collapsed by default so the top of the page shows only tabs + data.
- **Per-card secondary tags/editors:** At rest, display **only active values** (e.g. `+ Product`, `+ Executive`). Tuck the full toggle matrix behind a compact chevron trigger (`Also covers ▾`).
- **Role-ordered navigation:** Order sidebar links by each role's actual workflow frequency (e.g., `Member`: `Tasks → Support → Reports → Docs → [Email] → [Finance] → Team → Overview` at the bottom).

## 4. Honest Metaphors (Jakob's Law)
- **Eye icon (`Eye`/`EyeOff`):** Reserved for secret visibility (passwords, API keys, masked numbers). Do **not** use it for tag/filter drawers.
- **Sliders / Chevron (`SlidersHorizontal`, `ChevronDown`):** Use for collapsible filter trays, expandable editors, and dropdown selectors.
- Match industry workflows (Linear, GitHub, Mercury, Plausible, Notion) so teammates carry transferable habits.

## 5. Smart Defaults + Safety Nets
- Default feeds to high-signal actionable views (e.g. GitHub tab: **`Open · 7d`**).
- When a default time window hides older *actionable* items (like an open PR > 7 days old), display a quiet 1-line safeguard bar (`X older open items outside 7d · Show all time`) so nothing falls through the cracks silently.

## 6. Constructive UX Pushback
- Before shipping a requested UI change that adds clutter, breaks a familiar mental model, or hides critical work without a safeguard, flag the trade-off briefly with real product benchmarks (GitHub, Linear, Vercel, Notion, Mercury) and propose the cleaner alternative.
