import { NextRequest } from "next/server";
import { getD1 } from "./cf-env";
import { findD1OrgByIngestKey } from "./d1-store";
import type { OrgWorkspaceData } from "./demo-seed";
import { getServerOrgBySlug, getServerOrgs } from "./demo-server-store";

export interface IngestAuthResult {
  ok: boolean;
  source?: "d1" | "demo";
  orgId?: string;
  orgSlug?: string;
  org?: OrgWorkspaceData;
  error?: string;
}

export async function authenticateIngestRequest(
  req: NextRequest,
  bodyOrgSlug?: string
): Promise<IngestAuthResult> {
  const headerKey = req.headers.get("x-workspace-key")?.trim();
  const authHeader = req.headers.get("authorization")?.trim();
  const bearerKey = authHeader?.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const key = headerKey || bearerKey;

  if (!key) {
    return {
      ok: false,
      error: "Missing ingest key. Pass x-workspace-key or Authorization: Bearer <wk_...>.",
    };
  }

  // 1. Check real Cloudflare D1 organizations first
  const db = await getD1();
  if (db) {
    const d1Org = await findD1OrgByIngestKey(db, key);
    if (d1Org) {
      return {
        ok: true,
        source: "d1",
        orgId: d1Org.workspace.id,
        orgSlug: d1Org.workspace.slug,
        org: d1Org,
      };
    }
  }

  // 2. Fallback to demo in-memory store for portfolio demo keys (wk_demo_...)
  const requestedSlug =
    req.headers.get("x-workspace-org")?.trim() ||
    bodyOrgSlug?.trim() ||
    req.nextUrl.searchParams.get("org")?.trim();

  const orgs = getServerOrgs();
  const keyMatch = orgs.find((o) => o.workspace.ingestKey === key);
  if (keyMatch) {
    return {
      ok: true,
      source: "demo",
      orgId: keyMatch.workspace.id,
      orgSlug: keyMatch.workspace.slug,
      org: keyMatch,
    };
  }

  if (key.startsWith("wk_demo_") && key.length >= 10) {
    const fallback = getServerOrgBySlug(requestedSlug);
    return {
      ok: true,
      source: "demo",
      orgId: fallback.workspace.id,
      orgSlug: fallback.workspace.slug,
      org: fallback,
    };
  }

  return {
    ok: false,
    error: "Invalid workspace ingest key. Copy your key from /connections (format: wk_...).",
  };
}
