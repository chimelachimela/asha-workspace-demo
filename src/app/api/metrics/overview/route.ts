import { NextResponse } from "next/server";
import { getServerOverview } from "@/lib/demo-server-store";

export async function GET() {
  return NextResponse.json(getServerOverview());
}
