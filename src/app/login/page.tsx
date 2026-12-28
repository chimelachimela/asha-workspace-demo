"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { AshaLogo } from "@/components/AshaLogo";
import { useRole } from "@/components/RoleContext";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useRole();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleEnterDemo = async () => {
    setError("");
    setLoading(true);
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
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="asha-card asha-page-fade w-full max-w-sm p-8">
        <div className="flex flex-col items-center text-center">
          <h1 className="sr-only">backdesk</h1>
          <AshaLogo
            className="h-7 w-auto"
            showWorkspace
            suffix="backdesk"
            workspaceClassName="text-[20px]"
          />
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
            Explore the interactive workspace as Founder — switch to Ops or Member anytime from the sidebar.
          </p>
        </div>

        <div className="mt-7 space-y-4">
          {error && (
            <div className="rounded-[14px] bg-[var(--danger)]/12 px-4 py-2.5 text-xs font-semibold text-[var(--danger)]">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleEnterDemo}
            disabled={loading}
            className="asha-btn w-full py-3.5 text-sm disabled:opacity-60"
          >
            {loading ? "Opening workspace..." : "Enter Demo Workspace"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>

          <p className="text-center text-xs text-[var(--faint)]">
            No password required. Edits stay safely in your browser.
          </p>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[var(--border)] pt-4 text-[11px] font-medium text-[var(--faint)]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Portfolio Demo · Sample Data</span>
        </div>
      </div>
    </div>
  );
}
