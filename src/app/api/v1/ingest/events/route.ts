import { NextRequest, NextResponse } from "next/server";
import { ingestServerEvent } from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orgSlug?: string;
    path?: string;
    feature?: string;
    durationSeconds?: number;
  };

  const auth = authenticateIngestRequest(req, body.orgSlug);
  if (!auth.ok || !auth.org) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  const path = String(body.path || "").trim();
  if (!path) {
    return NextResponse.json(
      { ok: false, error: "Field 'path' is required (e.g. '/editor')." },
      { status: 400 }
    );
  }

  const event = ingestServerEvent(auth.org, {
    path,
    feature: body.feature ? String(body.feature) : undefined,
    durationSeconds: Number(body.durationSeconds || 0),
  });

  return NextResponse.json({
    ok: true,
    kind: "events",
    orgSlug: auth.org.workspace.slug,
    receivedAt: new Date().toISOString(),
    event,
  });
}
