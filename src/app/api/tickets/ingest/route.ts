import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState } from "@/lib/demo-server-store";
import type { SupportTicket, TaskPriority } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const customerName = String(body.customerName || "Demo Visitor").trim();
  const customerEmail = String(body.customerEmail || "visitor@example.studio").trim();
  const subject = String(body.subject || "Demo webhook ticket").trim();
  const message = String(body.message || body.body || "Received via demo ingest endpoint.").trim();

  const now = new Date().toISOString();
  const ticket: SupportTicket = {
    id: createId("tkt"),
    ticketCode: `${state.workspace.slug.slice(0, 4).toUpperCase()}-${101 + state.tickets.length}`,
    customerName,
    customerEmail,
    subject,
    channel: "api",
    status: "open",
    priority: String(body.priority || "medium") as TaskPriority,
    assigneeName: "Unassigned",
    messages: [
      {
        id: createId("msg"),
        sender: "customer",
        authorName: customerName,
        body: message,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  state.tickets = [ticket, ...state.tickets];

  return NextResponse.json({ ok: true, ticket }, { status: 201 });
}
