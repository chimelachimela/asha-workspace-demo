import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { getDemoServerState } from "@/lib/demo-server-store";
import { isFullAccessRole } from "@/lib/utils";

const RESET_CODE_TTL_MINUTES = 30;

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || !isFullAccessRole(session.role)) {
    return NextResponse.json(
      { error: "Only a Founder or Admin can generate reset codes." },
      { status: 403 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    memberId?: string;
    email?: string;
  };
  const state = getDemoServerState();
  const member = state.teamMembers.find(
    (m) =>
      (body.memberId && m.id === body.memberId) ||
      (body.email && m.email.toLowerCase() === body.email.trim().toLowerCase())
  );

  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const code = String(100000 + (bytes[0] % 900000));

  return NextResponse.json({
    code,
    expiresInMinutes: RESET_CODE_TTL_MINUTES,
    email: member?.email || body.email || "member@asha-demo.studio",
  });
}
