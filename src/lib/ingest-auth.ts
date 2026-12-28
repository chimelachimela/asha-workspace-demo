import { NextRequest } from "next/server";
import type { OrgWorkspaceData } from "./demo-seed";
import { getServerOrgBySlug, getServerOrgs } from "./demo-server-store";

export interface IngestAuthResult {
  ok: boolean;
  org?: OrgWorkspaceData;
  error?: string;
}

export function authenticateIngestRequest(
  req: NextRequest,
  bodyOrgSlug?: string
): IngestAuthResult {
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

  const requestedSlug =
    req.headers.get("x-workspace-org")?.trim() ||
    bodyOrgSlug?.trim() ||
    req.nextUrl.searchParams.get("org")?.trim();

  const orgs = getServerOrgs();
  const keyMatch = orgs.find((o) => o.workspace.ingestKey === key);

  if (keyMatch) {
    return { ok: true, org: keyMatch };
  }

  // Allow scoped demo-format keys (wk_...) against the requested/active org
  // because Workers isolates are stateless and browser-created orgs live in localStorage.
  if (key.startsWith("wk_") && key.length >= 10) {
    return { ok: true, org: getServerOrgBySlug(requestedSlug) };
  }

  return {
    ok: false,
    error: "Invalid workspace ingest key. Copy your key from /connections (format: wk_...).",
  };
}
