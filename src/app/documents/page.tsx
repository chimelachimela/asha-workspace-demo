"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FilePlus2, FileText, FolderOpen, Layers, Trash2 } from "lucide-react";
import {
  addDocument,
  deleteDocument,
  DEMO_RESET_EVENT,
  loadDemoState,
} from "@/lib/demo-client-store";
import { FigmaEmbed, isValidFigmaUrl } from "@/components/FigmaEmbed";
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
    content: `## Purpose\n- When to use this SOP:\n\n## Owner & Frequency\n- Owner:\n- Cadence:\n\n## Step-by-Step Procedure\n1. Step one\n2. Step two\n3. Step three\n\n## Definition of Done\n- Checklist:`,
  },
];

export default function DocumentsPage() {
  const { user } = useRole();
  const [docs, setDocs] = useState<TeamDocument[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [selectedFolders, setSelectedFolders] = useState<DocFolder[]>([]);
  const [readerDoc, setReaderDoc] = useState<TeamDocument | null>(null);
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
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    const onReset = () => void load();
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
    };
  }, [load]);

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
    addDocument(payload);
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
    load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/documents?id=${id}`, { method: "DELETE" }).catch(() => null);
    deleteDocument(id);
    if (readerDoc?.id === id) setReaderDoc(null);
    load();
  };

  const filtered =
    selectedFolders.length === 0
      ? docs
      : docs.filter((d) => selectedFolders.includes(d.folder));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Docs</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Ordered by Agile product flow — use SOP templates for PRDs, design specs, memos, and playbooks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="asha-btn px-4 py-2 text-xs"
        >
          <FilePlus2 className="h-3.5 w-3.5" /> New Doc
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedFolders([])}
          className={`asha-chip px-3.5 py-1.5 text-xs ${
            selectedFolders.length === 0
              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
              : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
          }`}
        >
          All
        </button>
        {AGILE_DEPARTMENTS.map((f) => {
          const on = selectedFolders.includes(f);
          return (
            <button
              key={f}
              type="button"
              onClick={() => toggleFolder(f)}
              className={`asha-chip px-3.5 py-1.5 text-xs ${
                on
                  ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                  : "border border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)]"
              }`}
            >
              <FolderOpen className="h-3 w-3" /> {f}
            </button>
          );
        })}
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              onClick={() => setReaderDoc(doc)}
              className="asha-card group cursor-pointer p-5 transition hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--panel)] text-[var(--ink)]">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="flex items-center gap-1.5">
                  {isValidFigmaUrl(doc.figmaUrl) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink)]">
                      <Layers className="h-2.5 w-2.5" /> Figma
                    </span>
                  )}
                  <StatusBadge label={doc.folder} tone="neutral" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(doc.id);
                    }}
                    className="rounded-full p-1 text-[var(--faint)] opacity-0 hover:bg-[#ff6a3d]/10 hover:text-[#ff6a3d] group-hover:opacity-100"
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
        <div className="asha-card">
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No docs in this folder"
            description="Start from an SOP template (PRD, Design Spec, Executive Memo, Playbook) — saved locally in this demo."
            action={
              <button
                onClick={() => setCreateOpen(true)}
                className="asha-btn px-4 py-2 text-xs"
              >
                Create from template
              </button>
            }
          />
        </div>
      )}

      <Modal
        open={Boolean(readerDoc)}
        onClose={() => setReaderDoc(null)}
        title={readerDoc?.title || ""}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          {readerDoc?.figmaUrl && isValidFigmaUrl(readerDoc.figmaUrl) && (
            <FigmaEmbed url={readerDoc.figmaUrl} title={readerDoc.title} />
          )}
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--ink)]">
            {readerDoc?.content}
          </pre>
        </div>
      </Modal>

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
                  className={`asha-chip px-3 py-1 text-[11px] ${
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
              {AGILE_DEPARTMENTS.map((f) => (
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
            placeholder="Write document content..."
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-3 font-mono text-xs outline-none"
          />
          {members.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleShare(m.fullName)}
                  className={`asha-chip px-3 py-1 text-[11px] ${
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
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="asha-btn px-5 py-2 text-xs">
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
