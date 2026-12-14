import { useEffect, useState } from "react";
import { useAuth } from "../../admin/context/AuthContext";
import { listCourses, listCoursePayments, listCourseStudents, collectCourseFee } from "../../api/courses";

export default function CourseFees() {
  const { hasPermission } = useAuth();
  const canCollect = hasPermission("course-fees.collect") || hasPermission("course-fees.manage");
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [payments, setPayments] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ course_student_id: "", amount: "", paid_on: "", note: "" });
  const [error, setError] = useState("");

  const load = () => listCoursePayments({ course_id: courseId || undefined }).then((r) => setPayments(r.data?.data || []));
  useEffect(() => { listCourses().then((r) => setCourses(r.data?.data || [])); }, []);
  useEffect(() => { load(); listCourseStudents({ course_id: courseId || undefined }).then((r) => setStudents(r.data?.data || [])); }, [courseId]);

  async function collect(event) {
    event.preventDefault();
    setError("");
    try {
      await collectCourseFee(form);
      setForm({ course_student_id: "", amount: "", paid_on: "", note: "" });
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not record the fee.");
    }
  }

  return <div className="p-4 md:p-6">
    <h1 className="text-xl font-bold text-gray-800">Course fees</h1>
    <p className="mb-4 text-xs text-gray-500">Every payment is deposited into the Course Fees account. School fee invoices are not used.</p>
    {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mb-3 rounded-lg border px-2 py-1.5 text-sm">
      <option value="">All courses</option>
      {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
    </select>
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
      <button className="rounded-lg bg-teal-700 text-xs font-semibold text-white">Receive into Course Fees</button>
    </form>}
    <div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-[10px] uppercase text-gray-500"><tr><th className="px-3 py-2">Date</th><th>Student</th><th>Course</th><th>Amount</th><th>Note</th></tr></thead>
        <tbody>{payments.map((row) => <tr key={row.id} className="border-t">
          <td className="px-3 py-2">{row.paid_on}</td>
          <td>{row.course_student?.first_name} {row.course_student?.last_name}</td>
          <td>{row.course_student?.course?.name}</td>
          <td>{Number(row.amount).toLocaleString()}</td>
          <td className="text-xs text-gray-500">{row.note}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
