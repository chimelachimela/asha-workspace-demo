import { NextRequest, NextResponse } from "next/server";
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

  const auth = authenticateIngestRequest(req, body.orgSlug);
  if (!auth.ok || !auth.org) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  const metrics = ingestServerMetrics(auth.org, {
    totalUsers: typeof body.totalUsers === "number" ? body.totalUsers : undefined,
    activeUsers: typeof body.activeUsers === "number" ? body.activeUsers : undefined,
    totalProjects: typeof body.totalProjects === "number" ? body.totalProjects : undefined,
    storageUsedBytes:
      typeof body.storageUsedBytes === "number" ? body.storageUsedBytes : undefined,
    storageFiles: typeof body.storageFiles === "number" ? body.storageFiles : undefined,
  });

  return NextResponse.json({
    ok: true,
    kind: "metrics",
    orgSlug: auth.org.workspace.slug,
    receivedAt: new Date().toISOString(),
    metrics,
  });
}
