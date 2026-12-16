import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { useAuth } from "../../admin/context/AuthContext";
import {
  getFinanceCategories,
  getFinanceCategoryFormData,
  createFinanceCategory,
  deleteFinanceCategory,
  addSchoolLevelCategories,
  addCourseCategories,
} from "../../api/financial";

const blank = { kind: "school", branch_id: "", level: "", course_id: "", name: "", payment_purpose: "" };
const kindLabel = { school: "School level", course: "Course", unit: "Unit" };
const purposeLabel = { fee: "Fee", book: "Book", uniform: "Uniform", transport: "Transport" };

export default function FinanceCategories() {
  const { hasPermission } = useAuth();
  const can = (action) => hasPermission(`finance-categories.${action}`) || hasPermission("finance-categories.manage");
  const [rows, setRows] = useState([]);
  const [setup, setSetup] = useState({ branches: [], courses: [], levels: [], units: [], locked_branch_id: null });
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    const [list, data] = await Promise.all([getFinanceCategories(), getFinanceCategoryFormData()]);
    setRows(list.data?.data || []);
    const next = data.data?.data || {};
    setSetup(next);
    if (next.locked_branch_id) {
      setForm((current) => ({ ...current, branch_id: String(next.locked_branch_id) }));
    }
  }

  useEffect(() => {
    load().catch((error) => {
      Swal.fire("Could not load categories", error.response?.data?.message || "Try again.", "error");
    }).finally(() => setLoading(false));
  }, []);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await createFinanceCategory({
        kind: form.kind,
        branch_id: form.branch_id ? Number(form.branch_id) : null,
        level: form.level || null,
        course_id: form.course_id ? Number(form.course_id) : null,
        name: form.name,
        payment_purpose: form.payment_purpose || null,
      });
      setForm({ ...blank, branch_id: setup.locked_branch_id ? String(setup.locked_branch_id) : "" });
      await load();
    } catch (error) {
      const message = error.response?.data?.message
        || Object.values(error.response?.data?.errors || {})?.[0]?.[0]
        || "Try again.";
      Swal.fire("Could not save", message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function bulk(call) {
    try {
      const res = await call();
      setRows(res.data?.data || []);
      Swal.fire("Saved", res.data?.message || "Categories updated.", "success");
    } catch (error) {
      Swal.fire("Could not add them", error.response?.data?.message || "Try again.", "error");
    }
  }

  async function remove(id) {
    const answer = await Swal.fire({ title: "Remove this category?", icon: "warning", showCancelButton: true, confirmButtonColor: "#ef4444", confirmButtonText: "Remove" });
    if (!answer.isConfirmed) return;
    try {
      await deleteFinanceCategory(id);
      setRows((list) => list.filter((row) => row.id !== id));
    } catch (error) {
      const message = Object.values(error.response?.data?.errors || {})?.[0]?.[0] || error.response?.data?.message || "Try again.";
      Swal.fire("Could not remove", message, "error");
    }
  }

  return (
    <div className="px-4 py-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-gray-800">Finance categories</h2>
          <p className="text-xs text-gray-500">A budget is allocated to one of these. Schools come from branches, courses from the course list, and the other units are entered here.</p>
        </div>
        {can("create") && (
          <div className="flex gap-2">
            <button onClick={() => bulk(addSchoolLevelCategories)} className="px-3 py-1.5 rounded-lg border border-teal-200 text-teal-700 text-xs">Add school levels</button>
            <button onClick={() => bulk(addCourseCategories)} className="px-3 py-1.5 rounded-lg border border-teal-200 text-teal-700 text-xs">Add courses</button>
          </div>
        )}
      </div>

      {can("create") && (
        <form onSubmit={submit} className="bg-white border border-gray-200 rounded-xl p-4 mb-4 grid md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Type</label>
            <select value={form.kind} onChange={(e) => set("kind", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="school">School level</option>
              <option value="course">Course</option>
              <option value="unit">Other unit</option>
            </select>
          </div>
          {form.kind === "school" && (
            <>
              <div>
                <label className="block text-xs text-gray-500 mb-1">School</label>
                <select required disabled={!!setup.locked_branch_id} value={form.branch_id} onChange={(e) => set("branch_id", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm disabled:bg-gray-50">
                  <option value="">Select a branch</option>
                  {setup.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Level</label>
                <select required value={form.level} onChange={(e) => set("level", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                  <option value="">Select a level</option>
                  {setup.levels.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
                </select>
              </div>
            </>
          )}
          {form.kind === "course" && (
            <div className="md:col-span-2">
              <label className="block text-xs text-gray-500 mb-1">Course</label>
              <select required value={form.course_id} onChange={(e) => set("course_id", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                <option value="">Select a course</option>
                {setup.courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
              </select>
            </div>
          )}
          {form.kind === "unit" && (
            <>
              <div className="md:col-span-2">
                <label className="block text-xs text-gray-500 mb-1">Unit name</label>
                <input required value={form.name} onChange={(e) => set("name", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="نشر وفاق" />
                <div className="flex flex-wrap gap-1 mt-2">
                  {setup.units.map((unit) => (
                    <button type="button" key={unit.name} onClick={() => setForm((current) => ({ ...current, name: unit.name, payment_purpose: unit.payment_purpose || "" }))} className="px-2 py-0.5 rounded-full bg-gray-100 text-[11px] text-gray-600">
                      {unit.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Student payment</label>
                <select value={form.payment_purpose} onChange={(e) => set("payment_purpose", e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                  <option value="">None</option>
                  <option value="book">Book</option>
                  <option value="uniform">Uniform</option>
                  <option value="transport">Transport</option>
                </select>
              </div>
            </>
          )}
          <div className="flex items-end">
            <button disabled={saving} className="px-4 py-2 bg-teal-600 text-white rounded-lg text-xs disabled:opacity-50">{saving ? "Saving…" : "Add category"}</button>
          </div>
        </form>
      )}

      {loading ? <p className="text-sm text-gray-400">Loading…</p> : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                {["Category", "Type", "School", "Level", "Receives", ""].map((head) => <th key={head} className="p-3 text-left font-semibold">{head}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-gray-100">
                  <td className="p-3 font-semibold text-gray-800">{row.label}</td>
                  <td className="p-3">{kindLabel[row.kind] || row.kind}</td>
                  <td className="p-3">{row.branch_name || "—"}</td>
                  <td className="p-3">{row.level_label || "—"}</td>
                  <td className="p-3">{purposeLabel[row.payment_purpose] || "—"}</td>
                  <td className="p-3 text-right">
                    {can("delete") && <button onClick={() => remove(row.id)} className="px-2 py-1 rounded border border-red-200 text-red-500">Remove</button>}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-gray-400">No category yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
