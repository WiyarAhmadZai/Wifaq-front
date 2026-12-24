import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Swal from "sweetalert2";
import {
  getBranchBudgetFormData,
  getBranchBudgetForecast,
  getBranchBudget,
  createBranchBudget,
  updateBranchBudget,
} from "../../api/financial";

const blank = {
  finance_category_id: "",
  name: "",
  year: new Date().getFullYear(),
  start_date: `${new Date().getFullYear()}-01-01`,
  end_date: `${new Date().getFullYear()}-12-31`,
  allocated_amount: "",
  forecast_income: "0",
  forecast_expense: "0",
  notes: "",
};

export default function BranchBudgetForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(blank);
  const [categories, setCategories] = useState([]);
  const [hint, setHint] = useState("");
  const [saving, setSaving] = useState(false);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function pullForecast(categoryId, year) {
    if (!categoryId || !year) return;
    const res = await getBranchBudgetForecast({ finance_category_id: categoryId, year });
    const data = res.data?.data || {};
    setForm((current) => ({
      ...current,
      forecast_income: String(data.forecast_income ?? 0),
      forecast_expense: String(data.forecast_expense ?? 0),
    }));
    setHint(data.based_on_year ? `Filled from actual income and expenses in ${data.based_on_year}. You can change both numbers.` : "");
  }

  useEffect(() => {
    (async () => {
      const setup = await getBranchBudgetFormData();
      setCategories(setup.data?.data?.categories || []);
      if (id) {
        const res = await getBranchBudget(id);
        const row = res.data?.data || {};
        if (row.finance_category_id) {
          setCategories((current) => current.some((category) => String(category.id) === String(row.finance_category_id))
            ? current
            : [...current, { id: row.finance_category_id, kind: row.category_kind || "school", label: row.category_name || "Saved category" }]);
        }
        setForm({
          finance_category_id: String(row.finance_category_id || ""),
          name: row.name || "",
          year: row.year || blank.year,
          start_date: row.start_date || blank.start_date,
          end_date: row.end_date || blank.end_date,
          allocated_amount: String(row.allocated_amount ?? ""),
          forecast_income: String(row.forecast_income ?? 0),
          forecast_expense: String(row.forecast_expense ?? 0),
          notes: row.notes || "",
        });
        setHint("These forecast figures are the ones saved for this allocation. You can edit them.");
      }
    })().catch((error) => {
      Swal.fire("Could not open the form", error.response?.data?.message || "Try again.", "error");
    });
  }, [id]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    const body = {
      ...form,
      finance_category_id: Number(form.finance_category_id),
      year: Number(form.year),
      allocated_amount: Number(form.allocated_amount || 0),
      forecast_income: Number(form.forecast_income || 0),
      forecast_expense: Number(form.forecast_expense || 0),
    };
    try {
      if (id) await updateBranchBudget(id, body);
      else await createBranchBudget(body);
      navigate("/finance/branch-budgets");
    } catch (error) {
      const message = error.response?.data?.message
        || Object.values(error.response?.data?.errors || {})?.[0]?.[0]
        || "Try again.";
      Swal.fire("Could not save", message, "error");
    } finally {
      setSaving(false);
    }
  }

  const groups = [
    ["school", "Branches"],
    ["course", "Courses"],
    ["unit", "Units"],
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-4">
      <header className="mb-4 rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 p-4 text-white shadow-sm">
        <p className="text-[10px] font-bold uppercase tracking-widest text-teal-100">Finance · budget</p>
        <h2 className="mt-1 text-base font-bold text-white">{id ? "Edit allocation" : "Allocate a budget"}</h2>
        <p className="mt-1 text-xs text-teal-50">Pick the branch, course, or unit first. Forecast income and forecast expense start from last year and stay editable.</p>
      </header>
      <form onSubmit={submit} className="space-y-3 rounded-xl border border-teal-100 border-t-4 border-t-teal-600 bg-white p-4 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
          <select required value={form.finance_category_id} onChange={(e) => { set("finance_category_id", e.target.value); if (!id) pullForecast(e.target.value, form.year); }} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100">
            <option value="">Select a category</option>
            {groups.map(([kind, label]) => {
              const items = categories.filter((category) => category.kind === kind);
              if (items.length === 0) return null;
              return (
                <optgroup key={kind} label={label}>
                  {items.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                </optgroup>
              );
            })}
          </select>
          {categories.length === 0 && (
            <p className="text-[11px] text-amber-700 mt-1">No category yet. <Link to="/finance/categories" className="underline">Add a branch, course, or unit first.</Link></p>
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Name</label>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" placeholder="Annual allocation" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Year</label>
            <input required type="number" value={form.year} onChange={(e) => { set("year", e.target.value); if (!id) pullForecast(form.finance_category_id, e.target.value); }} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">From</label>
            <input required type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">To</label>
            <input required type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Allocated budget</label>
          <input required type="number" min="0" step="0.01" value={form.allocated_amount} onChange={(e) => set("allocated_amount", e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-emerald-700">Forecast income</label>
            <input required type="number" min="0" step="0.01" value={form.forecast_income} onChange={(e) => set("forecast_income", e.target.value)} className="w-full rounded-lg border border-emerald-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-rose-700">Forecast expense</label>
            <input required type="number" min="0" step="0.01" value={form.forecast_expense} onChange={(e) => set("forecast_expense", e.target.value)} className="w-full rounded-lg border border-rose-200 px-3 py-2 text-sm focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-100" />
          </div>
        </div>
        {hint && <p className="text-[11px] text-teal-700">{hint}</p>}
        {id && (
          <button type="button" onClick={() => pullForecast(form.finance_category_id, form.year)} className="text-xs text-teal-700 underline">Replace the forecast with last year's actuals</button>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Notes</label>
          <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => navigate("/finance/branch-budgets")} className="rounded-lg bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">Cancel</button>
          <button disabled={saving} className="rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50">{saving ? "Saving…" : "Save allocation"}</button>
        </div>
      </form>
    </div>
  );
}
