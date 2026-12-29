import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/cf-env";

export async function GET() {
  const { allowPublicSignup } = await getRuntimeEnv();
  return NextResponse.json(
    { allowPublicSignup },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
