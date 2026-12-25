import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { DEMO_FOUNDER_USER } from "@/lib/demo-seed";
import { getDemoServerState } from "@/lib/demo-server-store";

async function issueDemoSession(user: {
  userId: string;
  email: string;
  fullName: string;
  role: typeof DEMO_FOUNDER_USER.role;
}) {
  const token = await createSessionToken(user);
  const res = NextResponse.json({ user });
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      demo?: boolean;
      email?: string;
      password?: string;
    };

    if (body.demo) {
      return await issueDemoSession({
        userId: DEMO_FOUNDER_USER.userId,
        email: DEMO_FOUNDER_USER.email,
        fullName: DEMO_FOUNDER_USER.fullName,
        role: DEMO_FOUNDER_USER.role,
      });
    }

    const email = String(body.email || "").trim().toLowerCase();
    if (!email) {
      return await issueDemoSession({
        userId: DEMO_FOUNDER_USER.userId,
        email: DEMO_FOUNDER_USER.email,
        fullName: DEMO_FOUNDER_USER.fullName,
        role: DEMO_FOUNDER_USER.role,
      });
    }

    const state = getDemoServerState();
    const member = state.teamMembers.find((m) => m.email.toLowerCase() === email);
    if (!member) {
      return NextResponse.json(
        { error: "Demo account not found. Use 1-click Enter Demo Workspace below." },
        { status: 403 }
      );
    }

    return await issueDemoSession({
      userId: member.id,
      email: member.email,
      fullName: member.fullName,
      role: member.role,
    });
  } catch {
    return NextResponse.json({ error: "Demo sign-in failed. Please try again." }, { status: 500 });
  }
}
