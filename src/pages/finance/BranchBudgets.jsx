import { Fragment, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { useAuth } from "../../admin/context/AuthContext";
import {
  getBranchBudgets,
  getBranchBudgetIntake,
  deleteBranchBudget,
  addBranchBudgetIncome,
  addBranchBudgetExpense,
  deleteBranchBudgetEntry,
  getBranchBudget,
  getExpenseFormData,
} from "../../api/financial";

const money = (n) => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function rowBalance(row) {
  return Number(row.actual_income || 0) - Number(row.actual_expense || 0);
}

function summarise(rows) {
  return rows.reduce((sum, row) => {
    sum.allocated += Number(row.allocated_amount || 0);
    sum.forecastIncome += Number(row.forecast_income || 0);
    sum.forecastExpense += Number(row.forecast_expense || 0);
    sum.actualIncome += Number(row.actual_income || 0);
    sum.actualExpense += Number(row.actual_expense || 0);
    const net = rowBalance(row);
    if (net > 0) sum.profit += net;
    else sum.loss += Math.abs(net);
    return sum;
  }, {
    allocated: 0,
    forecastIncome: 0,
    forecastExpense: 0,
    actualIncome: 0,
    actualExpense: 0,
    profit: 0,
    loss: 0,
  });
}

function EntryDialog({ kind, budget, onClose, onSave }) {
  const [amount, setAmount] = useState("");
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("");
  const [accountId, setAccountId] = useState(budget?.account_id ? String(budget.account_id) : "");
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [saving, setSaving] = useState(false);
  const title = kind === "income" ? "Add actual income" : "Add actual expense";

  useEffect(() => {
    if (kind !== "expense") return;
    getExpenseFormData()
      .then((res) => {
        setCategories(res.data?.data?.categories || []);
        const list = res.data?.data?.accounts || [];
        const linked = budget?.account_id
          ? list.filter((account) => String(account.id) === String(budget.account_id))
          : list;
        setAccounts(linked.length ? linked : list);
        if (budget?.account_id) setAccountId(String(budget.account_id));
      })
      .catch(() => {
        setCategories([]);
        setAccounts([]);
      });
  }, [kind]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { amount: Number(amount), entry_date: entryDate, description };
      if (kind === "expense") {
        body.expense_category = expenseCategory;
        body.account_id = Number(accountId);
      }
      await onSave(body);
      onClose();
    } catch (error) {
      Swal.fire("Could not save", error.response?.data?.message || "Try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={submit} className="bg-white border-t-4 border-teal-600 rounded-2xl w-full max-w-md p-5 shadow-xl">
        <h3 className="text-sm font-bold text-slate-900 mb-3">{title}</h3>
        {kind === "expense" && (
          <>
            <label className="block text-xs text-gray-500 mb-1">Expense type</label>
            <select required value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value)} className="w-full mb-3 px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="">Select expense</option>
              {categories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
            </select>
            <label className="block text-xs text-gray-500 mb-1">Payment account</label>
            <select required value={accountId} onChange={(e) => setAccountId(e.target.value)} disabled={Boolean(budget?.account_id)} className="w-full mb-3 px-3 py-2 border border-gray-200 rounded-lg text-sm disabled:bg-gray-50">
              <option value="">Select account</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.label} - {money(account.balance)}</option>)}
            </select>
            {budget?.account_name && <p className="mb-3 text-[11px] text-gray-500">Paid from {budget.account_name}.</p>}
          </>
        )}
        <label className="block text-xs text-gray-500 mb-1">Amount</label>
        <input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full mb-3 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
        <label className="block text-xs text-gray-500 mb-1">Date</label>
        <input required type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="w-full mb-3 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
        <label className="block text-xs text-gray-500 mb-1">Note</label>
        <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full mb-4 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200">Cancel</button>
          <button disabled={saving} className="px-3 py-1.5 text-xs rounded-lg bg-teal-600 text-white disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
}

const purposeLabel = { fee: "Fee", book: "Book", uniform: "Uniform", transport: "Transport", unspecified: "Not specified" };

