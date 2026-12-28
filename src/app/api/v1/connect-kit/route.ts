import { NextRequest, NextResponse } from "next/server";
import { generateConnectKitMarkdown } from "@/lib/agent-setup-kit";
import { getD1 } from "@/lib/cf-env";
import { findD1OrgBySlug } from "@/lib/d1-store";
import { getServerOrgBySlug } from "@/lib/demo-server-store";
import type { TechStackPreset } from "@/lib/types";

const VALID_STACKS = new Set<TechStackPreset>([
  "nextjs",
  "react-vite",
  "node-express",
  "python-fastapi",
  "generic",
]);

export async function GET(req: NextRequest) {
  const orgParam = req.nextUrl.searchParams.get("org");
  const stackParam = req.nextUrl.searchParams.get("stack") as TechStackPreset | null;

  let org = null;
  if (orgParam) {
    const db = await getD1();
    if (db) {
      org = await findD1OrgBySlug(db, orgParam);
    }
  }
  if (!org) {
    org = getServerOrgBySlug(orgParam);
  }

  const stack: TechStackPreset =
    stackParam && VALID_STACKS.has(stackParam) ? stackParam : org.workspace.stack;

  const baseUrl = req.nextUrl.origin;
  const markdown = generateConnectKitMarkdown({
    orgName: org.workspace.name,
    orgSlug: org.workspace.slug,
    baseUrl,
    stack,
    connectors: org.connectors,
  });

  return new NextResponse(markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `inline; filename="WORKSPACE_CONNECT.md"`,
      "Cache-Control": "no-store",
    },
  });
}
