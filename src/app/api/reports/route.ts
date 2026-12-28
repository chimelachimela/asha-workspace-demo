import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState } from "@/lib/demo-server-store";
import type { WorkReport } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function GET() {
  const state = getDemoServerState();
  return NextResponse.json({ reports: state.reports });
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Partial<WorkReport>;
  if (!body.title?.trim() || !body.contentMarkdown?.trim()) {
    return NextResponse.json(
      { error: "Title and report content are required" },
      { status: 400 }
    );
  }

  const report: WorkReport = {
    id: createId("rep"),
    title: body.title.trim(),
    authorName: body.authorName?.trim() || "Adaeze Okafor",
    authorRole: body.authorRole?.trim() || "founder",
    periodLabel: body.periodLabel?.trim() || "This Week",
    keyPoints: body.keyPoints?.trim() || "",
    contentMarkdown: body.contentMarkdown.trim(),
    aiDrafted: Boolean(body.aiDrafted),
    createdAt: new Date().toISOString(),
  };
  state.reports = [report, ...state.reports];
  return NextResponse.json({ report }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const state = getDemoServerState();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Report id is required" }, { status: 400 });
  }
  state.reports = state.reports.filter((r) => r.id !== id);
  return NextResponse.json({ ok: true });
}
