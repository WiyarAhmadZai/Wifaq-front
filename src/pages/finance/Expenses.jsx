import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  getExpenseFormData,
  addBranchBudgetExpense,
  getBranchBudgets,
  getBranchBudget,
  deleteBranchBudgetEntry,
} from "../../api/financial";

const money = (n) => Number(n || 0).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function BookCompare({ rows }) {
  const bookIncome = rows.reduce((sum, row) => sum + (row.entries || [])
    .filter((entry) => entry.kind === "income" && /book/i.test(entry.description || ""))
    .reduce((inner, entry) => inner + Number(entry.amount || 0), 0), 0);
  const bookExpense = rows.reduce((sum, row) => sum + (row.entries || [])
    .filter((entry) => entry.kind === "expense" && (entry.expense_category === "books" || entry.expense_category === "printing"))
    .reduce((inner, entry) => inner + Number(entry.amount || 0), 0), 0);
  const net = bookIncome - bookExpense;

  return (
    <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
      <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2">
        <div className="text-[10px] uppercase tracking-wide text-emerald-700">Book income</div>
        <div className="text-sm font-semibold text-emerald-900">{money(bookIncome)}</div>
      </div>
      <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2">
        <div className="text-[10px] uppercase tracking-wide text-rose-700">Book expense</div>
        <div className="text-sm font-semibold text-rose-900">{money(bookExpense)}</div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
        <div className="text-[10px] uppercase tracking-wide text-slate-500">Book result</div>
        <div className={`text-sm font-semibold ${net >= 0 ? "text-emerald-800" : "text-rose-800"}`}>
          {net >= 0 ? "Profit" : "Loss"} {money(Math.abs(net))}
        </div>
      </div>
    </div>
  );
}

export default function Expenses() {
  const [budgets, setBudgets] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({
    branch_budget_id: "",
    expense_category: "",
    account_id: "",
    amount: "",
    entry_date: new Date().toISOString().slice(0, 10),
    payment_reference: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);

  async function load() {
    const [setup, list] = await Promise.all([getExpenseFormData(), getBranchBudgets()]);
    setBudgets(setup.data?.data?.budgets || []);
    setAccounts(setup.data?.data?.accounts || []);
    setCategories(setup.data?.data?.categories || []);
    setRows(list.data?.data || []);
  }

  useEffect(() => {
    load().catch((error) => {
      Swal.fire("Could not load expenses", error.response?.data?.message || "Try again.", "error");
    });
  }, []);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function chooseBudget(value) {
    const budget = budgets.find((item) => String(item.id) === String(value));
    setForm((current) => ({
      ...current,
      branch_budget_id: value,
      account_id: budget?.account_id ? String(budget.account_id) : "",
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await addBranchBudgetExpense(Number(form.branch_budget_id), {
        amount: Number(form.amount),
        entry_date: form.entry_date,
        expense_category: form.expense_category,
        account_id: Number(form.account_id),
        payment_reference: form.payment_reference,
        description: form.description,
      });
      await load();
      setForm((current) => ({
        ...current,
        expense_category: "",
        account_id: "",
        amount: "",
        payment_reference: "",
        description: "",
      }));
      Swal.fire("Expense recorded", "The payment was posted and the account balance was updated.", "success");
    } catch (error) {
      const message = error.response?.data?.message
        || Object.values(error.response?.data?.errors || {})?.[0]?.[0]
        || "Could not record the expense.";
      Swal.fire("Could not save", message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(row, entry) {
    const answer = await Swal.fire({
      title: "Remove this expense?",
      text: "The account and budget totals will be corrected.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Remove",
    });
    if (!answer.isConfirmed) return;
    await deleteBranchBudgetEntry(row.id, entry.id);
    await load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-4">
      <header className="mb-4 rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 p-4 text-white shadow-sm">
        <p className="text-[10px] font-bold uppercase tracking-widest text-teal-100">Finance · outflow</p>
        <h2 className="mt-1 text-base font-bold text-white">Expenses</h2>
        <p className="mt-1 text-xs text-teal-50">Pay an expense from the account linked to the selected budget. A course expense leaves that course account.</p>
      </header>

      <BookCompare rows={rows} />

      <form onSubmit={submit} className="mb-5 rounded-xl border border-teal-100 border-t-4 border-t-teal-600 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Budget / account</label>
            <select required value={form.branch_budget_id} onChange={(e) => chooseBudget(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100">
              <option value="">Select budget</option>
              {budgets.map((budget) => (
                <option key={budget.id} value={budget.id}>
                  {budget.label} - remaining {money(budget.remaining)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-rose-700">Expense type</label>
            <select required value={form.expense_category} onChange={(e) => set("expense_category", e.target.value)} className="w-full rounded-lg border border-rose-200 px-3 py-2 text-sm focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-100">
              <option value="">Select expense</option>
              {categories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Budget account</label>
            <select required value={form.account_id} onChange={(e) => set("account_id", e.target.value)} disabled={Boolean(form.branch_budget_id)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100 disabled:bg-gray-50">
              <option value="">Select budget account</option>
              {accounts.filter((account) => !form.account_id || String(account.id) === String(form.account_id)).map((account) => (
                <option key={account.id} value={account.id}>{account.label} - {money(account.balance)}</option>
              ))}
            </select>
            {accounts.length === 0 && <p className="mt-1 text-[11px] text-amber-700">No budget account yet. Save a budget allocation first.</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-rose-700">Amount</label>
            <input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => set("amount", e.target.value)} className="w-full rounded-lg border border-rose-200 px-3 py-2 text-sm focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Payment date</label>
            <input required type="date" value={form.entry_date} onChange={(e) => set("entry_date", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Receipt / reference</label>
            <input value={form.payment_reference} onChange={(e) => set("payment_reference", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" placeholder="Receipt number" />
          </div>
          <div className="md:col-span-2 xl:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-600">Description</label>
            <input value={form.description} onChange={(e) => set("description", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" placeholder="What was purchased or paid" />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button disabled={saving} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50">
            {saving ? "Posting…" : "Record and pay expense"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-teal-100 bg-white shadow-sm">
        <table className="w-full text-xs">
          <thead className="bg-slate-900 text-slate-200">
            <tr>
              <th className="p-3 text-left">Budget</th>
              <th className="p-3 text-left">Date</th>
              <th className="p-3 text-left">Type</th>
              <th className="p-3 text-right">Amount</th>
              <th className="p-3 text-left">Description</th>
              <th className="p-3 text-left">Reference</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((row) =>
              (row.entries || []).filter((entry) => entry.kind === "expense").map((entry) => (
                <tr key={`${row.id}-${entry.id}`} className="border-t border-slate-100 transition-colors hover:bg-rose-50/40">
                  <td className="p-3 font-semibold">{row.category_name || row.branch_name}</td>
                  <td className="p-3">{entry.entry_date}</td>
                  <td className="p-3">{categories.find((item) => item.key === entry.expense_category)?.label || entry.expense_category || "Other"}</td>
                  <td className="p-3 text-right font-semibold text-rose-700">{money(entry.amount)}</td>
                  <td className="p-3">{entry.description}</td>
                  <td className="p-3">{entry.payment_reference}</td>
                  <td className="p-3 text-right">
                    <button type="button" onClick={() => removeEntry(row, entry)} className="rounded-md bg-rose-50 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-100">Remove</button>
                  </td>
                </tr>
              ))
            )}
            {rows.every((row) => !(row.entries || []).some((entry) => entry.kind === "expense")) && (
              <tr><td colSpan={7} className="p-8 text-center text-gray-400">No expenses recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
