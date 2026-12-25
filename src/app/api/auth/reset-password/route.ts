import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { DEMO_FOUNDER_USER } from "@/lib/demo-seed";

export async function POST() {
  const user = {
    userId: DEMO_FOUNDER_USER.userId,
    email: DEMO_FOUNDER_USER.email,
    fullName: DEMO_FOUNDER_USER.fullName,
    role: DEMO_FOUNDER_USER.role,
  };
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
