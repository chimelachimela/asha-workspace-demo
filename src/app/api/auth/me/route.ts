import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";
import { getD1 } from "@/lib/cf-env";
import { getUserWithPrimaryMembership } from "@/lib/d1-store";
import { DEMO_FOUNDER_USER } from "@/lib/demo-seed";
import { getDemoServerState } from "@/lib/demo-server-store";
import { normalizeRole } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const token = readSessionCookieValue(req.cookies);
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  if (!session.isDemo) {
    const db = await getD1();
    if (!db) {
      return NextResponse.json({ user: null }, { status: 503 });
    }
    const member = await getUserWithPrimaryMembership(db, session.userId);
    if (!member) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    return NextResponse.json({
      user: {
        ...member,
        isDemo: false,
      },
    });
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
      isDemo: true,
    },
  });
}
