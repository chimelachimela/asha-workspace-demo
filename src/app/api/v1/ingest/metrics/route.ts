import { NextRequest, NextResponse } from "next/server";
import { getD1 } from "@/lib/cf-env";
import { applyD1Ingest } from "@/lib/d1-store";
import { ingestServerMetrics } from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orgSlug?: string;
    totalUsers?: number;
    activeUsers?: number;
    totalProjects?: number;
    storageUsedBytes?: number;
    storageFiles?: number;
  };

  const auth = await authenticateIngestRequest(req, body.orgSlug);
  if (!auth.ok || !auth.org) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  const payload = {
    totalUsers: typeof body.totalUsers === "number" ? body.totalUsers : undefined,
    activeUsers: typeof body.activeUsers === "number" ? body.activeUsers : undefined,
    totalProjects: typeof body.totalProjects === "number" ? body.totalProjects : undefined,
    storageUsedBytes:
      typeof body.storageUsedBytes === "number" ? body.storageUsedBytes : undefined,
    storageFiles: typeof body.storageFiles === "number" ? body.storageFiles : undefined,
  };

  if (auth.source === "d1" && auth.orgId) {
    const db = await getD1();
    if (db) {
      await applyD1Ingest(db, auth.orgId, "metrics", payload);
      return NextResponse.json({
        ok: true,
        kind: "metrics",
        persisted: "d1",
        orgSlug: auth.orgSlug,
        receivedAt: new Date().toISOString(),
        metrics: payload,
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
