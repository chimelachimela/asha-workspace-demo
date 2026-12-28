import { NextRequest, NextResponse } from "next/server";
import { getD1 } from "@/lib/cf-env";
import { applyD1Ingest } from "@/lib/d1-store";
import { ingestServerTicket } from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";
import type { SupportTicket, TaskPriority } from "@/lib/types";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orgSlug?: string;
    customerName?: string;
    customerEmail?: string;
    subject?: string;
    message?: string;
    priority?: TaskPriority;
    channel?: SupportTicket["channel"];
  };

  const auth = await authenticateIngestRequest(req, body.orgSlug);
  if (!auth.ok || !auth.org) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  const customerName = String(body.customerName || "").trim();
  const customerEmail = String(body.customerEmail || "").trim();
  const subject = String(body.subject || "").trim();
  const message = String(body.message || "").trim();

  if (!customerName || !customerEmail || !subject || !message) {
    return NextResponse.json(
      {
        ok: false,
        error: "Fields 'customerName', 'customerEmail', 'subject', and 'message' are required.",
      },
      { status: 400 }
    );
  }

  const payload = {
    customerName,
    customerEmail,
    subject,
    message,
    priority: body.priority,
    channel: body.channel,
  };

  if (auth.source === "d1" && auth.orgId) {
    const db = await getD1();
    if (db) {
      const result = await applyD1Ingest(db, auth.orgId, "tickets", payload);
      if (result && "rateLimited" in result) {
        return NextResponse.json(
          {
            ok: false,
            error: `Daily free-tier ingest limit (${result.limit} events/day) reached for this organization. Self-host Backdesk on your own Cloudflare account or batch metrics hourly.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          ok: true,
          kind: "tickets",
          persisted: "d1",
          orgSlug: auth.orgSlug,
          receivedAt: new Date().toISOString(),
          ticket: result?.data ?? payload,
        },
        { status: 201 }
      );
    }
  }

  const ticket = ingestServerTicket(auth.org, payload);
  return NextResponse.json(
    {
      ok: true,
      kind: "tickets",
      persisted: "demo",
      orgSlug: auth.org.workspace.slug,
      receivedAt: new Date().toISOString(),
      ticket,
    },
    { status: 201 }
  );
}
