"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Check,
  CheckSquare,
  ChevronDown,
  FileText,
  FolderOpen,
  Headphones,
  LogOut,
  Mail,
  Menu,
  Plug,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  Upload,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { STACK_LABELS } from "@/lib/agent-setup-kit";
import {
  addWorkspaceDepartment,
  clearCloudWorkspace,
  CLOUD_SYNC_EVENT,
  createOrganizationAsync,
  deleteWorkspaceDepartment,
  DEMO_RESET_EVENT,
  DEMO_UPDATED_EVENT,
  getCloudSyncState,
  getWorkspaceDepartments,
  loadDemoState,
  loadMultiOrgStore,
  OPEN_WORKSPACE_SETTINGS_EVENT,
  resetDemoState,
  retryCloudSync,
  switchActiveOrg,
  updateWorkspaceConfig,
  type CloudSyncState,
} from "@/lib/demo-client-store";
import type { TechStackPreset, UserRole, WorkspaceCurrency } from "@/lib/types";
import { cn, isFullAccessRole, ROLE_META } from "@/lib/utils";
import { BrandLogo } from "./BrandLogo";
import { CommandPalette } from "./CommandPalette";
import { Modal } from "./Modal";
import { useRole } from "./RoleContext";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_MAP: Record<string, NavItem> = {
  overview: { label: "Overview", href: "/", icon: BarChart3 },
  tasks: { label: "Tasks", href: "/tasks", icon: CheckSquare },
  reports: { label: "Reports", href: "/reports", icon: FileText },
  docs: { label: "Docs", href: "/documents", icon: FolderOpen },
  finance: { label: "Finance", href: "/finance", icon: Wallet },
  clients: { label: "Clients", href: "/clients", icon: Users },
  support: { label: "Support", href: "/support", icon: Headphones },
  email: { label: "Email", href: "/campaigns", icon: Mail },
  team: { label: "Team", href: "/team", icon: UserCog },
  connections: { label: "Connections", href: "/connections", icon: Plug },
};

const ROLE_NAV_ORDER: Record<UserRole, string[]> = {
  founder: [
    "overview",
    "tasks",
    "reports",
    "docs",
    "finance",
    "clients",
    "support",
    "email",
    "team",
    "connections",
  ],
  admin: [
    "overview",
    "tasks",
    "reports",
    "docs",
    "finance",
    "clients",
    "support",
    "email",
    "team",
    "connections",
  ],
  ops_lead: [
    "overview",
    "tasks",
    "support",
    "reports",
    "docs",
    "clients",
    "email",
    "finance",
    "team",
    "connections",
  ],
  member: ["tasks", "support", "reports", "docs", "team", "overview"],
};

const VIEW_AS_OPTIONS: { id: "full" | "ops_lead" | "member"; label: string }[] = [
  { id: "full", label: "Founder/Admin" },
  { id: "ops_lead", label: "Ops" },
  { id: "member", label: "Member" },
];

const STACK_OPTIONS: TechStackPreset[] = [
  "generic",
  "nextjs",
  "react-vite",
  "node-express",
  "python-fastapi",
];

const CURRENCY_OPTIONS: WorkspaceCurrency[] = ["NGN", "USD", "GBP", "EUR"];

