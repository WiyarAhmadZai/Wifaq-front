import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../admin/context/AuthContext";
import {
  listCourses, createCourse, updateCourse, deleteCourse, getCourse,
  createCourseClass, updateCourseClass, deleteCourseClass,
} from "../../api/courses";

const empty = { name: "", code: "", description: "", start_date: "", end_date: "", fee_amount: "", status: "active" };

export default function Courses() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const can = (name) => hasPermission(name) || hasPermission(`${name.split(".")[0]}.manage`);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState(null);
  const [classForm, setClassForm] = useState(null);
  const [error, setError] = useState("");

  const load = () => listCourses().then((r) => setRows(r.data?.data || [])).catch((e) => setError(e.response?.data?.message || "Could not load courses."));
  useEffect(() => { load(); }, []);

  async function saveCourse(event) {
    event.preventDefault();
    setError("");
    const payload = { ...form, fee_amount: form.fee_amount === "" ? 0 : form.fee_amount };
    try {
      if (form.id) await updateCourse(form.id, payload);
      else await createCourse(payload);
      setForm(null);
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not save the course.");
    }
  }

  async function openCourse(id) {
    const response = await getCourse(id);
    setOpen(response.data?.data || null);
    setClassForm({ name: "", capacity: "", fee_amount: "" });
  }

  async function saveClass(event) {
    event.preventDefault();
    const payload = {
      name: classForm.name,
      capacity: classForm.capacity || null,
      fee_amount: classForm.fee_amount === "" ? null : classForm.fee_amount,
    };
    if (classForm.id) await updateCourseClass(classForm.id, payload);
    else await createCourseClass(open.id, payload);
    openCourse(open.id);
    load();
  }

  return <div className="p-4 md:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Courses</h1>
        <p className="text-xs text-gray-500">Winter and other courses. Each course has its own classes and students, separate from the school.</p>
      </div>
      {can("courses.create") && <button type="button" onClick={() => setForm({ ...empty })} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">New course</button>}
    </div>
    {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((course) => <button key={course.id} type="button" onClick={() => openCourse(course.id)} className="rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-teal-600">
        <div className="flex items-start justify-between gap-2">
          <b className="text-gray-800">{course.name}</b>
          <span className="text-[10px] font-semibold uppercase text-teal-700">{course.status}</span>
        </div>
        <p className="mt-2 text-xs text-gray-500">{course.start_date || "—"} → {course.end_date || "—"}{course.duration_days ? ` · ${course.duration_days} days` : ""}</p>
        <p className="mt-2 text-sm font-semibold text-gray-700">{course.students_count} students · {course.classes_count} classes</p>
        <p className="text-xs text-gray-500">Fee {Number(course.fee_amount || 0).toLocaleString()} AFN</p>
      </button>)}
    </div>

    {form && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={saveCourse} className="w-full max-w-lg rounded-xl bg-white p-4">
        <h2 className="mb-3 font-bold text-gray-800">{form.id ? "Edit course" : "New course"}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {[["name", "Name"], ["code", "Code"], ["start_date", "Start"], ["end_date", "End"], ["fee_amount", "Fee"]].map(([key, label]) =>
            <label key={key} className="text-xs font-semibold text-gray-600">{label}
              <input required={key === "name"} type={key.includes("date") ? "date" : key === "fee_amount" ? "number" : "text"} value={form[key] || ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
            </label>)}
          <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Description
            <textarea value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
          </label>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => setForm(null)} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
          <button className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">Save</button>
        </div>
      </form>
    </div>}

    {open && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl bg-white p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="font-bold text-gray-800">{open.name}</h2>
            <p className="text-xs text-gray-500">{open.duration_days ? `${open.duration_days} days` : "No duration yet"} · {open.students_count} students</p>
          </div>
          <button type="button" onClick={() => setOpen(null)} className="text-gray-400">✕</button>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {can("courses.update") && <button type="button" onClick={() => { setForm(open); setOpen(null); }} className="rounded-lg border px-2 py-1 text-xs">Edit course</button>}
          {can("courses.delete") && <button type="button" onClick={async () => { if (window.confirm("Delete this course?")) { await deleteCourse(open.id); setOpen(null); load(); } }} className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600">Delete</button>}
          {can("course-students.view") && <button type="button" onClick={() => navigate(`/courses/students?course=${open.id}`)} className="rounded-lg bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">Students</button>}
        </div>
        <h3 className="mb-2 text-sm font-bold text-gray-700">Classes</h3>
        <table className="mb-3 w-full text-sm">
          <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th>Class</th><th>Students</th><th>Capacity</th><th>Fee</th><th /></tr></thead>
          <tbody>{(open.classes || []).map((item) => <tr key={item.id} className="border-t">
            <td className="py-1.5">{item.name}</td>
            <td>{item.students_count}</td>
            <td>{item.capacity || "—"}</td>
            <td>{item.fee_amount ?? "Course fee"}</td>
            <td className="text-right">
              {can("course-classes.update") && <button type="button" className="text-xs text-teal-700" onClick={() => setClassForm(item)}>Edit</button>}
              {can("course-classes.delete") && <button type="button" className="ml-2 text-xs text-red-600" onClick={async () => { await deleteCourseClass(item.id); openCourse(open.id); load(); }}>Delete</button>}
            </td>
          </tr>)}</tbody>
        </table>
        {can("course-classes.create") && classForm && <form onSubmit={saveClass} className="grid gap-2 sm:grid-cols-4">
          <input required placeholder="Class name" value={classForm.name || ""} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
          <input type="number" placeholder="Capacity" value={classForm.capacity || ""} onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
          <input type="number" placeholder="Fee override" value={classForm.fee_amount || ""} onChange={(e) => setClassForm({ ...classForm, fee_amount: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
          <button className="rounded-lg bg-teal-700 text-xs font-semibold text-white">{classForm.id ? "Update class" : "Add class"}</button>
        </form>}
      </div>
    </div>}
  </div>;
}
