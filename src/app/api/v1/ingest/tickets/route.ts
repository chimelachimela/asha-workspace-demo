import { NextRequest, NextResponse } from "next/server";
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

  const auth = authenticateIngestRequest(req, body.orgSlug);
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

  const ticket = ingestServerTicket(auth.org, {
    customerName,
    customerEmail,
    subject,
    message,
    priority: body.priority,
    channel: body.channel,
  });

  return NextResponse.json(
    {
      ok: true,
      kind: "tickets",
      orgSlug: auth.org.workspace.slug,
      receivedAt: new Date().toISOString(),
      ticket,
    },
    { status: 201 }
  );
}
