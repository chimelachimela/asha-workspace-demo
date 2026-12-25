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
