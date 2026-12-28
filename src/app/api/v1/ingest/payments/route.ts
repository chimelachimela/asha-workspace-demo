import { NextRequest, NextResponse } from "next/server";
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

  const auth = authenticateIngestRequest(req, body.orgSlug);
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

  const transaction = ingestServerPayment(auth.org, {
    reference: body.reference,
    amount,
    currency: body.currency,
    customerName: String(body.customerName || "Customer"),
    customerEmail: String(body.customerEmail || "billing@example.studio"),
    channel: body.channel,
    status: body.status,
  });

  return NextResponse.json(
    {
      ok: true,
      kind: "payments",
      orgSlug: auth.org.workspace.slug,
      receivedAt: new Date().toISOString(),
      transaction,
    },
    { status: 201 }
  );
}
