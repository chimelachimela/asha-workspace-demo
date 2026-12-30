import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/cf-env";

export async function GET() {
  const { allowPublicSignup, turnstileSiteKey } = await getRuntimeEnv();
  return NextResponse.json(
    {
      allowPublicSignup,
      turnstileSiteKey: turnstileSiteKey || null,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
