import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";
import { getD1 } from "@/lib/cf-env";
import { createUserOrg } from "@/lib/d1-store";
import type { TechStackPreset, WorkspaceCurrency } from "@/lib/types";

export async function POST(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.isDemo) {
    return NextResponse.json({ error: "Demo workspaces are created in browser." }, { status: 400 });
  }

  const db = await getD1();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    tagline?: string;
    currency?: WorkspaceCurrency;
    stack?: TechStackPreset;
  };
  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ error: "Organization name is required." }, { status: 400 });
  }

  const result = await createUserOrg(db, session.userId, {
    name,
    tagline: body.tagline,
    currency: body.currency,
    stack: body.stack,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ org: result }, { status: 201 });
}
