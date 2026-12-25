import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState, getServerFinance } from "@/lib/demo-server-store";
import type { BudgetItem, ExpenseItem } from "@/lib/types";
import { createId } from "@/lib/utils";

export async function GET() {
  return NextResponse.json(getServerFinance());
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Record<string, unknown>;

  if (body.type === "budget") {
    const category = String(body.category || "Operations");
    const allocated = Number(body.allocated || 0);
    const period = String(body.period || new Date().toISOString().slice(0, 7));
    const currency = body.currency === "USD" ? "USD" : "NGN";
    const owner = String(body.owner || "");

    if (allocated <= 0) {
      return NextResponse.json(
        { error: "Budget allocation must be greater than zero" },
        { status: 400 }
      );
    }

    const idx = state.budgets.findIndex((b) => b.category === category);
    const item: BudgetItem = {
      id: idx >= 0 ? state.budgets[idx].id : createId("bud"),
      category,
      period,
      allocated,
      currency,
      owner: owner || (idx >= 0 ? state.budgets[idx].owner : ""),
    };
    state.budgets =
      idx >= 0
        ? state.budgets.map((b, i) => (i === idx ? item : b))
        : [...state.budgets, item];
    return NextResponse.json({ ok: true, budget: item }, { status: 201 });
  }

  const title = String(body.title || "").trim();
  const vendor = String(body.vendor || "").trim();
  const amount = Number(body.amount || 0);

  if (!title || !vendor || amount <= 0) {
    return NextResponse.json(
      { error: "Title, vendor, and positive amount are required" },
      { status: 400 }
    );
  }

  const expense: ExpenseItem = {
    id: createId("exp"),
    title,
    vendor,
    amount,
    category: String(body.category || "Operations"),
    currency: body.currency === "USD" ? "USD" : "NGN",
    spentAt: String(body.spentAt || new Date().toISOString().slice(0, 10)),
    status: String(body.status || "paid") as ExpenseItem["status"],
    notes: body.notes ? String(body.notes) : undefined,
  };
  state.expenses = [expense, ...state.expenses];
  return NextResponse.json({ expense }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as { id?: string; status?: ExpenseItem["status"] };
  if (!body.id || !body.status) {
    return NextResponse.json({ error: "id and status are required" }, { status: 400 });
  }

  state.expenses = state.expenses.map((e) =>
    e.id === body.id ? { ...e, status: body.status! } : e
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const state = getDemoServerState();
  const id = req.nextUrl.searchParams.get("id");
  const type = req.nextUrl.searchParams.get("type") || "expense";
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  if (type === "budget") {
    state.budgets = state.budgets.filter((b) => b.id !== id);
  } else {
    state.expenses = state.expenses.filter((e) => e.id !== id);
  }
  return NextResponse.json({ ok: true });
}
