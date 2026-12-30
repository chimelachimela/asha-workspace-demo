import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  LEGACY_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-env";
import { createUserWithOrg } from "@/lib/d1-store";
import type { TechStackPreset, WorkspaceCurrency } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const { db, allowPublicSignup } = await getRuntimeEnv();
    if (!allowPublicSignup) {
      return NextResponse.json(
        {
          error:
            "Public signups are disabled on this showcase. Use the 1-click Demo Workspace or self-host Backdesk free on your own Cloudflare account.",
        },
        { status: 403 }
      );
    }
    if (!db) {
      return NextResponse.json(
        { error: "Database binding (D1) is unavailable in this environment." },
        { status: 503 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      fullName?: string;
      email?: string;
      password?: string;
      orgName?: string;
      tagline?: string;
      currency?: WorkspaceCurrency;
      stack?: TechStackPreset;
    };

    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const orgName = String(body.orgName || "").trim() || `${fullName.split(" ")[0] || "My"}'s Product`;

    if (fullName.length < 2) {
      return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const result = await createUserWithOrg(db, {
      fullName,
      email,
      password,
      orgName,
      tagline: body.tagline,
      currency: body.currency,
      stack: body.stack,
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const token = await createSessionToken({
      userId: result.user.userId,
      email: result.user.email,
      fullName: result.user.fullName,
      role: result.user.role,
      isDemo: false,
    });

    const res = NextResponse.json(
      {
        user: { ...result.user, isDemo: false },
        org: result.org,
      },
      { status: 201 }
    );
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
  } catch {
    return NextResponse.json({ error: "Could not create account. Please try again." }, { status: 500 });
  }
}
