import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";
import { getD1 } from "@/lib/cf-env";
import { getUserOrgs, saveUserOrgState } from "@/lib/d1-store";
import type { OrgWorkspaceData } from "@/lib/demo-seed";

export async function GET(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.isDemo) {
    return NextResponse.json({ mode: "demo", orgs: [] });
  }

  const db = await getD1();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const orgs = await getUserOrgs(db, session.userId);
  return NextResponse.json({ mode: "cloud", orgs });
}

export async function PUT(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.isDemo) {
    return NextResponse.json({ mode: "demo", error: "Demo edits stay in browser." }, { status: 400 });
  }

  const db = await getD1();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as { org?: OrgWorkspaceData };
  if (!body.org || !body.org.workspace?.id) {
    return NextResponse.json({ error: "Missing org payload." }, { status: 400 });
  }

  const result = await saveUserOrgState(db, session.userId, body.org);
  if (!result.ok) {
    return NextResponse.json({ error: "Organization not found or forbidden." }, { status: 403 });
  }

  return NextResponse.json({ ok: true, updatedAt: result.updatedAt });
}
