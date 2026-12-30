"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Download,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  Pencil,
  Printer,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import {
  addDocument,
  deleteDocument,
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  getWorkspaceDepartments,
  loadDemoState,
  OPEN_WORKSPACE_SETTINGS_EVENT,
  updateDocument,
} from "@/lib/demo-client-store";
import { FigmaIcon } from "@/components/BrandIcons";
import { FigmaEmbed, isValidFigmaUrl } from "@/components/FigmaEmbed";
import { MarkdownView } from "@/components/MarkdownView";
import {
  AGILE_DEPARTMENTS,
  type DocFolder,
  type TeamDocument,
  type TeamMember,
} from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { Modal } from "@/components/Modal";
import { EmptyState, StatusBadge } from "@/components/StatusBadge";

interface DocTemplate {
  id: string;
  label: string;
  folder: DocFolder;
  summary: string;
  content: string;
}

const SOP_TEMPLATES: DocTemplate[] = [
  {
    id: "blank",
    label: "Blank Doc",
    folder: "Executive",
    summary: "",
    content: "",
  },
  {
    id: "prd",
    label: "Product Spec (PRD)",
    folder: "Product",
    summary: "Problem, user journey, scope, and success metrics.",
    content: `## Problem\n- What user problem are we solving?\n\n## User Journey\n1. Entry point:\n2. Core action:\n3. Expected outcome:\n\n## Scope (In / Out)\n- In scope:\n- Out of scope:\n\n## Success Metrics\n- Metric 1:`,
  },
  {
    id: "design",
    label: "Design Spec (UI/UX)",
    folder: "Design",
    summary: "Flows, layout hierarchy, states, and component notes.",
    content: `## Goal & Flow\n- Screen / flow link:\n\n## Visual Hierarchy\n- Primary focus:\n- Secondary details:\n\n## States Covered\n- Default / Empty / Loading / Error:\n\n## Engineering Handoff Notes\n- Responsive breakpoints & motion:`,
  },
  {
    id: "research",
    label: "Competitor Research",
    folder: "Product",
    summary: "Market benchmarks, UX teardowns, and takeaways.",
    content: `## Products Reviewed\n- Product 1:\n- Product 2:\n\n## What Works Well\n- Pattern:\n\n## Gaps / Opportunities\n- Opportunity:\n\n## Recommended Next Step\n- Action item:`,
  },
  {
    id: "exec",
    label: "Executive Memo / Press Release",
    folder: "Executive",
    summary: "Leadership memo, announcement, or press release draft.",
    content: `## Headline\n- Clear 1-line announcement\n\n## Context & Why Now\n- Key background\n\n## Core Message\n- Details for the team / public\n\n## Next Steps & Owners\n- Action / owner / date:`,
  },
  {
    id: "sop",
    label: "Operations SOP Playbook",
    folder: "Operations",
    summary: "Step-by-step repeatable process guide for the team.",
    content: `## Purpose\n- When to use this SOP:\n\n## Owner & Frequency\n- Owner:\n- Cadence:\n\n## Step-by-Step Procedure\n1. Step one\n2. Step two\n3. Step three\n\n## Definition of Done\n- [ ] Checklist item 1`,
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInlineHtml(raw: string): string {
  return escapeHtml(raw)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function markdownToExportHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith("### ")) {
      closeList();
      out.push(`<h3>${formatInlineHtml(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      closeList();
      out.push(`<h2>${formatInlineHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      closeList();
      out.push(`<h1>${formatInlineHtml(line.slice(2))}</h1>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${formatInlineHtml(line.replace(/^[-*]\s+/, ""))}</li>`);
    } else {
      closeList();
      out.push(`<p>${formatInlineHtml(line)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}

function slugifyFile(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "document"
  );
}

function buildPrintableHtml(doc: TeamDocument): string {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #161618; max-width: 720px; margin: 40px auto; padding: 0 24px; line-height: 1.6; }
    h1 { font-size: 26px; margin-bottom: 4px; }
    h2 { font-size: 18px; margin-top: 26px; border-bottom: 1px solid #e5e5e7; padding-bottom: 4px; }
    h3 { font-size: 15px; margin-top: 18px; }
    .meta { color: #6e6e77; font-size: 12px; margin-bottom: 24px; }
    code { background: #f2f2f5; padding: 2px 5px; border-radius: 4px; font-size: 0.9em; }
    ul { padding-left: 20px; }
    li { margin-bottom: 4px; }
    @media print { body { margin: 16px auto; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(doc.title)}</h1>
  <div class="meta">${escapeHtml(doc.folder)} · ${escapeHtml(doc.authorName)} · Updated ${escapeHtml(new Date(doc.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }))}</div>
  ${markdownToExportHtml(doc.content)}
</body>
</html>`;
}

export default function DocumentsPage() {
  const { user } = useRole();
  const [docs, setDocs] = useState<TeamDocument[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [departments, setDepartments] = useState<DocFolder[]>(AGILE_DEPARTMENTS);
  const [selectedFolders, setSelectedFolders] = useState<DocFolder[]>([]);
  const [query, setQuery] = useState("");
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [docMode, setDocMode] = useState<"preview" | "edit">("preview");
  const [editDraft, setEditDraft] = useState({
    title: "",
    folder: "Executive" as DocFolder,
    summary: "",
    content: "",
    figmaUrl: "",
  });
  const [savedNote, setSavedNote] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState("blank");

  const [form, setForm] = useState({
    title: "",
    folder: "Executive" as DocFolder,
    summary: "",
    content: "",
    figmaUrl: "",
    sharedWith: [] as string[],
  });

  const load = useCallback(async () => {
    await fetch("/api/documents", { cache: "no-store" }).catch(() => null);
    const state = loadDemoState();
    setDocs(state.documents);
    setMembers(state.teamMembers);
    setDepartments(getWorkspaceDepartments(state));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onReset = () => {
      setActiveDocId(null);
      setDocMode("preview");
      void load();
    };
    const onUpdate = () => setDepartments(getWorkspaceDepartments(loadDemoState()));
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    window.addEventListener(DEMO_UPDATED_EVENT, onUpdate);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
      window.removeEventListener(DEMO_UPDATED_EVENT, onUpdate);
    };
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((d) => {
      if (selectedFolders.length > 0 && !selectedFolders.includes(d.folder)) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.authorName.toLowerCase().includes(q) ||
        d.folder.toLowerCase().includes(q)
      );
    });
  }, [docs, selectedFolders, query]);

  const activeDoc = activeDocId ? docs.find((d) => d.id === activeDocId) || null : null;

  const openDocument = (doc: TeamDocument) => {
    setActiveDocId(doc.id);
    setDocMode("preview");
    setEditDraft({
      title: doc.title,
      folder: doc.folder,
      summary: doc.summary,
      content: doc.content,
      figmaUrl: doc.figmaUrl || "",
    });
  };

  const enterEditMode = () => {
    if (!activeDoc) return;
    setEditDraft({
      title: activeDoc.title,
      folder: activeDoc.folder,
      summary: activeDoc.summary,
      content: activeDoc.content,
      figmaUrl: activeDoc.figmaUrl || "",
    });
    setDocMode("edit");
  };

  const toggleFolder = (f: DocFolder) => {
    setSelectedFolders((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  };

  const toggleShare = (name: string) => {
    setForm((prev) => ({
      ...prev,
      sharedWith: prev.sharedWith.includes(name)
        ? prev.sharedWith.filter((n) => n !== name)
        : [...prev.sharedWith, name],
    }));
  };

  const applyTemplate = (tpl: DocTemplate) => {
    setActiveTemplate(tpl.id);
    setForm((prev) => ({
      ...prev,
      folder: tpl.folder,
      summary: tpl.summary,
      content: tpl.content,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, authorName: user?.fullName || "Adaeze Okafor" };
    await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    const created = addDocument(payload);
    setCreateOpen(false);
    setActiveTemplate("blank");
    setForm({
      title: "",
      folder: "Executive",
      summary: "",
      content: "",
      figmaUrl: "",
      sharedWith: [],
    });
    await load();
    openDocument(created);
  };

  const handleSaveEdit = async () => {
    if (!activeDoc) return;
    const patch = {
      title: editDraft.title,
      folder: editDraft.folder,
      summary: editDraft.summary,
      content: editDraft.content,
      figmaUrl: editDraft.figmaUrl.trim() || undefined,
    };
    await fetch("/api/documents", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: activeDoc.id, ...patch }),
    }).catch(() => null);
    updateDocument(activeDoc.id, patch);
    setDocMode("preview");
    setSavedNote(true);
    setTimeout(() => setSavedNote(false), 1600);
    void load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/documents?id=${id}`, { method: "DELETE" }).catch(() => null);
    deleteDocument(id);
    if (activeDocId === id) {
      setActiveDocId(null);
      setDocMode("preview");
    }
    void load();
  };

  const downloadMarkdown = (doc: TeamDocument) => {
    const content = `# ${doc.title}\n\n> ${doc.folder} · ${doc.authorName}\n\n${doc.content}\n`;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugifyFile(doc.title)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadWordDoc = (doc: TeamDocument) => {
    const html = buildPrintableHtml(doc);
    const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugifyFile(doc.title)}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printPdf = (doc: TeamDocument) => {
    const win = window.open("", "_blank", "width=840,height=900");
    if (!win) return;
    win.document.open();
    win.document.write(buildPrintableHtml(doc));
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  // ---- Full in-page Document Workspace ----
  if (activeDoc) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveDocId(null);
              setDocMode("preview");
            }}
            className="bd-btn-ghost px-3.5 py-2 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Docs
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-full border border-[var(--border-strong)] bg-[var(--panel)] p-0.5">
              <button
                type="button"
                onClick={() => setDocMode("preview")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  docMode === "preview"
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "text-[var(--muted)]"
                }`}
              >
                <Eye className="h-3 w-3" /> Read
              </button>
              <button
                type="button"
                onClick={enterEditMode}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  docMode === "edit"
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "text-[var(--muted)]"
                }`}
              >
                <Pencil className="h-3 w-3" /> Edit
              </button>
            </div>

            <button
              type="button"
              onClick={() => downloadMarkdown(activeDoc)}
              className="bd-btn-ghost px-3 py-1.5 text-[11px]"
              title="Download Markdown (.md)"
            >
              <Download className="h-3 w-3" /> .md
            </button>
            <button
              type="button"
              onClick={() => downloadWordDoc(activeDoc)}
              className="bd-btn-ghost px-3 py-1.5 text-[11px]"
              title="Download Word document (.doc)"
            >
              <Download className="h-3 w-3" /> .doc
            </button>
            <button
              type="button"
              onClick={() => printPdf(activeDoc)}
              className="bd-btn-ghost px-3 py-1.5 text-[11px]"
              title="Print or Save as PDF"
            >
              <Printer className="h-3 w-3" /> PDF
            </button>
            <button
              type="button"
              onClick={() => handleDelete(activeDoc.id)}
              className="rounded-full p-2 text-[var(--faint)] transition hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
              aria-label="Delete document"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="bd-card overflow-hidden">
          <div className="grid h-[calc(100vh-11.5rem)] min-h-[520px] max-h-[820px] grid-cols-1 lg:grid-cols-12">
            {/* Desktop doc switcher rail */}
            <div className="hidden min-h-0 flex-col border-r border-[var(--border)] lg:col-span-3 lg:flex">
              <div className="border-b border-[var(--border)] p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--faint)]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Switch doc..."
                    className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--paper)] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[var(--ink)]"
                  />
                </div>
              </div>
              <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
                {filtered.map((doc) => {
                  const active = doc.id === activeDoc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => openDocument(doc)}
                      className={`w-full px-3.5 py-3 text-left transition ${
                        active
                          ? "bg-[var(--brand-soft)] shadow-[inset_2px_0_0_var(--ink)]"
                          : "hover:bg-[var(--panel)]/65"
                      }`}
                    >
                      <p className="truncate text-xs font-semibold text-[var(--ink)]">
                        {doc.title}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">{doc.folder}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main document canvas */}
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-7 sm:px-10 lg:col-span-9">
              {docMode === "edit" ? (
                <div className="mx-auto max-w-2xl space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      value={editDraft.title}
                      onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                      placeholder="Document title"
                      className="sm:col-span-2 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-base font-bold text-[var(--ink)] outline-none focus:border-[var(--ink)]"
                    />
                    <select
                      value={editDraft.folder}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, folder: e.target.value as DocFolder })
                      }
                      className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
                    >
                      {departments.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    value={editDraft.summary}
                    onChange={(e) => setEditDraft({ ...editDraft, summary: e.target.value })}
                    placeholder="Short summary"
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2 text-xs outline-none focus:border-[var(--ink)]"
                  />

                  <input
                    type="url"
                    value={editDraft.figmaUrl}
                    onChange={(e) => setEditDraft({ ...editDraft, figmaUrl: e.target.value })}
                    placeholder="Optional Figma link (https://www.figma.com/design/...)"
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2 text-xs outline-none focus:border-[var(--ink)]"
                  />

                  <textarea
                    rows={16}
                    value={editDraft.content}
                    onChange={(e) => setEditDraft({ ...editDraft, content: e.target.value })}
                    placeholder="Write in Markdown (## Headings, **bold**, *italic*, - [ ] checklist)..."
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 font-mono text-xs leading-relaxed outline-none focus:border-[var(--ink)]"
                  />

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDocMode("preview")}
                      className="bd-btn-ghost px-4 py-2 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="bd-btn px-5 py-2 text-xs"
                    >
                      <Save className="h-3.5 w-3.5" /> Save Changes
                    </button>
                  </div>
                </div>
              ) : (
                <article className="mx-auto max-w-2xl space-y-6">
                  <header className="space-y-2 border-b border-[var(--border)] pb-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={activeDoc.folder} tone="neutral" />
                      {savedNote && <StatusBadge label="Saved" tone="emerald" dot />}
                    </div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">
                      {activeDoc.title}
                    </h1>
                    {activeDoc.summary && (
                      <p className="text-sm leading-relaxed text-[var(--muted)]">
                        {activeDoc.summary}
                      </p>
                    )}
                    <p className="text-xs text-[var(--faint)]">
                      {activeDoc.authorName} · Updated {formatRelativeDate(activeDoc.updatedAt)}
                      {activeDoc.sharedWith.length > 0
                        ? ` · Shared with ${activeDoc.sharedWith.join(", ")}`
                        : ""}
                    </p>
                  </header>

                  {activeDoc.figmaUrl && isValidFigmaUrl(activeDoc.figmaUrl) && (
                    <FigmaEmbed url={activeDoc.figmaUrl} title={activeDoc.title} />
                  )}

                  <MarkdownView content={activeDoc.content} />
                </article>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---- Library Grid View ----
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Docs</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Specs, memos, and SOP playbooks — read cleanly, edit inline, or export to PDF / Word / Markdown.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="bd-btn px-4 py-2 text-xs"
        >
          <FilePlus2 className="h-3.5 w-3.5" /> New Doc
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedFolders([])}
            className={`bd-chip px-3.5 py-1.5 text-xs ${
              selectedFolders.length === 0
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
            }`}
          >
            All ({docs.length})
          </button>
          {departments.map((f) => {
            const on = selectedFolders.includes(f);
            return (
              <button
                key={f}
                type="button"
                onClick={() => toggleFolder(f)}
                className={`bd-chip px-3.5 py-1.5 text-xs ${
                  on
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
                }`}
              >
                <FolderOpen className="h-3 w-3" /> {f}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_WORKSPACE_SETTINGS_EVENT))}
            className="bd-chip border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-[11px] text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Manage departments
          </button>
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-3.5 w-3.5 text-[var(--faint)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search docs..."
            className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--panel)] py-2 pl-9 pr-4 text-xs outline-none focus:border-[var(--ink)]"
          />
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              onClick={() => openDocument(doc)}
              className="bd-card group cursor-pointer p-5 transition hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--panel)] text-[var(--ink)]">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="flex items-center gap-1.5">
                  {isValidFigmaUrl(doc.figmaUrl) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink)]">
                      <FigmaIcon className="h-3 w-3" /> Figma
                    </span>
                  )}
                  <StatusBadge label={doc.folder} tone="neutral" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(doc.id);
                    }}
                    className="rounded-full p-1 text-[var(--faint)] opacity-0 hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] group-hover:opacity-100"
                    aria-label="Delete document"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="mt-3 text-sm font-extrabold text-[var(--ink)]">{doc.title}</h3>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--muted)]">{doc.summary}</p>
              <p className="mt-4 text-[11px] font-semibold text-[var(--faint)]">
                {doc.authorName} · {formatRelativeDate(doc.updatedAt)}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="bd-card">
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No matching docs"
            description="Start from an SOP template (PRD, Design Spec, Executive Memo, Playbook) or clear your search."
            action={
              <button
                onClick={() => setCreateOpen(true)}
                className="bd-btn px-4 py-2 text-xs"
              >
                Create from template
              </button>
            }
          />
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Team Document"
        description="Pick an SOP template to auto-fill structure and department."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {SOP_TEMPLATES.map((tpl) => {
              const on = activeTemplate === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={`bd-chip px-3 py-1 text-[11px] ${
                    on
                      ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                      : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Document title"
              className="col-span-2 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
            />
            <select
              value={form.folder}
              onChange={(e) => setForm({ ...form, folder: e.target.value as DocFolder })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
            >
              {departments.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <input
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
            placeholder="Short summary"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
          />
          <input
            type="url"
            value={form.figmaUrl}
            onChange={(e) => setForm({ ...form, figmaUrl: e.target.value })}
            placeholder="Optional Figma link (https://www.figma.com/design/...)"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-xs outline-none"
          />
          <textarea
            required
            rows={7}
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            placeholder="Write document content in Markdown..."
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 font-mono text-xs outline-none"
          />
          {members.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleShare(m.fullName)}
                  className={`bd-chip px-3 py-1 text-[11px] ${
                    form.sharedWith.includes(m.fullName)
                      ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                      : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
                  }`}
                >
                  {m.fullName}
                </button>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="bd-btn px-5 py-2 text-xs">
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
