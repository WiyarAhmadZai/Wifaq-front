import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../admin/context/AuthContext";
import {
  listCourses, createCourse, updateCourse, deleteCourse, getCourse,
  createCourseClass, updateCourseClass, deleteCourseClass,
} from "../../api/courses";

const empty = { name: "", code: "", description: "", start_date: "", end_date: "", status: "active" };
const emptyClass = { name: "", capacity: "", fee_amount: "", subjects: [] };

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
    const payload = {
      name: form.name,
      code: form.code,
      description: form.description,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      status: form.status || "active",
    };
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
    setClassForm({ ...emptyClass });
  }

  function editCourse(course) {
    setError("");
    setOpen(null);
    setForm({
      ...empty,
      ...course,
      start_date: course.start_date || "",
      end_date: course.end_date || "",
      description: course.description || "",
      status: course.status || "active",
    });
  }

  async function removeCourse(course) {
    if (!window.confirm(`Delete ${course.name}?`)) return;
    setError("");
    try {
      await deleteCourse(course.id);
      if (open?.id === course.id) setOpen(null);
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not delete the course.");
    }
  }

  async function saveClass(event) {
    event.preventDefault();
    setError("");
    const payload = {
      name: classForm.name,
      capacity: classForm.capacity || null,
      fee_amount: classForm.fee_amount,
      subjects: (classForm.subjects || [])
        .map((subject) => ({ name: subject.name.trim(), code: subject.code?.trim() || null }))
        .filter((subject) => subject.name),
    };
    try {
      if (classForm.id) await updateCourseClass(classForm.id, payload);
      else await createCourseClass(open.id, payload);
      openCourse(open.id);
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not save the class.");
    }
  }

  function editClass(item) {
    setClassForm({
      id: item.id,
      name: item.name,
      capacity: item.capacity || "",
      fee_amount: item.fee_amount ?? "",
      subjects: (item.subjects || []).map((subject) => ({ name: subject.name, code: subject.code || "" })),
    });
  }

  return <div className="p-4 md:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Courses</h1>
        <p className="text-xs text-gray-500">A course has a name and a code. Each class has its own fee and subjects. Saving a course also opens its own finance account.</p>
      </div>
      {can("courses.create") && <button type="button" onClick={() => setForm({ ...empty })} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">New course</button>}
    </div>
    {error && !open && !form && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((course) => <div key={course.id} className="rounded-xl border border-gray-200 bg-white p-4 hover:border-teal-600">
        <button type="button" onClick={() => openCourse(course.id)} className="w-full text-left">
          <div className="flex items-start justify-between gap-2">
            <b className="text-gray-800">{course.name}</b>
            <span className="text-[10px] font-semibold uppercase text-teal-700">{course.status}</span>
          </div>
          <p className="mt-1 text-xs font-semibold text-teal-800">{course.code}</p>
          <p className="mt-2 text-xs text-gray-500">{course.start_date || "—"} → {course.end_date || "—"}{course.duration_days ? ` · ${course.duration_days} days` : ""}</p>
          <p className="mt-2 text-sm font-semibold text-gray-700">{course.students_count} students · {course.classes_count} classes</p>
          {course.account_name && <p className="mt-1 text-xs text-gray-500">Account: {course.account_name}{course.account_balance == null ? "" : ` · ${Number(course.account_balance).toLocaleString()} AFN`}</p>}
        </button>
        {(can("courses.update") || can("courses.delete")) && <div className="mt-3 flex justify-end gap-2">
          {can("courses.update") && <button type="button" onClick={() => editCourse(course)} className="rounded-lg border px-2 py-1 text-xs font-semibold text-teal-800">Edit</button>}
          {can("courses.delete") && <button type="button" onClick={() => removeCourse(course)} className="rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-red-600">Delete</button>}
        </div>}
      </div>)}
    </div>

    {form && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={saveCourse} className="w-full max-w-lg rounded-xl bg-white p-4">
        <h2 className="font-bold text-gray-800">{form.id ? "Edit course" : "New course"}</h2>
        <p className="mb-3 mt-1 text-xs text-gray-500">The course itself has no fee. Saving it opens a finance account for that course. Then assign classes and set each class fee.</p>
        {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {[["name", "Name"], ["code", "Code"], ["start_date", "Start"], ["end_date", "End"]].map(([key, label]) =>
            <label key={key} className="text-xs font-semibold text-gray-600">{label}
              <input required={key === "name" || key === "code"} type={key.includes("date") ? "date" : "text"} value={form[key] || ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
            </label>)}
          <label className="text-xs font-semibold text-gray-600 sm:col-span-2">Description
            <textarea value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
          </label>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => { setForm(null); setError(""); }} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
          <button className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">Save</button>
        </div>
      </form>
    </div>}

    {open && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl bg-white p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="font-bold text-gray-800">{open.name}</h2>
            <p className="text-xs text-gray-500">{open.code} · {open.duration_days ? `${open.duration_days} days` : "No duration yet"} · {open.students_count} students</p>
          </div>
          <button type="button" onClick={() => setOpen(null)} className="text-gray-400">✕</button>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {can("courses.update") && <button type="button" onClick={() => editCourse(open)} className="rounded-lg border px-2 py-1 text-xs">Edit course</button>}
          {can("courses.delete") && <button type="button" onClick={() => removeCourse(open)} className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600">Delete</button>}
          {can("course-students.view") && <button type="button" onClick={() => navigate(`/courses/students?course=${open.id}`)} className="rounded-lg bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">Students</button>}
        </div>
        <h3 className="mb-1 text-sm font-bold text-gray-700">Classes</h3>
        <p className="mb-2 text-xs text-gray-500">Assign classes to this course. Set the fee and subjects on each class.</p>
        {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <table className="mb-3 w-full text-sm">
          <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th>Class</th><th>Students</th><th>Capacity</th><th>Class fee</th><th /></tr></thead>
          <tbody>{(open.classes || []).map((item) => <tr key={item.id} className="border-t align-top">
            <td className="py-1.5">
              <div>{item.name}</div>
              {(item.subjects || []).length > 0 && <div className="text-[11px] text-gray-400">{item.subjects.map((subject) => subject.name).join("، ")}</div>}
            </td>
            <td>{item.students_count}</td>
            <td>{item.capacity || "—"}</td>
            <td>{item.fee_amount == null ? "—" : `${Number(item.fee_amount).toLocaleString()} AFN`}</td>
            <td className="text-right">
              {can("course-classes.update") && <button type="button" className="text-xs text-teal-700" onClick={() => editClass(item)}>Edit</button>}
              {can("course-classes.delete") && <button type="button" className="ml-2 text-xs text-red-600" onClick={async () => { await deleteCourseClass(item.id); openCourse(open.id); load(); }}>Delete</button>}
            </td>
          </tr>)}</tbody>
        </table>
        {classForm && (classForm.id ? can("course-classes.update") : can("course-classes.create")) && <form onSubmit={saveClass} className="space-y-2 rounded-lg border border-dashed border-gray-200 p-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <input required placeholder="Class name" value={classForm.name || ""} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
            <input type="number" min="1" placeholder="Capacity" value={classForm.capacity || ""} onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
            <input required type="number" min="0" step="0.01" placeholder="Class fee" value={classForm.fee_amount} onChange={(e) => setClassForm({ ...classForm, fee_amount: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase text-gray-400">Subjects</div>
            {(classForm.subjects || []).map((subject, index) => <div key={index} className="mb-1 grid grid-cols-[1fr_8rem_auto] gap-1">
              <input required placeholder="Subject name" value={subject.name} onChange={(e) => {
                const subjects = [...classForm.subjects];
                subjects[index] = { ...subject, name: e.target.value };
                setClassForm({ ...classForm, subjects });
              }} className="rounded-lg border px-2 py-1.5 text-sm" />
              <input placeholder="Code" value={subject.code || ""} onChange={(e) => {
                const subjects = [...classForm.subjects];
                subjects[index] = { ...subject, code: e.target.value };
                setClassForm({ ...classForm, subjects });
              }} className="rounded-lg border px-2 py-1.5 text-sm" />
              <button type="button" className="px-2 text-xs text-red-600" onClick={() => setClassForm({ ...classForm, subjects: classForm.subjects.filter((_, i) => i !== index) })}>Remove</button>
            </div>)}
            <button type="button" className="text-xs font-semibold text-teal-700" onClick={() => setClassForm({ ...classForm, subjects: [...(classForm.subjects || []), { name: "", code: "" }] })}>Add subject</button>
          </div>
          <div className="flex justify-end gap-2">
            {classForm.id && <button type="button" className="rounded-lg border px-3 py-1.5 text-xs" onClick={() => setClassForm({ ...emptyClass })}>Cancel</button>}
            <button className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">{classForm.id ? "Update class" : "Add class"}</button>
          </div>
        </form>}
      </div>
    </div>}
  </div>;
}
