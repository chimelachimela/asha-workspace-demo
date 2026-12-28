import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState } from "@/lib/demo-server-store";
import type { SupportTicket, TaskPriority, TicketMessage, TicketStatus } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function GET() {
  const state = getDemoServerState();
  const tickets = [...state.tickets].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  return NextResponse.json({ tickets });
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Record<string, unknown>;
  const customerName = String(body.customerName || "").trim();
  const customerEmail = String(body.customerEmail || "").trim();
  const subject = String(body.subject || "").trim();
  const message = String(body.message || body.body || "").trim();

  if (!customerName || !customerEmail || !subject || !message) {
    return NextResponse.json(
      { error: "customerName, customerEmail, subject, and message are required" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const ticketCode = `${state.workspace.slug.slice(0, 4).toUpperCase()}-${101 + state.tickets.length}`;
  const initialMsg: TicketMessage = {
    id: createId("msg"),
    sender: "customer",
    authorName: customerName,
    body: message,
    createdAt: now,
  };

  const ticket: SupportTicket = {
    id: createId("tkt"),
    ticketCode,
    customerName,
    customerEmail,
    subject,
    channel: String(body.channel || "in_app") as SupportTicket["channel"],
    status: "open",
    priority: String(body.priority || "medium") as TaskPriority,
    assigneeName: String(body.assigneeName || "Unassigned"),
    messages: [initialMsg],
    createdAt: now,
    updatedAt: now,
  };
  state.tickets = [ticket, ...state.tickets];
  return NextResponse.json({ ticket }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as {
    id?: string;
    status?: TicketStatus;
    priority?: TaskPriority;
    assigneeName?: string;
    replyBody?: string;
    replyAuthor?: string;
  };
  if (!body.id) {
    return NextResponse.json({ error: "Ticket id is required" }, { status: 400 });
  }

  const now = new Date().toISOString();
  state.tickets = state.tickets.map((t) => {
    if (t.id !== body.id) return t;
    const messages = body.replyBody?.trim()
      ? [
          ...t.messages,
          {
            id: createId("msg"),
            sender: "team" as const,
            authorName: body.replyAuthor?.trim() || "Adaeze Okafor",
            body: body.replyBody.trim(),
            createdAt: now,
          },
        ]
      : t.messages;
    return {
      ...t,
      status: body.status ?? t.status,
      priority: body.priority ?? t.priority,
      assigneeName: body.assigneeName ?? t.assigneeName,
      messages,
      updatedAt: now,
    };
  });

  return NextResponse.json({ ok: true });
}