function IntakePanel({ year, setYear, intake }) {
  return (
    <div className="mb-4 bg-white border border-teal-100 rounded-xl p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Student income</h3>
          <p className="text-[11px] text-gray-500">New admissions and promotions for the year, and the money students paid for each purpose.</p>
        </div>
        <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} className="w-24 px-2 py-1 border border-gray-200 rounded-lg text-sm" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className="rounded-lg bg-teal-50 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-teal-700">New admissions</div>
          <div className="text-sm font-semibold text-teal-900">{intake ? intake.new_admissions : "…"}</div>
        </div>
        <div className="rounded-lg bg-sky-50 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-sky-700">Promotions</div>
          <div className="text-sm font-semibold text-sky-900">{intake ? intake.promotions : "…"}</div>
        </div>
        {(intake?.payments || []).map((row) => (
          <div key={row.purpose} className="rounded-lg bg-emerald-50 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wide text-emerald-700">{purposeLabel[row.purpose] || row.purpose}</div>
            <div className="text-sm font-semibold text-emerald-800">{money(row.amount)}</div>
            <div className="text-[10px] text-emerald-700">{row.count} payments{Number(row.unallocated) > 0 ? ` · ${money(row.unallocated)} not on an allocation yet` : ""}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BalanceCell({ amount, inverted = false }) {
  if (amount > 0) return <span className={`font-semibold ${inverted ? "text-emerald-300" : "text-emerald-700"}`}>Profit {money(amount)}</span>;
  if (amount < 0) return <span className={`font-semibold ${inverted ? "text-rose-300" : "text-rose-700"}`}>Loss {money(Math.abs(amount))}</span>;
  return <span className={inverted ? "text-slate-300" : "text-slate-500"}>Even</span>;
}

function BalanceSummary({ rows }) {
  const totals = summarise(rows);
  const net = totals.actualIncome - totals.actualExpense;
  const forecastNet = totals.forecastIncome - totals.forecastExpense;
  const cards = [
    ["Allocated budget", money(totals.allocated), "text-white", "bg-slate-700"],
    ["Forecast income", money(totals.forecastIncome), "text-teal-100", "bg-teal-800"],
    ["Forecast expense", money(totals.forecastExpense), "text-amber-100", "bg-amber-900/50"],
    ["Actual income", money(totals.actualIncome), "text-emerald-100", "bg-emerald-900/50"],
    ["Actual expense", money(totals.actualExpense), "text-rose-100", "bg-rose-900/50"],
    ["Profit", money(totals.profit), "text-emerald-100", "bg-emerald-900/70"],
    ["Loss", money(totals.loss), "text-rose-100", "bg-rose-900/70"],
  ];

  return (
    <div className="mb-4 rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 to-teal-900 p-4 text-white shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-white">Balance</h3>
          <p className="text-[11px] text-slate-300">Totals of every allocation in this list. Profit and loss are counted per allocation, then added together.</p>
        </div>
        <div className="text-right">
          <div className={`text-sm font-bold ${net >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
            Net {net >= 0 ? "profit" : "loss"} {money(Math.abs(net))}
          </div>
          <div className="text-[11px] text-slate-300">
            Forecast {forecastNet >= 0 ? "profit" : "loss"} {money(Math.abs(forecastNet))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
        {cards.map(([label, value, tone, surface]) => (
          <div key={label} className={`rounded-lg px-3 py-2 ${surface}`}>
            <div className="text-[10px] uppercase tracking-wide text-white/70">{label}</div>
            <div className={`text-sm font-semibold ${tone}`}>{value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TotalRow({ rows }) {
  const totals = summarise(rows);
  const net = totals.actualIncome - totals.actualExpense;
  return (
    <tr className="border-t border-slate-700 bg-slate-900 font-semibold text-white">
      <td className="p-3 text-white">Total</td>
      <td className="p-3" />
      <td className="p-3">{money(totals.allocated)}</td>
      <td className="p-3 text-teal-200">{money(totals.forecastIncome)}</td>
      <td className="p-3 text-amber-200">{money(totals.forecastExpense)}</td>
      <td className="p-3 text-emerald-300">{money(totals.actualIncome)}</td>
      <td className="p-3 text-rose-300">{money(totals.actualExpense)}</td>
      <td className="p-3"><BalanceCell amount={net} inverted /></td>
      <td />
    </tr>
  );
}

export default function BranchBudgets() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const can = (action) => hasPermission(`branch-budgets.${action}`) || hasPermission("branch-budgets.manage");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [intake, setIntake] = useState(null);
  const [open, setOpen] = useState(null);
  const [entries, setEntries] = useState([]);
  const [dialog, setDialog] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const res = await getBranchBudgets();
      setRows(res.data?.data || []);
    } catch (error) {
      Swal.fire("Could not load allocations", error.response?.data?.message || "Try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    getBranchBudgetIntake(year)
      .then((res) => setIntake(res.data?.data || null))
      .catch(() => setIntake(null));
  }, [year, rows]);

  async function expand(id) {
    if (open === id) {
      setOpen(null);
      return;
    }
    const res = await getBranchBudget(id);
    setEntries(res.data?.data?.entries || []);
    setOpen(id);
  }

  async function saveEntry(body) {
    const call = dialog.kind === "income" ? addBranchBudgetIncome : addBranchBudgetExpense;
    await call(dialog.id, body);
    await load();
    if (open === dialog.id) {
      const res = await getBranchBudget(dialog.id);
      setEntries(res.data?.data?.entries || []);
    }
  }

  async function removeRow(id) {
    const answer = await Swal.fire({ title: "Remove this allocation?", icon: "warning", showCancelButton: true, confirmButtonColor: "#ef4444", confirmButtonText: "Remove" });
    if (!answer.isConfirmed) return;
    await deleteBranchBudget(id);
    setRows((list) => list.filter((row) => row.id !== id));
  }

  async function removeEntry(budgetId, entryId) {
    await deleteBranchBudgetEntry(budgetId, entryId);
    setEntries((list) => list.filter((row) => row.id !== entryId));
    await load();
  }

  return (
    <div className="px-4 py-4">
      <div className="mb-4 flex flex-col gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 p-4 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-teal-100">Finance · budget</p>
          <h2 className="text-base font-bold text-white">Branch allocations</h2>
          <p className="text-xs text-teal-50">Budget is set on the form. Actual income and expenses are added from this list.</p>
        </div>
        {can("create") && (
          <button onClick={() => navigate("/finance/branch-budgets/create")} className="px-3 py-1.5 bg-white text-teal-900 rounded-lg text-xs font-bold shadow-sm hover:bg-teal-50">
            Allocate budget
          </button>
        )}
      </div>

      <IntakePanel year={year} setYear={setYear} intake={intake} />

      {!loading && rows.length > 0 && <BalanceSummary rows={rows} />}

      {loading ? <p className="text-sm text-gray-400">Loading…</p> : rows.length === 0 ? (
        <div className="bg-white border border-teal-100 rounded-xl p-8 text-center shadow-sm">
          <p className="text-xs text-gray-400 mb-3">No branch allocation yet.</p>
          {can("create") && <button onClick={() => navigate("/finance/branch-budgets/create")} className="px-4 py-2 bg-teal-600 text-white rounded-lg text-xs">Allocate the first budget</button>}
        </div>
      ) : (
        <div className="bg-white border border-teal-100 rounded-xl overflow-x-auto shadow-sm">
          <table className="w-full text-xs">
            <thead className="bg-slate-900 text-slate-200">
              <tr>
                {["Category", "Year", "Allocated", "Forecast income", "Forecast expense", "Actual income", "Actual expense", "Balance", ""].map((head) => (
                  <th key={head} className="p-3 text-left font-semibold">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Fragment key={row.id}>
                  <tr className="border-t border-slate-100 transition-colors hover:bg-teal-50/40">
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">{row.category_name || row.branch_name}</div>
                      <div className="text-gray-400">{row.name}{row.account_name ? ` · ${row.account_name}` : ""}</div>
                    </td>
                    <td className="p-3">{row.year}</td>
                    <td className="p-3 font-semibold text-slate-900">{money(row.allocated_amount)}</td>
                    <td className="p-3 text-teal-700">{money(row.forecast_income)}</td>
                    <td className="p-3 text-amber-700">{money(row.forecast_expense)}</td>
                    <td className="p-3 text-emerald-700 font-semibold">{money(row.actual_income)}</td>
                    <td className="p-3 text-red-600 font-semibold">{money(row.actual_expense)}</td>
                    <td className="p-3"><BalanceCell amount={rowBalance(row)} /></td>
                    <td className="p-3 whitespace-nowrap text-right">
                      <button onClick={() => expand(row.id)} className="px-2 py-1 mr-1 rounded border border-teal-200 text-teal-800 hover:bg-teal-50">Records</button>
                      {can("add-income") && <button onClick={() => setDialog({ id: row.id, kind: "income" })} className="px-2 py-1 mr-1 rounded bg-emerald-50 text-emerald-700">Add income</button>}
                      {can("add-expense") && <button onClick={() => setDialog({ id: row.id, kind: "expense", budget: row })} className="px-2 py-1 mr-1 rounded bg-red-50 text-red-600">Add expense</button>}
                      {can("update") && <button onClick={() => navigate(`/finance/branch-budgets/edit/${row.id}`)} className="px-2 py-1 mr-1 rounded border border-teal-200 text-teal-700">Edit</button>}
                      {can("delete") && <button onClick={() => removeRow(row.id)} className="px-2 py-1 rounded border border-red-200 text-red-500">Remove</button>}
                    </td>
                  </tr>
                  {open === row.id && (
                    <tr className="bg-gray-50">
                      <td colSpan={9} className="bg-teal-50/40 p-3">
                        {entries.length === 0 ? <p className="text-gray-400">No actual income or expense recorded yet.</p> : (
                          <table className="w-full">
                            <tbody>
                              {entries.map((entry) => (
                                <tr key={entry.id} className="border-t border-gray-200">
                                  <td className="py-1">{entry.entry_date}</td>
                                  <td className={entry.kind === "income" ? "text-emerald-700" : "text-red-600"}>{entry.kind}</td>
                                  <td>{money(entry.amount)}</td>
                                  <td className="text-gray-500">{entry.description}</td>
                                  {can("delete") && (
                                    <td className="text-right"><button onClick={() => removeEntry(row.id, entry.id)} className="text-red-500">Remove</button></td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <TotalRow rows={rows} />
            </tfoot>
          </table>
        </div>
      )}

      {dialog && <EntryDialog kind={dialog.kind} budget={dialog.budget} onClose={() => setDialog(null)} onSave={saveEntry} />}
    </div>
  );
}