interface OrgSummary {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  currency: WorkspaceCurrency;
  logoDataUrl?: string;
  logoAutoInvertDark?: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, actualRole, meta, previewRole, setPreviewRole } = useRole();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [justReset, setJustReset] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState("org_asha");
  const [orgs, setOrgs] = useState<OrgSummary[]>([
    {
      id: "org_asha",
      slug: "asha-studio",
      name: "Asha",
      tagline: "Product Operations",
      currency: "NGN",
    },
  ]);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [newOrgOpen, setNewOrgOpen] = useState(false);
  const [newOrgBusy, setNewOrgBusy] = useState(false);
  const [newOrgError, setNewOrgError] = useState("");
  const [syncState, setSyncState] = useState<CloudSyncState>("idle");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [departmentsList, setDepartmentsList] = useState<string[]>([]);
  const [newDeptName, setNewDeptName] = useState("");
  const [settingsForm, setSettingsForm] = useState<{
    name: string;
    tagline: string;
    currency: WorkspaceCurrency;
    logoDataUrl: string;
    logoAutoInvertDark: boolean;
  }>({
    name: "Asha",
    tagline: "Product Operations",
    currency: "NGN",
    logoDataUrl: "",
    logoAutoInvertDark: true,
  });
  const [newOrgForm, setNewOrgForm] = useState({
    name: "",
    tagline: "",
    currency: "USD" as WorkspaceCurrency,
    stack: "generic" as TechStackPreset,
  });

  const openBrandingSettings = () => {
    const state = loadDemoState();
    const ws = state.workspace;
    setLogoError("");
    setNewDeptName("");
    setDepartmentsList(getWorkspaceDepartments(state));
    setSettingsForm({
      name: ws.name,
      tagline: ws.tagline,
      currency: ws.currency,
      logoDataUrl: ws.logoDataUrl || "",
      logoAutoInvertDark: ws.logoAutoInvertDark !== false,
    });
    setOrgMenuOpen(false);
    setSettingsOpen(true);
  };

  useEffect(() => {
    const syncOrgs = () => {
      const store = loadMultiOrgStore();
      setActiveOrgId(store.activeOrgId);
      setOrgs(
        store.orgs.map((o) => ({
          id: o.workspace.id,
          slug: o.workspace.slug,
          name: o.workspace.name,
          tagline: o.workspace.tagline,
          currency: o.workspace.currency,
          logoDataUrl: o.workspace.logoDataUrl,
          logoAutoInvertDark: o.workspace.logoAutoInvertDark,
        }))
      );
    };
    const onOpenSettings = () => openBrandingSettings();
    const onSyncState = () => setSyncState(getCloudSyncState());
    const id = window.setTimeout(() => {
      syncOrgs();
      onSyncState();
    }, 0);
    window.addEventListener(DEMO_RESET_EVENT, syncOrgs);
    window.addEventListener(DEMO_UPDATED_EVENT, syncOrgs);
    window.addEventListener(CLOUD_SYNC_EVENT, onSyncState);
    window.addEventListener(OPEN_WORKSPACE_SETTINGS_EVENT, onOpenSettings);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, syncOrgs);
      window.removeEventListener(DEMO_UPDATED_EVENT, syncOrgs);
      window.removeEventListener(CLOUD_SYNC_EVENT, onSyncState);
      window.removeEventListener(OPEN_WORKSPACE_SETTINGS_EVENT, onOpenSettings);
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setDrawerOpen(false);
        setOrgMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  const activeOrg = orgs.find((o) => o.id === activeOrgId) || orgs[0];
  const workspaceName = activeOrg?.name || "Asha";

  const isPreviewingMember = isFullAccessRole(actualRole) && previewRole === "member";
  const memberOrder = [
    "tasks",
    "support",
    "reports",
    "docs",
    ...(meta.canAccessEmail || isPreviewingMember ? ["email"] : []),
    ...(meta.canAccessFinance || isPreviewingMember ? ["finance"] : []),
    "team",
    "overview",
  ];
  const navItems = (role === "member" ? memberOrder : ROLE_NAV_ORDER[role]).map(
    (k) => NAV_MAP[k]
  );
  const currentPageLabel =
    Object.values(NAV_MAP).find((n) =>
      n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)
    )?.label ?? `${workspaceName.toLowerCase()} backdesk`;

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    clearCloudWorkspace();
    setPreviewRole(null);
    router.replace("/login");
    router.refresh();
  };

  const handleResetDemo = () => {
    resetDemoState();
    setJustReset(true);
    setTimeout(() => setJustReset(false), 1800);
  };

  const handleSwitchOrg = (orgId: string) => {
    switchActiveOrg(orgId);
    setOrgMenuOpen(false);
    setDrawerOpen(false);
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgForm.name.trim()) return;
    setNewOrgBusy(true);
    setNewOrgError("");
    const res = await createOrganizationAsync(newOrgForm);
    setNewOrgBusy(false);
    if (res.error) {
      setNewOrgError(res.error);
      return;
    }
    setNewOrgOpen(false);
    setOrgMenuOpen(false);
    setDrawerOpen(false);
    setNewOrgForm({
      name: "",
      tagline: "",
      currency: "USD",
      stack: "generic",
    });
    router.push("/");
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLogoError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      setLogoError("Logo file must be 500 KB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSettingsForm((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.onerror = () => setLogoError("Could not read image file.");
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateWorkspaceConfig({
      name: settingsForm.name,
      tagline: settingsForm.tagline,
      currency: settingsForm.currency,
      logoDataUrl: settingsForm.logoDataUrl,
      logoAutoInvertDark: settingsForm.logoAutoInvertDark,
    });
    setSettingsOpen(false);
  };

  const renderBrandLockup = (
    name: string,
    logoDataUrl?: string,
    logoAutoInvertDark?: boolean
  ) => {
    if (logoDataUrl) {
      return (
        <span className="inline-flex min-w-0 items-center gap-2">
          <img
            src={logoDataUrl}
            alt={name}
            className={cn(
              "h-6 w-auto max-w-[116px] shrink-0 object-contain",
              logoAutoInvertDark !== false && "dark:invert"
            )}
          />
          <span className="shrink-0 text-[15px] font-semibold lowercase leading-none tracking-tight text-[var(--muted)]">
            backdesk
          </span>
        </span>
      );
    }
    if (name.toLowerCase() === "asha") {
      return (
        <BrandLogo
          variant="asha"
          className="h-5 w-auto"
          suffix="backdesk"
          suffixClassName="text-[15px] pb-[2.5px] text-[var(--muted)]"
        />
      );
    }
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[17px] font-extrabold lowercase leading-none tracking-tight text-[var(--ink)]">
          {name}
        </span>
        <span className="shrink-0 text-[14.5px] font-semibold lowercase leading-none tracking-tight text-[var(--muted)]">
          backdesk
        </span>
      </span>
    );
  };

  const SidebarInner = (
    <div className="flex h-full flex-col gap-4 px-4 py-6">
      {/* Brand + Multi-Tenant Org Switcher (vertically centered lockup) */}
      <div className="relative px-1">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOrgMenuOpen((prev) => !prev)}
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[14px] px-2 py-1.5 text-left transition hover:bg-[var(--brand-soft)]/70"
            aria-expanded={orgMenuOpen}
            aria-label="Switch organization or customize branding"
          >
            {renderBrandLockup(
              workspaceName,
              activeOrg?.logoDataUrl,
              activeOrg?.logoAutoInvertDark
            )}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 shrink-0 text-[var(--faint)] transition-transform",
                orgMenuOpen && "rotate-180 text-[var(--ink)]"
              )}
            />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-xl p-1.5 text-[var(--muted)] hover:bg-[var(--brand-soft)] md:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {orgMenuOpen && (
          <div className="absolute left-1 right-1 top-12 z-50 rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-xl">
            <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--faint)]">
              Workspaces
            </p>
            <div className="max-h-48 space-y-0.5 overflow-y-auto">
              {orgs.map((o) => {
                const isActive = o.id === activeOrgId;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleSwitchOrg(o.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-xs transition",
                      isActive
                        ? "bg-[var(--brand-soft)] font-bold text-[var(--ink)]"
                        : "font-medium text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--ink)]"
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {o.name}
                      <span className="ml-1.5 text-[10px] font-medium text-[var(--faint)]">
                        {o.currency}
                      </span>
                    </span>
                    {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--ok)]" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 space-y-0.5 border-t border-[var(--border)] pt-1">
              <button
                type="button"
                onClick={openBrandingSettings}
                className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-xs font-semibold text-[var(--muted)] transition hover:bg-[var(--paper)] hover:text-[var(--ink)]"
              >
                <Settings className="h-3.5 w-3.5" />
                Branding & Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrgMenuOpen(false);
                  setNewOrgOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--paper)]"
              >
                <Plus className="h-3.5 w-3.5" />
                New Organization
              </button>
            </div>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Main">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

          const previewDeptTag = isPreviewingMember
            ? item.href === "/campaigns"
              ? "Only Marketing sees"
              : item.href === "/finance"
                ? "Only Finance sees"
                : null
            : null;

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              onClick={() => setDrawerOpen(false)}
              className={cn(
                "relative flex min-h-[44px] items-center gap-3.5 rounded-[14px] px-4 text-[14.5px] transition",
                active
                  ? "bg-[var(--brand-soft)] font-bold text-[var(--brand)] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--brand)_25%,transparent)] before:absolute before:-left-4 before:top-2.5 before:bottom-2.5 before:w-1 before:rounded-r before:bg-[var(--brand)]"
                  : "font-semibold text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--ink)]"
              )}
            >
              <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={active ? 2.1 : 1.75} />
              <span>{item.label}</span>
              {previewDeptTag && (
                <span className="ml-auto whitespace-nowrap rounded-full border border-[var(--border)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--faint)]">
                  {previewDeptTag}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="flex w-full items-center justify-between rounded-[14px] border border-[var(--border)] bg-[var(--paper)] px-3.5 py-2.5 text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Jump
          </span>
          <kbd className="rounded-md bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-bold">
            ⌘K
          </kbd>
        </button>

        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--paper)] p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-bold text-[var(--accent-contrast)]">
              {(user?.fullName || "A").charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-bold text-[var(--ink)]">
                {user?.fullName || "Adaeze Okafor"}
              </p>
              <p className="truncate text-[11px] font-medium text-[var(--faint)]">
                {previewRole && previewRole !== actualRole
                  ? `Viewing: ${(ROLE_META[role] ?? ROLE_META.member).label}`
                  : (ROLE_META[role] ?? ROLE_META.member).label}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Back to demo login"
              aria-label="Sign out"
              className="rounded-xl p-1.5 text-[var(--muted)] transition hover:bg-[var(--brand-soft)] hover:text-[var(--danger)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>

          {isFullAccessRole(actualRole) && (
            <div className="mt-3 border-t border-[var(--border)] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--faint)]">
                  View as
                </span>
                {previewRole && previewRole !== actualRole && (
                  <button
                    type="button"
                    onClick={() => setPreviewRole(null)}
                    className="text-[10px] font-bold text-[#7b17e8] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="grid grid-cols-[1.6fr_0.85fr_1fr] gap-1">
                {VIEW_AS_OPTIONS.map((opt) => {
                  const active = opt.id === "full" ? isFullAccessRole(role) : role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setPreviewRole(opt.id === "full" ? null : opt.id)
                      }
                      className={cn(
                        "whitespace-nowrap rounded-[9px] py-1 text-[10.5px] font-bold transition",
                        active
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "text-[var(--muted)] hover:bg-[var(--brand-soft)] hover:text-[var(--ink)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {user?.isDemo === false ? (
          <div className="flex items-center justify-between px-1.5 text-[10.5px] font-medium text-[var(--faint)]">
            <span>Cloud Sync</span>
            {syncState === "error" ? (
              <button
                type="button"
                onClick={() => void retryCloudSync()}
                className="font-semibold text-[var(--danger)] hover:underline"
              >
                Sync failed · Retry
              </button>
            ) : (
              <span className={syncState === "saving" ? "text-[var(--warn)]" : "text-[var(--ok)]"}>
                {syncState === "saving" ? "Saving..." : "Synced"}
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between px-1.5 text-[10.5px] font-medium text-[var(--faint)]">
            <span>Portfolio Demo · Sample Data</span>
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1 font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]"
              title="Restore default sample data"
            >
              <RotateCcw className="h-3 w-3" />
              {justReset ? "Reset!" : "Reset"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[256px_minmax(0,1fr)]">
      <header className="sticky top-0 z-30 grid grid-cols-[44px_1fr_44px] items-center border-b border-[var(--border)] bg-[var(--paper)]/90 px-3 py-3 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          className="grid h-9 w-9 place-items-center rounded-[10px] border border-[var(--border)] bg-[var(--panel)] text-[var(--ink)]"
        >
          <Menu className="h-5 w-5" />
        </button>
        <p className="text-center text-[15px] font-bold tracking-tight text-[var(--ink)]">
          {currentPageLabel}
        </p>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Search workspace"
          className="grid h-9 w-9 place-items-center justify-self-end rounded-[10px] border border-[var(--border)] bg-[var(--panel)] text-[var(--ink)]"
        >
          <Search className="h-4 w-4" />
        </button>
      </header>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-[min(78vw,272px)] border-r border-[var(--border)] bg-[var(--panel)] transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] md:sticky md:top-0 md:z-auto md:h-screen md:w-auto md:translate-x-0",
          drawerOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        )}
        aria-label="Menu"
      >
        {SidebarInner}
      </aside>

      <main
        key={`${activeOrgId}-${pathname}`}
        className="bd-page-fade min-w-0 px-4 py-6 sm:px-6 md:px-10 md:py-10"
      >
        <div className="mx-auto max-w-[1040px]">{children}</div>
      </main>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />

      {/* Shared Branding & Workspace Settings Modal (Logo upload + name + currency) */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Branding & Settings"
        description="Upload your product logo and customize how Backdesk displays your workspace."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Brand logo (SVG, PNG, JPG, WebP · max 500 KB)
            </label>
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--paper)] px-4 py-3.5">
              {renderBrandLockup(
                settingsForm.name || "Brand",
                settingsForm.logoDataUrl || undefined,
                settingsForm.logoAutoInvertDark
              )}
              <span className="text-[10.5px] font-medium text-[var(--faint)]">Live preview</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="bd-btn-ghost cursor-pointer px-3.5 py-2 text-xs">
                <Upload className="h-3.5 w-3.5" />
                {settingsForm.logoDataUrl ? "Replace logo" : "Upload logo"}
                <input
                  type="file"
                  accept="image/svg+xml,image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {settingsForm.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setSettingsForm((prev) => ({ ...prev, logoDataUrl: "" }))}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>

            {logoError && (
              <p className="text-xs font-semibold text-[var(--danger)]">{logoError}</p>
            )}

            <label className="flex items-center gap-2 pt-0.5 text-xs text-[var(--muted)]">
              <input
                type="checkbox"
                checked={settingsForm.logoAutoInvertDark}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    logoAutoInvertDark: e.target.checked,
                  }))
                }
                className="rounded border-[var(--border-strong)]"
              />
              Auto-invert monochrome logo in dark mode
            </label>
            <p className="text-[11px] text-[var(--faint)]">
              Turn off for colored logos or logos with a solid background.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Departments
            </label>
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--paper)] p-2.5">
              {departmentsList.map((dept) => (
                <span
                  key={dept}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]"
                >
                  {dept}
                  {departmentsList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDepartmentsList(deleteWorkspaceDepartment(dept))}
                      aria-label={`Remove ${dept} department`}
                      className="text-[var(--faint)] transition hover:text-[var(--danger)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (newDeptName.trim()) {
                      setDepartmentsList(addWorkspaceDepartment(newDeptName));
                      setNewDeptName("");
                    }
                  }
                }}
                placeholder="Add department (e.g. Sales, Legal)"
                className="flex-1 rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3.5 py-2 text-xs outline-none focus:border-[var(--ink)]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newDeptName.trim()) return;
                  setDepartmentsList(addWorkspaceDepartment(newDeptName));
                  setNewDeptName("");
                }}
                className="bd-btn-ghost shrink-0 px-3.5 py-2 text-xs"
              >
                Add
              </button>
            </div>
            <p className="text-[11px] text-[var(--faint)]">
              Syncs automatically across Team, Tasks, and Docs.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Workspace / Product name
            </label>
            <input
              required
              value={settingsForm.name}
              onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
              placeholder="e.g. Acme, Studio, Asha"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Tagline
            </label>
            <input
              value={settingsForm.tagline}
              onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
              placeholder="e.g. Product Operations"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Display currency
            </label>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCY_OPTIONS.map((cur) => {
                const active = settingsForm.currency === cur;
                return (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, currency: cur })}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "border-[var(--border-strong)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {cur}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="bd-btn px-5 py-2 text-xs">
              Save branding
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={newOrgOpen}
        onClose={() => setNewOrgOpen(false)}
        title="Create Organization Backdesk"
        description="Spin up a fresh, stack-agnostic Backdesk workspace and grab your Agent Setup Kit."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Product / Organization name
            </label>
            <input
              required
              value={newOrgForm.name}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, name: e.target.value })}
              placeholder="e.g. Acme Studio, Pulse API"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Tagline (optional)
            </label>
            <input
              value={newOrgForm.tagline}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, tagline: e.target.value })}
              placeholder="e.g. Operations & Growth"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink)]">
                Currency
              </label>
              <select
                value={newOrgForm.currency}
                onChange={(e) =>
                  setNewOrgForm({
                    ...newOrgForm,
                    currency: e.target.value as WorkspaceCurrency,
                  })
                }
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink)]">
                Tech stack
              </label>
              <select
                value={newOrgForm.stack}
                onChange={(e) =>
                  setNewOrgForm({
                    ...newOrgForm,
                    stack: e.target.value as TechStackPreset,
                  })
                }
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
              >
                {STACK_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {STACK_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {newOrgError && (
            <p className="text-xs font-semibold text-[var(--danger)]">{newOrgError}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewOrgOpen(false)}
              className="bd-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={newOrgBusy}
              className="bd-btn px-5 py-2 text-xs disabled:opacity-60"
            >
              {newOrgBusy ? "Creating..." : "Create & Connect"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
