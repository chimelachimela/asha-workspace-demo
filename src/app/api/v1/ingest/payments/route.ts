import { NextRequest, NextResponse } from "next/server";
import { getD1 } from "@/lib/cf-env";
import { applyD1Ingest } from "@/lib/d1-store";
import { ingestServerPayment } from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orgSlug?: string;
    reference?: string;
    amount?: number;
    currency?: string;
    customerName?: string;
    customerEmail?: string;
    channel?: string;
    status?: string;
  };

  const auth = await authenticateIngestRequest(req, body.orgSlug);
  if (!auth.ok || !auth.org) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  const amount = Number(body.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { ok: false, error: "Field 'amount' must be a positive number." },
      { status: 400 }
    );
  }

  const payload = {
    reference: body.reference,
    amount,
    currency: body.currency,
    customerName: String(body.customerName || "Customer"),
    customerEmail: String(body.customerEmail || "billing@example.studio"),
    channel: body.channel,
    status: body.status,
  };

  if (auth.source === "d1" && auth.orgId) {
    const db = await getD1();
    if (db) {
      const result = await applyD1Ingest(db, auth.orgId, "payments", payload);
      if (result && "rateLimited" in result) {
        return NextResponse.json(
          {
            ok: false,
            error: `Daily free-tier ingest limit (${result.limit} events/day) reached for this organization. Self-host Backdesk on your own Cloudflare account or batch metrics hourly.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          ok: true,
          kind: "payments",
          persisted: "d1",
          orgSlug: auth.orgSlug,
          receivedAt: new Date().toISOString(),
          transaction: result?.data ?? payload,
        },
        { status: 201 }
      );
    }
  }

  const transaction = ingestServerPayment(auth.org, payload);
  return NextResponse.json(
    {
      ok: true,
      kind: "payments",
      persisted: "demo",
      orgSlug: auth.org.workspace.slug,
      receivedAt: new Date().toISOString(),
      transaction,
    },
    { status: 201 }
  );
}
