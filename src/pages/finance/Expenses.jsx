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
    <div className="px-4 py-4 max-w-6xl">
      <h2 className="text-base font-bold text-gray-800 mb-1">Expenses</h2>
      <p className="text-xs text-gray-500 mb-4">Pay an expense from the budget account for the selected branch or unit.</p>

      <form onSubmit={submit} className="mb-5 bg-white border border-gray-200 rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Budget / account</label>
            <select required value={form.branch_budget_id} onChange={(e) => set("branch_budget_id", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="">Select budget</option>
              {budgets.map((budget) => (
                <option key={budget.id} value={budget.id}>
                  {budget.label} - remaining {money(budget.remaining)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Expense type</label>
            <select required value={form.expense_category} onChange={(e) => set("expense_category", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="">Select expense</option>
              {categories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Payment account</label>
            <select required value={form.account_id} onChange={(e) => set("account_id", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="">Select account</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>{account.label} - {money(account.balance)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Amount</label>
            <input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => set("amount", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Payment date</label>
            <input required type="date" value={form.entry_date} onChange={(e) => set("entry_date", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Receipt / reference</label>
            <input value={form.payment_reference} onChange={(e) => set("payment_reference", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Receipt number" />
          </div>
          <div className="md:col-span-2 xl:col-span-3">
            <label className="block text-xs text-gray-500 mb-1">Description</label>
            <input value={form.description} onChange={(e) => set("description", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="What was purchased or paid" />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button disabled={saving} className="px-4 py-2 bg-teal-600 text-white rounded-lg text-xs disabled:opacity-50">
            {saving ? "Posting…" : "Record and pay expense"}
          </button>
        </div>
      </form>

      <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-gray-500">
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
                <tr key={`${row.id}-${entry.id}`} className="border-t border-gray-100">
                  <td className="p-3 font-semibold">{row.category_name || row.branch_name}</td>
                  <td className="p-3">{entry.entry_date}</td>
                  <td className="p-3">{categories.find((item) => item.key === entry.expense_category)?.label || entry.expense_category || "Other"}</td>
                  <td className="p-3 text-right text-red-600 font-semibold">{money(entry.amount)}</td>
                  <td className="p-3">{entry.description}</td>
                  <td className="p-3">{entry.payment_reference}</td>
                  <td className="p-3 text-right">
                    <button type="button" onClick={() => removeEntry(row, entry)} className="text-red-500">Remove</button>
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
