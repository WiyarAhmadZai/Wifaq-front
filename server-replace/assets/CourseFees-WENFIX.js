import { u as useAuth, j as jsx, h as put, d as del } from "./index-WENFIX.js";
import { b as React } from "./react-core-DeyPPsFY.js";
import { l as listCourses, h as listStudents, j as listPayments, k as collectFee } from "./courses-CMxAEXK_.js";
import "./ui-libs-CZCIYDgo.js";

const { useEffect, useState } = React;

function day(value) {
  return String(value || "").slice(0, 10);
}

function CourseFees() {
  const { hasPermission, isSuperAdmin } = useAuth();
  const canChange = Boolean(isSuperAdmin) || hasPermission("course-fees.collect") || hasPermission("course-fees.manage");
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [payments, setPayments] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ course_student_id: "", amount: "", paid_on: "", note: "" });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");

  const load = () => listPayments({ course_id: courseId || undefined })
    .then((response) => setPayments(response.data?.data || []))
    .catch((e) => setError(e.response?.data?.message || "Could not load payments."));
  const loadStudents = () => listStudents({ course_id: courseId || undefined })
    .then((response) => setStudents(response.data?.data || []))
    .catch(() => {});

  useEffect(() => { listCourses().then((response) => setCourses(response.data?.data || [])).catch(() => {}); }, []);
  useEffect(() => { load(); loadStudents(); }, [courseId]);

  async function collect(event) {
    event.preventDefault();
    setError("");
    try {
      await collectFee(form);
      setForm({ course_student_id: "", amount: "", paid_on: "", note: "" });
      load();
      loadStudents();
    } catch (e) {
      setError(e.response?.data?.message || "Could not record the fee.");
    }
  }

  async function saveEdit(event) {
    event.preventDefault();
    setError("");
    try {
      await put(`/courses/payments/${editing.id}`, {
        amount: editing.amount,
        paid_on: editing.paid_on,
        note: editing.note,
      });
      setEditing(null);
      load();
      loadStudents();
    } catch (e) {
      setError(e.response?.data?.message || "Could not update the fee.");
    }
  }

  async function remove(row) {
    if (!window.confirm("Remove this payment? The amount will leave the course account.")) return;
    setError("");
    try {
      await del(`/courses/payments/${row.id}`);
      if (editing?.id === row.id) setEditing(null);
      load();
      loadStudents();
    } catch (e) {
      setError(e.response?.data?.message || "Could not remove the fee.");
    }
  }

  const selected = courses.find((course) => String(course.id) === String(courseId));

  return jsx.jsxs("div", { className: "p-4 md:p-6", children: [
    jsx.jsx("h1", { className: "text-xl font-bold text-gray-800", children: "Course fees" }),
    jsx.jsx("p", { className: "mb-4 text-xs text-gray-500", children: "Every payment is deposited into that course’s own account. School fee invoices are not used." }),
    error && jsx.jsx("p", { className: "mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700", children: error }),
    jsx.jsxs("select", { value: courseId, onChange: (event) => setCourseId(event.target.value), className: "mb-3 rounded-lg border px-2 py-1.5 text-sm", children: [
      jsx.jsx("option", { value: "", children: "All courses" }),
      courses.map((course) => jsx.jsx("option", { value: course.id, children: course.name }, course.id)),
    ] }),
    courseId && selected?.account_name && jsx.jsxs("p", { className: "mb-3 text-xs text-teal-800", children: ["This payment goes to ", selected.account_name, "."] }),
    canChange && jsx.jsxs("form", { onSubmit: collect, className: "mb-4 grid gap-2 rounded-xl border bg-white p-3 sm:grid-cols-5", children: [
      jsx.jsxs("select", { required: true, value: form.course_student_id, onChange: (event) => {
        const student = students.find((row) => String(row.id) === event.target.value);
        const balance = student ? Math.max(0, Number(student.fee_amount || 0) - Number(student.amount_paid || 0)) : 0;
        setForm({ ...form, course_student_id: event.target.value, amount: student ? String(Math.round(balance * 100) / 100) : "" });
      }, className: "rounded-lg border px-2 py-1.5 text-sm sm:col-span-2", children: [
        jsx.jsx("option", { value: "", children: "Student" }),
        students.map((row) => jsx.jsxs("option", { value: row.id, children: [row.first_name, " ", row.last_name, " — ", row.course?.name, " — due ", Number(row.fee_amount || 0).toLocaleString()] }, row.id)),
      ] }),
      jsx.jsx("input", { required: true, type: "number", min: "0.01", step: "0.01", placeholder: "Amount", value: form.amount, onChange: (event) => setForm({ ...form, amount: event.target.value }), className: "rounded-lg border px-2 py-1.5 text-sm" }),
      jsx.jsx("input", { required: true, type: "date", value: form.paid_on, onChange: (event) => setForm({ ...form, paid_on: event.target.value }), className: "rounded-lg border px-2 py-1.5 text-sm" }),
      jsx.jsx("button", { className: "rounded-lg bg-teal-700 text-xs font-semibold text-white", children: "Receive into the course account" }),
    ] }),
    canChange && editing && jsx.jsxs("form", { onSubmit: saveEdit, className: "mb-4 grid gap-2 rounded-xl border border-teal-200 bg-white p-3 sm:grid-cols-5", children: [
      jsx.jsxs("p", { className: "self-center text-xs text-gray-600 sm:col-span-2", children: ["Editing ", editing.student] }),
      jsx.jsx("input", { required: true, type: "number", min: "0.01", step: "0.01", value: editing.amount, onChange: (event) => setEditing({ ...editing, amount: event.target.value }), className: "rounded-lg border px-2 py-1.5 text-sm" }),
      jsx.jsx("input", { required: true, type: "date", value: editing.paid_on, onChange: (event) => setEditing({ ...editing, paid_on: event.target.value }), className: "rounded-lg border px-2 py-1.5 text-sm" }),
      jsx.jsx("input", { value: editing.note, onChange: (event) => setEditing({ ...editing, note: event.target.value }), placeholder: "Note", className: "rounded-lg border px-2 py-1.5 text-sm" }),
      jsx.jsxs("div", { className: "flex gap-2 sm:col-span-5", children: [
        jsx.jsx("button", { className: "rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white", children: "Save payment" }),
        jsx.jsx("button", { type: "button", onClick: () => setEditing(null), className: "rounded-lg border px-3 py-1.5 text-xs", children: "Cancel" }),
      ] }),
    ] }),
    jsx.jsx("div", { className: "overflow-x-auto rounded-xl border bg-white", children: jsx.jsxs("table", { className: "w-full text-sm", children: [
      jsx.jsx("thead", { className: "bg-gray-50 text-left text-[10px] uppercase text-gray-500", children: jsx.jsxs("tr", { children: [
        jsx.jsx("th", { className: "px-3 py-2", children: "Date" }),
        jsx.jsx("th", { children: "Student" }),
        jsx.jsx("th", { children: "Course" }),
        jsx.jsx("th", { children: "Amount" }),
        jsx.jsx("th", { children: "Note" }),
        canChange && jsx.jsx("th", { className: "px-3 py-2 text-right", children: "Actions" }),
      ] }) }),
      jsx.jsx("tbody", { children: payments.map((row) => jsx.jsxs("tr", { className: "border-t", children: [
        jsx.jsx("td", { className: "px-3 py-2", children: day(row.paid_on) }),
        jsx.jsxs("td", { children: [row.course_student?.first_name, " ", row.course_student?.last_name] }),
        jsx.jsx("td", { children: row.course_student?.course?.name }),
        jsx.jsx("td", { children: Number(row.amount).toLocaleString() }),
        jsx.jsx("td", { className: "text-xs text-gray-500", children: row.note }),
        canChange && jsx.jsxs("td", { className: "px-3 py-2 text-right whitespace-nowrap", children: [
          jsx.jsx("button", { type: "button", onClick: () => setEditing({
            id: row.id,
            student: `${row.course_student?.first_name || ""} ${row.course_student?.last_name || ""}`.trim(),
            amount: String(row.amount),
            paid_on: day(row.paid_on),
            note: row.note || "",
          }), className: "mr-2 rounded-lg border border-teal-700 px-2 py-1 text-xs font-bold text-teal-800", children: "Edit" }),
          jsx.jsx("button", { type: "button", onClick: () => remove(row), className: "rounded-lg border border-red-700 px-2 py-1 text-xs font-bold text-red-700", children: "Delete" }),
        ] }),
      ] }, row.id)) }),
    ] }) }),
  ] });
}

export { CourseFees as default };
