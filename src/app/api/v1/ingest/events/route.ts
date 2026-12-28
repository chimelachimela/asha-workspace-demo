import { NextRequest, NextResponse } from "next/server";
import { getD1 } from "@/lib/cf-env";
import { applyD1Ingest } from "@/lib/d1-store";
import { ingestServerEvent } from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orgSlug?: string;
    path?: string;
    feature?: string;
    durationSeconds?: number;
  };

  const auth = await authenticateIngestRequest(req, body.orgSlug);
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

  const payload = {
    path,
    feature: body.feature ? String(body.feature) : undefined,
    durationSeconds: Number(body.durationSeconds || 0),
  };

  if (auth.source === "d1" && auth.orgId) {
    const db = await getD1();
    if (db) {
      const result = await applyD1Ingest(db, auth.orgId, "events", payload);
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
        kind: "events",
        persisted: "d1",
        orgSlug: auth.orgSlug,
        receivedAt: new Date().toISOString(),
        event: result?.data ?? payload,
      });
    }
  }

  const event = ingestServerEvent(auth.org, payload);
  return NextResponse.json({
    ok: true,
    kind: "events",
    persisted: "demo",
    orgSlug: auth.org.workspace.slug,
    receivedAt: new Date().toISOString(),
    event,
  });
}
