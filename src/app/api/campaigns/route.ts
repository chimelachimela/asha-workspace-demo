import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState, getServerCampaigns } from "@/lib/demo-server-store";
import type { CampaignSegment, EmailCampaign } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function GET() {
  return NextResponse.json(getServerCampaigns());
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as {
    name?: string;
    subject?: string;
    segment?: CampaignSegment;
    bodyText?: string;
    status?: "draft" | "scheduled" | "sent";
    scheduledFor?: string;
    audienceCount?: number;
  };

  if (!body.name?.trim() || !body.subject?.trim() || !body.bodyText?.trim()) {
    return NextResponse.json(
      { error: "Campaign name, subject, and message body are required" },
      { status: 400 }
    );
  }

  const status = body.status || "draft";
  const now = new Date().toISOString();
  const campaign: EmailCampaign = {
    id: createId("cmp"),
    name: body.name.trim(),
    subject: body.subject.trim(),
    segment: body.segment || "all",
    audienceCount: Number(body.audienceCount || 0),
    status,
    bodyText: body.bodyText.trim(),
    scheduledFor: status === "scheduled" ? body.scheduledFor || now : undefined,
    sentAt: status === "sent" ? now : undefined,
    createdAt: now,
  };
  state.campaigns = [campaign, ...state.campaigns];
  return NextResponse.json({ campaign }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Partial<EmailCampaign> & { id?: string };
  if (!body.id) {
    return NextResponse.json({ error: "Campaign id is required" }, { status: 400 });
  }

  const now = new Date().toISOString();
  let updated: EmailCampaign | null = null;
  state.campaigns = state.campaigns.map((c) => {
    if (c.id !== body.id) return c;
    const status = body.status ?? c.status;
    updated = {
      ...c,
      name: typeof body.name === "string" ? body.name.trim() || c.name : c.name,
      subject: typeof body.subject === "string" ? body.subject.trim() || c.subject : c.subject,
      segment: body.segment ?? c.segment,
      bodyText: typeof body.bodyText === "string" ? body.bodyText : c.bodyText,
      audienceCount:
        typeof body.audienceCount === "number" ? body.audienceCount : c.audienceCount,
      status,
      scheduledFor: status === "scheduled" ? body.scheduledFor || c.scheduledFor || now : c.scheduledFor,
      sentAt: status === "sent" ? body.sentAt || c.sentAt || now : c.sentAt,
    };
    return updated;
  });

  if (!updated) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  return NextResponse.json({ campaign: updated });
}

export async function DELETE(req: NextRequest) {
  const state = getDemoServerState();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Campaign id is required" }, { status: 400 });
  }
  state.campaigns = state.campaigns.filter((c) => c.id !== id);
  return NextResponse.json({ ok: true });
}
