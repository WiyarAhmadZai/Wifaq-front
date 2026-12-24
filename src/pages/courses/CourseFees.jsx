import { useEffect, useState } from "react";
import { useAuth } from "../../admin/context/AuthContext";
import CrudPage from "../../components/CrudPage";
import { listCourses, listCourseStudents, collectCourseFee, updateCourseFee } from "../../api/courses";

function day(value) {
  return String(value || "").slice(0, 10);
}

export default function CourseFees() {
  const { hasPermission, isSuperAdmin } = useAuth();
  const canCollect = isSuperAdmin || hasPermission("course-fees.collect") || hasPermission("course-fees.manage");
  const canChange = isSuperAdmin || canCollect;
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ course_student_id: "", amount: "", paid_on: "", note: "" });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [listKey, setListKey] = useState(0);

  const loadStudents = () => listCourseStudents({ course_id: courseId || undefined })
    .then((r) => setStudents(r.data?.data || []))
    .catch(() => {});
  const refreshList = () => {
    setListKey((key) => key + 1);
    loadStudents();
  };

  useEffect(() => { listCourses().then((r) => setCourses(r.data?.data || [])).catch(() => {}); }, []);
  useEffect(() => { loadStudents(); }, [courseId]);

  async function collect(event) {
    event.preventDefault();
    setError("");
    try {
      await collectCourseFee(form);
      setForm({ course_student_id: "", amount: "", paid_on: "", note: "" });
      refreshList();
    } catch (e) {
      setError(e.response?.data?.message || "Could not record the fee.");
    }
  }

  async function saveEdit(event) {
    event.preventDefault();
    setError("");
    try {
      await updateCourseFee(editing.id, {
        amount: editing.amount,
        paid_on: editing.paid_on,
        note: editing.note,
      });
      setEditing(null);
      refreshList();
    } catch (e) {
      setError(e.response?.data?.message || "Could not update the fee.");
    }
  }

  return <div className="p-4 md:p-6">
    <h1 className="text-xl font-bold text-gray-800">Course fees</h1>
    <p className="mb-4 text-xs text-gray-500">Every payment is deposited into that course’s own account. School fee invoices are not used.</p>
    {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mb-3 rounded-lg border px-2 py-1.5 text-sm">
      <option value="">All courses</option>
      {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
    </select>
    {courseId && courses.find((course) => String(course.id) === String(courseId))?.account_name && (
      <p className="mb-3 text-xs text-teal-800">This payment goes to {courses.find((course) => String(course.id) === String(courseId)).account_name}.</p>
    )}
    {canCollect && <form onSubmit={collect} className="mb-4 grid gap-2 rounded-xl border bg-white p-3 sm:grid-cols-5">
      <select required value={form.course_student_id} onChange={(e) => {
        const student = students.find((row) => String(row.id) === e.target.value);
        const balance = student ? Math.max(0, Number(student.fee_amount || 0) - Number(student.amount_paid || 0)) : 0;
        setForm({ ...form, course_student_id: e.target.value, amount: student ? String(Math.round(balance * 100) / 100) : "" });
      }} className="rounded-lg border px-2 py-1.5 text-sm sm:col-span-2">
        <option value="">Student</option>
        {students.map((row) => <option key={row.id} value={row.id}>{row.first_name} {row.last_name} — {row.course?.name} — due {Number(row.fee_amount || 0).toLocaleString()}</option>)}
      </select>
      <input required type="number" min="0.01" step="0.01" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
      <input required type="date" value={form.paid_on} onChange={(e) => setForm({ ...form, paid_on: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
      <button className="rounded-lg bg-teal-700 text-xs font-semibold text-white">Receive into the course account</button>
    </form>}
    {canChange && editing && (
      <form onSubmit={saveEdit} className="mb-4 grid gap-2 rounded-xl border border-teal-200 bg-white p-3 sm:grid-cols-5">
        <p className="self-center text-xs text-gray-600 sm:col-span-2">Editing {editing.student}</p>
        <input required type="number" min="0.01" step="0.01" value={editing.amount} onChange={(e) => setEditing({ ...editing, amount: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
        <input required type="date" value={editing.paid_on} onChange={(e) => setEditing({ ...editing, paid_on: e.target.value })} className="rounded-lg border px-2 py-1.5 text-sm" />
        <input value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} placeholder="Note" className="rounded-lg border px-2 py-1.5 text-sm" />
        <div className="flex gap-2 sm:col-span-5">
          <button className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">Save payment</button>
          <button type="button" onClick={() => setEditing(null)} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
        </div>
      </form>
    )}
    <CrudPage
      key={`${courseId}-${listKey}`}
      title="Course fee payments"
      apiEndpoint="/courses/payments"
      deleteEndpoint={canChange ? "/courses/payments" : null}
      baseParams={{ course_id: courseId || undefined }}
      onChanged={loadStudents}
      listColumns={[
        { key: "paid_on", label: "Date", render: (value) => day(value) },
        { key: "student", label: "Student", render: (_value, row) => `${row.course_student?.first_name || ""} ${row.course_student?.last_name || ""}`.trim() },
        { key: "course", label: "Course", render: (_value, row) => row.course_student?.course?.name || "" },
        { key: "amount", label: "Amount", render: (value) => Number(value || 0).toLocaleString() },
        { key: "note", label: "Note" },
      ]}
      rowActions={canChange ? (row) => (
        <button type="button" onClick={() => setEditing({
          id: row.id,
          student: `${row.course_student?.first_name || ""} ${row.course_student?.last_name || ""}`.trim(),
          amount: String(row.amount),
          paid_on: day(row.paid_on),
          note: row.note || "",
        })} className="mr-1 text-xs font-semibold text-teal-800">Edit</button>
      ) : null}
    />
  </div>;
}
