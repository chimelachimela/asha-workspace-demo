"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Wallet } from "lucide-react";
import {
  addExpense,
  deleteExpense,
  DEMO_RESET_EVENT,
  getFinanceData,
  loadDemoState,
  upsertBudget,
} from "@/lib/demo-client-store";
import type { FinancePayload } from "@/lib/demo-seed";
import type { ExpenseItem } from "@/lib/types";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { useRole } from "@/components/RoleContext";
import { Modal } from "@/components/Modal";
import { EmptyState, RestrictedState, StatusBadge } from "@/components/StatusBadge";

const CATEGORIES = [
  "Infrastructure",
  "Software & SaaS",
  "Marketing",
  "Payroll",
  "Operations",
  "Legal & Admin",
];

export default function FinancePage() {
  const { meta, loading: roleLoading } = useRole();
  const [data, setData] = useState<FinancePayload | null>(null);
  const [tab, setTab] = useState<"revenue" | "expenses" | "budgets">("revenue");
  const [expenseModal, setExpenseModal] = useState(false);
  const [budgetModal, setBudgetModal] = useState(false);

  const [expForm, setExpForm] = useState({
    title: "",
    vendor: "",
    category: "Infrastructure",
    amount: "",
    spentAt: "2026-12-25",
    status: "paid" as ExpenseItem["status"],
  });

  const [budForm, setBudForm] = useState({
    category: "Infrastructure",
    allocated: "",
    period: "2026-12",
    owner: "",
  });

  const load = useCallback(async () => {
    await fetch("/api/finance", { cache: "no-store" }).catch(() => null);
    setData(getFinanceData(loadDemoState()));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const today = new Date();
      setExpForm((prev) => ({ ...prev, spentAt: today.toISOString().slice(0, 10) }));
      setBudForm((prev) => ({ ...prev, period: today.toISOString().slice(0, 7) }));
      void load();
    }, 0);
    const onReset = () => void load();
    window.addEventListener(DEMO_RESET_EVENT, onReset);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(DEMO_RESET_EVENT, onReset);
    };
  }, [load]);

  if (roleLoading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-40 animate-pulse rounded-full bg-[var(--brand-soft)]" />
        <div className="asha-card h-64 animate-pulse opacity-60" />
      </div>
    );
  }

  if (!meta.canAccessFinance) {
    return (
      <RestrictedState
        moduleName="Finance"
        allowedRoles="Founder, Admin, Operations Lead, or Finance"
      />
    );
  }

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...expForm, amount: Number(expForm.amount) };
    await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    addExpense(payload);
    setExpenseModal(false);
    setExpForm({ ...expForm, title: "", vendor: "", amount: "" });
    load();
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { type: "budget", ...budForm, allocated: Number(budForm.allocated) };
    await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    upsertBudget({
      category: budForm.category,
      allocated: Number(budForm.allocated),
      period: budForm.period,
      owner: budForm.owner,
    });
    setBudgetModal(false);
    setBudForm({ ...budForm, allocated: "", owner: "" });
    load();
  };

  const handleDeleteExpense = async (id: string) => {
    await fetch(`/api/finance?id=${id}&type=expense`, { method: "DELETE" }).catch(() => null);
    deleteExpense(id);
    load();
  };

  const spendByCategory = (cat: string) =>
    (data?.expenses || [])
      .filter((e) => e.category === cat)
      .reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">Finance</h1>
        {meta.canWriteFinance && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBudgetModal(true)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Set Budget
            </button>
            <button
              type="button"
              onClick={() => setExpenseModal(true)}
              className="asha-btn px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Record Expense
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="asha-card p-6">
          <p className="text-xs font-bold text-[var(--muted)]">Revenue (Sample Payments)</p>
          <p className="mt-2 text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {formatCurrency(data?.grossRevenue || 0, data?.currency || "NGN")}
          </p>
        </div>
        <div className="asha-card p-6">
          <p className="text-xs font-bold text-[var(--muted)]">Logged Expenses</p>
          <p className="mt-2 text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {formatCurrency(data?.totalExpenses || 0, "NGN")}
          </p>
        </div>
        <div className="asha-card p-6">
          <p className="text-xs font-bold text-[var(--muted)]">Net</p>
          <p className="mt-2 text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {formatCurrency(data?.netMargin || 0, "NGN")}
          </p>
        </div>
      </div>

      <div className="asha-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex gap-1.5 rounded-full bg-[var(--panel)] p-1">
            {[
              { id: "revenue", label: "Revenue" },
              { id: "expenses", label: "Expenses" },
              { id: "budgets", label: "Budgets" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  tab === item.id
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {!meta.canWriteFinance && <StatusBadge label="Read only" tone="orange" />}
        </div>

        {tab === "revenue" &&
          (data?.transactions && data.transactions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[11px] font-bold text-[var(--muted)]">
                  <tr>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[var(--panel)]/60">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[var(--ink)]">{tx.customerName}</p>
                        <p className="text-[11px] text-[var(--muted)]">{tx.customerEmail}</p>
                      </td>
                      <td className="px-4 py-3.5 capitalize text-[var(--muted)]">
                        {tx.channel.replace("_", " ")}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          label={tx.status}
                          tone={tx.status === "success" ? "emerald" : "orange"}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-[var(--muted)]">
                        {formatShortDate(tx.paidAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-extrabold text-[var(--ink)] tabular-nums">
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No sample payments"
              description="Sample subscription payments appear here automatically."
            />
          ))}

        {tab === "expenses" &&
          (data?.expenses && data.expenses.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[11px] font-bold text-[var(--muted)]">
                  <tr>
                    <th className="px-5 py-3">Item</th>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    {meta.canWriteFinance && <th className="px-4 py-3" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[var(--panel)]/60">
                      <td className="px-5 py-3.5 font-bold text-[var(--ink)]">{exp.title}</td>
                      <td className="px-4 py-3.5 text-[var(--muted)]">{exp.vendor}</td>
                      <td className="px-4 py-3.5">
                        <StatusBadge label={exp.category} tone="neutral" />
                      </td>
                      <td className="px-4 py-3.5 text-[var(--muted)] tabular-nums">
                        {exp.spentAt}
                      </td>
                      <td className="px-4 py-3.5 text-right font-extrabold text-[var(--ink)] tabular-nums">
                        {formatCurrency(exp.amount, exp.currency)}
                      </td>
                      {meta.canWriteFinance && (
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="rounded-full p-1.5 text-[var(--faint)] hover:bg-[#ff6a3d]/10 hover:text-[#ff6a3d]"
                            aria-label="Delete expense"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No expenses logged yet"
              description="Record sample expenses — saved in browser demo state."
              action={
                meta.canWriteFinance && (
                  <button
                    onClick={() => setExpenseModal(true)}
                    className="asha-btn px-4 py-2 text-xs"
                  >
                    Record first expense
                  </button>
                )
              }
            />
          ))}

        {tab === "budgets" &&
          (data?.budgets && data.budgets.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
              {data.budgets.map((b) => {
                const spent = spendByCategory(b.category);
                const pct = b.allocated > 0 ? Math.min((spent / b.allocated) * 100, 100) : 0;
                return (
                  <div key={b.id} className="rounded-2xl bg-[var(--panel)] p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-extrabold text-[var(--ink)]">{b.category}</p>
                      <StatusBadge
                        label={`${Math.round(pct)}%`}
                        tone={pct > 90 ? "orange" : "emerald"}
                      />
                    </div>
                    <p className="mt-2 text-xs font-semibold text-[var(--muted)] tabular-nums">
                      {formatCurrency(spent, b.currency)} of{" "}
                      {formatCurrency(b.allocated, b.currency)}
                    </p>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--paper)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pct > 90 ? "#d64b4b" : "#1f9d6b",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No budgets set yet"
              description="Set a monthly spending cap per category to track utilization."
              action={
                meta.canWriteFinance && (
                  <button
                    onClick={() => setBudgetModal(true)}
                    className="asha-btn px-4 py-2 text-xs"
                  >
                    Set first budget
                  </button>
                )
              }
            />
          ))}
      </div>

      <Modal open={expenseModal} onClose={() => setExpenseModal(false)} title="Record Expense">
        <form onSubmit={handleAddExpense} className="space-y-4">
          <input
            required
            value={expForm.title}
            onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
            placeholder="What was it for?"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={expForm.vendor}
              onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })}
              placeholder="Vendor"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
            <input
              required
              type="number"
              min="1"
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
              placeholder="Amount (NGN)"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={expForm.spentAt}
              onChange={(e) => setExpForm({ ...expForm, spentAt: e.target.value })}
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExpenseModal(false)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="asha-btn px-5 py-2 text-xs">
              Save
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={budgetModal} onClose={() => setBudgetModal(false)} title="Set Monthly Budget">
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <select
            value={budForm.category}
            onChange={(e) => setBudForm({ ...budForm, category: e.target.value })}
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              type="number"
              min="1"
              value={budForm.allocated}
              onChange={(e) => setBudForm({ ...budForm, allocated: e.target.value })}
              placeholder="Limit (NGN)"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
            <input
              value={budForm.owner}
              onChange={(e) => setBudForm({ ...budForm, owner: e.target.value })}
              placeholder="Owner"
              className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] px-4 py-2.5 text-sm outline-none focus:border-[var(--ink)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBudgetModal(false)}
              className="asha-btn-ghost px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="asha-btn px-5 py-2 text-xs">
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
