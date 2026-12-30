import { NextRequest, NextResponse } from "next/server";
import { getD1 } from "@/lib/cf-env";
import { applyD1Ingest } from "@/lib/d1-store";
import { ingestServerMetrics } from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";
import type { CustomKpiMetric } from "@/lib/types";

function sanitizeCustomMetrics(
  raw: unknown
): Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === "string" ? rec.label.trim() : "";
    const value =
      typeof rec.value === "number"
        ? Number.isFinite(rec.value)
          ? rec.value
          : null
        : typeof rec.value === "string"
          ? rec.value.trim()
          : null;
    if (!label || value === null || value === "") continue;
    out.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : undefined,
      label,
      value,
      sub: typeof rec.sub === "string" && rec.sub.trim() ? rec.sub.trim() : undefined,
      detail: typeof rec.detail === "string" && rec.detail.trim() ? rec.detail.trim() : undefined,
      href: typeof rec.href === "string" && rec.href.trim() ? rec.href.trim() : undefined,
      pct: typeof rec.pct === "number" && Number.isFinite(rec.pct) ? rec.pct : undefined,
    });
  }
  return out.slice(0, 12);
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orgSlug?: string;
    totalUsers?: number;
    activeUsers?: number;
    customMetrics?: unknown;
    totalProjects?: number;
    storageUsedBytes?: number;
    storageFiles?: number;
  };

  const auth = await authenticateIngestRequest(req, body.orgSlug);
  if (!auth.ok || !auth.org) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  const customMetrics = sanitizeCustomMetrics(body.customMetrics);
  const payload = {
    totalUsers: typeof body.totalUsers === "number" ? body.totalUsers : undefined,
    activeUsers: typeof body.activeUsers === "number" ? body.activeUsers : undefined,
    ...(customMetrics.length > 0 ? { customMetrics } : {}),
    totalProjects: typeof body.totalProjects === "number" ? body.totalProjects : undefined,
    storageUsedBytes:
      typeof body.storageUsedBytes === "number" ? body.storageUsedBytes : undefined,
    storageFiles: typeof body.storageFiles === "number" ? body.storageFiles : undefined,
  };

  if (auth.source === "d1" && auth.orgId) {
    const db = await getD1();
    if (db) {
      const result = await applyD1Ingest(db, auth.orgId, "metrics", payload);
      if (result && "rateLimited" in result) {
        return NextResponse.json(
          {
            ok: false,
            error: `Daily free-tier ingest limit (${result.limit} events/day) reached for this organization. Self-host Backdesk on your own Cloudflare account or batch metrics hourly.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json({
        ok: true,
        kind: "metrics",
        persisted: "d1",
        orgSlug: auth.orgSlug,
        receivedAt: new Date().toISOString(),
        metrics: result?.data ?? payload,
      });
    }
  }

  const metrics = ingestServerMetrics(auth.org, payload);
  return NextResponse.json({
    ok: true,
    kind: "metrics",
    persisted: "demo",
    orgSlug: auth.org.workspace.slug,
    receivedAt: new Date().toISOString(),
    metrics,
  });
}
