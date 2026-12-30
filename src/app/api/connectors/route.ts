import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-env";
import {
  deleteOrgConnector,
  disconnectOrgConnector,
  getDecryptedConnectorConfig,
  saveOrgConnector,
  verifyOrgMembership,
} from "@/lib/d1-store";
import type { ConnectorId } from "@/lib/types";

const VALID_CONNECTORS = new Set<string>([
  "github",
  "linear",
  "stripe",
  "paystack",
  "figma",
  "resend",
]);

const CUSTOM_CONNECTOR_RE = /^custom_[a-z0-9_-]{2,48}$/;

function isValidConnectorId(id: string): boolean {
  return VALID_CONNECTORS.has(id) || CUSTOM_CONNECTOR_RE.test(id);
}

const SECRET_KEYS = new Set(["token", "apiKey"]);

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function verifyConnector(
  connectorId: ConnectorId,
  publicConfig: Record<string, string>,
  secrets: Record<string, string>
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    switch (connectorId) {
      case "github": {
        const token = secrets.token?.trim();
        if (!token) return { ok: true, message: "Saved repositories (add a token for private repos)." };
        const res = await fetchWithTimeout("https://api.github.com/user", {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "Backdesk/1.0",
          },
        });
        if (!res.ok) return { ok: false, error: `GitHub rejected token (HTTP ${res.status}).` };
        const data = (await res.json()) as { login?: string };
        return { ok: true, message: `Connected as @${data.login || "github-user"}` };
      }
      case "linear": {
        const apiKey = secrets.apiKey?.trim();
        if (!apiKey) return { ok: false, error: "Linear API key is required to verify." };
        const res = await fetchWithTimeout("https://api.linear.app/graphql", {
          method: "POST",
          headers: {
            Authorization: apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query: "{ viewer { name } }" }),
        });
        if (!res.ok) return { ok: false, error: `Linear rejected API key (HTTP ${res.status}).` };
        const data = (await res.json()) as {
          data?: { viewer?: { name?: string } };
          errors?: Array<{ message?: string }>;
        };
        if (data.errors?.length || !data.data?.viewer) {
          return { ok: false, error: data.errors?.[0]?.message || "Invalid Linear API key." };
        }
        return { ok: true, message: `Verified Linear account (${data.data.viewer.name || "OK"})` };
      }
      case "stripe": {
        const apiKey = secrets.apiKey?.trim();
        if (!apiKey) return { ok: false, error: "Stripe secret key is required to verify." };
        const res = await fetchWithTimeout("https://api.stripe.com/v1/balance", {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) return { ok: false, error: `Stripe rejected secret key (HTTP ${res.status}).` };
        return { ok: true, message: "Stripe balance endpoint verified." };
      }
      case "paystack": {
        const apiKey = secrets.apiKey?.trim();
        if (!apiKey) return { ok: false, error: "Paystack secret key is required to verify." };
        const res = await fetchWithTimeout("https://api.paystack.co/balance", {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) return { ok: false, error: `Paystack rejected secret key (HTTP ${res.status}).` };
        return { ok: true, message: "Paystack account verified." };
      }
      case "resend": {
        const apiKey = secrets.apiKey?.trim();
        if (!apiKey) return { ok: false, error: "Resend API key is required to verify." };
        const res = await fetchWithTimeout("https://api.resend.com/domains", {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) return { ok: false, error: `Resend rejected API key (HTTP ${res.status}).` };
        const data = (await res.json().catch(() => ({}))) as { data?: unknown[] };
        const count = Array.isArray(data.data) ? data.data.length : 0;
        return { ok: true, message: `Resend verified (${count} domain${count === 1 ? "" : "s"}).` };
      }
      case "figma": {
        if (!publicConfig.team?.trim()) {
          return { ok: false, error: "Enter a Figma team or file label." };
        }
        return { ok: true, message: `Figma label saved (${publicConfig.team.trim()}).` };
      }
      default:
        return { ok: false, error: "Unsupported connector." };
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      error: isAbort
        ? "Provider verification timed out (6s). Check your network or try Save."
        : "Could not reach provider to verify credentials.",
    };
  }
}

export async function POST(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.isDemo) {
    return NextResponse.json({ error: "Demo connectors save in browser." }, { status: 400 });
  }

  const { db, encryptionKey } = await getRuntimeEnv();
  if (!db) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    orgId?: string;
    connectorId?: ConnectorId;
    action?: "save" | "test_and_save" | "disconnect" | "delete_custom";
    config?: Record<string, string>;
  };

  const orgId = String(body.orgId || "").trim();
  const connectorId = String(body.connectorId || "").trim() as ConnectorId;
  const action = body.action || "save";

  if (!orgId || !isValidConnectorId(connectorId)) {
    return NextResponse.json({ error: "Invalid orgId or connectorId." }, { status: 400 });
  }

  const allowed = await verifyOrgMembership(db, session.userId, orgId);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (action === "delete_custom" && CUSTOM_CONNECTOR_RE.test(connectorId)) {
    await deleteOrgConnector(db, session.userId, orgId, connectorId);
    return NextResponse.json({ ok: true, deleted: connectorId });
  }

  if (action === "disconnect") {
    const connector = await disconnectOrgConnector(db, session.userId, orgId, connectorId);
    return NextResponse.json({ ok: true, connector });
  }

  const rawConfig = body.config && typeof body.config === "object" ? body.config : {};
  const publicConfig: Record<string, string> = {};
  const secretValues: Record<string, string> = {};

  for (const [k, v] of Object.entries(rawConfig)) {
    if (typeof v !== "string") continue;
    if (SECRET_KEYS.has(k)) {
      if (v.trim()) secretValues[k] = v.trim();
    } else {
      publicConfig[k] = v.trim();
    }
  }

  let verified = false;
  let verificationMessage: string | undefined;

  if (action === "test_and_save" && VALID_CONNECTORS.has(connectorId)) {
    const existing = await getDecryptedConnectorConfig(db, orgId, connectorId, encryptionKey);
    const candidateSecrets = { ...existing.secrets, ...secretValues };
    const candidatePublic = { ...existing.publicConfig, ...publicConfig };

    const check = await verifyConnector(connectorId, candidatePublic, candidateSecrets);
    if (!check.ok) {
      return NextResponse.json(
        { ok: false, verified: false, error: check.error || "Verification failed." },
        { status: 400 }
      );
    }
    verified = true;
    verificationMessage = check.message;
  }

  const connector = await saveOrgConnector(db, session.userId, orgId, connectorId, {
    publicConfig,
    secretValues,
    status: "connected",
    lastSyncedAt: new Date().toISOString(),
    encryptionKey,
  });

  return NextResponse.json({
    ok: true,
    verified,
    verificationMessage,
    connector,
  });
}
