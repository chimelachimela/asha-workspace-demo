import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState } from "@/lib/demo-server-store";
import type { TeamDocument } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function GET() {
  const state = getDemoServerState();
  return NextResponse.json({
    documents: state.documents,
    teamMembers: state.teamMembers,
  });
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Partial<TeamDocument>;
  if (!body.title?.trim() || !body.content?.trim()) {
    return NextResponse.json(
      { error: "Document title and content are required" },
      { status: 400 }
    );
  }

  const doc: TeamDocument = {
    id: createId("doc"),
    title: body.title.trim(),
    folder: body.folder || "Operations",
    docType: body.docType || "doc",
    authorName: body.authorName?.trim() || "Adaeze Okafor",
    summary: body.summary?.trim() || body.content.trim().slice(0, 120),
    content: body.content.trim(),
    fileUrl: body.fileUrl?.trim() || undefined,
    figmaUrl: body.figmaUrl?.trim() || undefined,
    sharedWith: Array.isArray(body.sharedWith) ? body.sharedWith : [],
    updatedAt: new Date().toISOString(),
  };
  state.documents = [doc, ...state.documents];
  return NextResponse.json({ document: doc }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const state = getDemoServerState();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Document id is required" }, { status: 400 });
  }
  state.documents = state.documents.filter((d) => d.id !== id);
  return NextResponse.json({ ok: true });
}
