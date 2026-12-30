import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  LEGACY_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getD1 } from "@/lib/cf-env";
import { authenticateUser } from "@/lib/d1-store";
import { DEMO_FOUNDER_USER } from "@/lib/demo-seed";
import type { UserRole } from "@/lib/types";

async function issueSession(user: {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  isDemo: boolean;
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
  res.cookies.set({
    name: LEGACY_SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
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

    if (body.demo === true) {
      return await issueSession({
        userId: DEMO_FOUNDER_USER.userId,
        email: DEMO_FOUNDER_USER.email,
        fullName: DEMO_FOUNDER_USER.fullName,
        role: DEMO_FOUNDER_USER.role,
        isDemo: true,
      });
    }

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) {
      return NextResponse.json(
        { error: "Enter both email and password, or use Enter Demo Workspace below." },
        { status: 400 }
      );
    }

    const db = await getD1();
    if (!db) {
      return NextResponse.json(
        { error: "Database binding (D1) is unavailable in this environment." },
        { status: 503 }
      );
    }

    const member = await authenticateUser(db, email, password);
    if (!member) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    return await issueSession({
      userId: member.userId,
      email: member.email,
      fullName: member.fullName,
      role: member.role,
      isDemo: false,
    });
  } catch {
    return NextResponse.json({ error: "Sign-in failed. Please try again." }, { status: 500 });
  }
}
