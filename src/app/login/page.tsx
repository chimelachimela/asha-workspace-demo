"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Eye, EyeOff, Sparkles } from "lucide-react";
import type { WorkspaceCurrency } from "@/lib/types";
import { BrandLogo } from "@/components/BrandLogo";
import { useRole } from "@/components/RoleContext";

const CURRENCIES: WorkspaceCurrency[] = ["USD", "NGN", "GBP", "EUR"];
const SELF_HOST_URL =
  "https://github.com/chimelachimela/backdesk#self-host-on-your-own-cloudflare-account-0";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useRole();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [allowPublicSignup, setAllowPublicSignup] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [currency, setCurrency] = useState<WorkspaceCurrency>("USD");
  const [companyWebsite, setCompanyWebsite] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/config", { cache: "no-store" })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ allowPublicSignup?: boolean }>) : null
      )
      .then((json) => {
        if (active && json && typeof json.allowPublicSignup === "boolean") {
          setAllowPublicSignup(json.allowPublicSignup);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { fullName, email, password, orgName, currency, companyWebsite }
          : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Authentication failed. Please try again.");
        return;
      }

      await refreshUser();
      router.replace("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleEnterDemo = async () => {
    setError("");
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo: true }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error || "Could not start demo session.");
        return;
      }
      await refreshUser();
      router.replace("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="bd-card bd-page-fade w-full max-w-md p-8">
        <div className="flex flex-col items-center text-center">
          <h1 className="sr-only">backdesk</h1>
          <BrandLogo
            variant="backdesk"
            className="h-7 w-7"
            suffix="backdesk"
            suffixClassName="text-[20px] font-extrabold text-[var(--ink)]"
          />
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            One calm desk for your product&apos;s metrics, tasks, docs, finance, and support.
          </p>
        </div>

        {/* Sign In / Create Account segmented toggle */}
        <div className="mt-6 grid grid-cols-2 rounded-full border border-[var(--border-strong)] bg-[var(--paper)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError("");
            }}
            className={`rounded-full py-1.5 text-xs font-bold transition ${
              mode === "signin"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
            }}
            className={`rounded-full py-1.5 text-xs font-bold transition ${
              mode === "signup"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Create Account
          </button>
        </div>

        {mode === "signup" && !allowPublicSignup ? (
          <div className="mt-5 space-y-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] p-5 text-center">
            <p className="text-sm font-bold text-[var(--ink)]">
              Showcase &amp; Demo Instance
            </p>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              Public account signups are turned off on this link. Explore instantly with the 1-click demo, or run your own private copy of Backdesk free.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleEnterDemo}
                disabled={demoLoading}
                className="bd-btn w-full py-2.5 text-xs disabled:opacity-60"
              >
                {demoLoading ? "Opening demo..." : "Enter Demo Workspace"}
                {!demoLoading && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
              <a
                href={SELF_HOST_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="bd-btn-ghost w-full py-2.5 text-xs"
              >
                Self-host free on Cloudflare
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {error && (
              <div className="rounded-[14px] bg-[var(--danger)]/12 px-4 py-2.5 text-xs font-semibold text-[var(--danger)]">
                {error}
              </div>
            )}

            {mode === "signup" && (
              <>
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="companyWebsite">Company Website</label>
                  <input
                    id="companyWebsite"
                    name="companyWebsite"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--ink)]">Full name</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Adaeze Okafor"
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--ink)]">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--ink)]">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={mode === "signup" ? 8 : 1}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "At least 8 characters" : "Enter password"}
                  className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] py-2.5 pl-4 pr-10 text-sm outline-none focus:border-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === "signup" && (
              <div className="grid grid-cols-[1fr_104px] gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--ink)]">
                    Product / Org name
                  </label>
                  <input
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Acme Studio"
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--ink)]">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as WorkspaceCurrency)}
                    className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || demoLoading}
              className="bd-btn w-full py-3 text-sm disabled:opacity-60"
            >
              {loading
                ? mode === "signup"
                  ? "Creating workspace..."
                  : "Signing in..."
                : mode === "signup"
                  ? "Create Workspace"
                  : "Sign In"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        )}

        <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-[var(--faint)]">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <span>or explore without an account</span>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        <button
          type="button"
          onClick={handleEnterDemo}
          disabled={loading || demoLoading}
          className="bd-btn-ghost w-full py-2.5 text-xs disabled:opacity-60"
        >
          {demoLoading ? "Opening demo..." : "Enter Demo Workspace"}
        </button>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[var(--faint)]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Portfolio Demo · Sample Data available anytime</span>
        </div>
      </div>
    </div>
  );
}
