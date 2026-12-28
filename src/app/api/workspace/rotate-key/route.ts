import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";
import { getD1 } from "@/lib/cf-env";
import { rotateUserOrgIngestKey } from "@/lib/d1-store";

export async function POST(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.isDemo) {
    return NextResponse.json({ error: "Demo keys rotate in browser." }, { status: 400 });
  }

  const db = await getD1();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as { orgId?: string };
  const orgId = String(body.orgId || "").trim();
  if (!orgId) {
    return NextResponse.json({ error: "orgId is required." }, { status: 400 });
  }

  const ingestKey = await rotateUserOrgIngestKey(db, session.userId, orgId);
  if (!ingestKey) {
    return NextResponse.json({ error: "Organization not found or forbidden." }, { status: 403 });
  }

  return NextResponse.json({ ingestKey });
}
