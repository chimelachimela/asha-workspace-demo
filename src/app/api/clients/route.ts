import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState } from "@/lib/demo-server-store";
import type { ClientRecord, ClientSegment } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function GET() {
  const state = getDemoServerState();
  const clients = [...state.clients].sort((a, b) =>
    b.lastActiveAt.localeCompare(a.lastActiveAt)
  );
  return NextResponse.json({
    supabaseConnected: true,
    clients,
  });
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Partial<ClientRecord>;
  if (!body.fullName?.trim() || !body.email?.trim()) {
    return NextResponse.json(
      { error: "Full name and email are required" },
      { status: 400 }
    );
  }

  const email = body.email.trim().toLowerCase();
  const idx = state.clients.findIndex((c) => c.email.toLowerCase() === email);
  const record: ClientRecord =
    idx >= 0
      ? {
          ...state.clients[idx],
          fullName: body.fullName.trim(),
          phone: body.phone?.trim() ?? state.clients[idx].phone,
          company: body.company?.trim() ?? state.clients[idx].company,
          segment: (body.segment || state.clients[idx].segment) as ClientSegment,
          notes: body.notes?.trim() ?? state.clients[idx].notes,
        }
      : {
          id: createId("cli"),
          fullName: body.fullName.trim(),
          email,
          phone: body.phone?.trim() || "",
          company: body.company?.trim() || "",
          segment: (body.segment || "lead") as ClientSegment,
          projectsCount: Number(body.projectsCount || 0),
          lifetimeSpend: Number(body.lifetimeSpend || 0),
          source: "crm",
          lastActiveAt: new Date().toISOString(),
          notes: body.notes?.trim() || "",
        };

  state.clients =
    idx >= 0
      ? state.clients.map((c, i) => (i === idx ? record : c))
      : [record, ...state.clients];

  return NextResponse.json({ ok: true, client: record }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Partial<ClientRecord>;
  if (!body.email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const email = body.email.toLowerCase();
  const idx = state.clients.findIndex((c) => c.email.toLowerCase() === email);
  if (idx >= 0) {
    const existing = state.clients[idx];
    const updated: ClientRecord = {
      ...existing,
      fullName: body.fullName ?? existing.fullName,
      phone: body.phone ?? existing.phone,
      company: body.company ?? existing.company,
      segment: (body.segment ?? existing.segment) as ClientSegment,
      notes: body.notes ?? existing.notes,
    };
    state.clients = state.clients.map((c, i) => (i === idx ? updated : c));
  }
  return NextResponse.json({ ok: true });
}
