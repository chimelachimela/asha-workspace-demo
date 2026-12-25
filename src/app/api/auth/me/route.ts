import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { DEMO_FOUNDER_USER } from "@/lib/demo-seed";
import { getDemoServerState } from "@/lib/demo-server-store";
import { normalizeRole } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const state = getDemoServerState();
  const member = state.teamMembers.find(
    (m) => m.email.toLowerCase() === session.email.toLowerCase()
  );

  return NextResponse.json({
    user: {
      userId: session.userId,
      email: session.email,
      fullName: member?.fullName || session.fullName || DEMO_FOUNDER_USER.fullName,
      role: normalizeRole(member?.role || session.role),
      department: member?.department || DEMO_FOUNDER_USER.department,
      secondaryDepartments:
        member?.secondaryDepartments || DEMO_FOUNDER_USER.secondaryDepartments,
    },
  });
}
