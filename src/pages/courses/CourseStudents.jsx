import { useEffect, useState } from "react";
import { FiCheck, FiEdit2, FiTrash2, FiUserPlus } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../admin/context/AuthContext";
import { get } from "../../api/axios";
import {
  listCourses, getCourse, listCourseStudents, registerCourseStudent,
  updateCourseStudent, deleteCourseStudent, promoteCourseStudent,
} from "../../api/courses";

const blank = { first_name: "", last_name: "", father_name: "", phone: "", gender: "", date_of_birth: "", address: "", course_id: "", course_class_id: "", discount_percent: "" };

function money(value) {
  return Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function amountDue(listFee, discount) {
  const list = Number(listFee || 0);
  const percent = discount === "" || discount == null ? 0 : Number(discount);
  if (!Number.isFinite(percent)) return list;
  return Math.round(list * (1 - percent / 100) * 100) / 100;
}

export default function CourseStudents() {
  const { hasPermission } = useAuth();
  const can = (name) => hasPermission(name) || hasPermission("course-students.manage");
  const [params] = useSearchParams();
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [rows, setRows] = useState([]);
  const [courseId, setCourseId] = useState(params.get("course") || "");
  const [form, setForm] = useState(null);
  const [promote, setPromote] = useState(null);
  const [schoolClasses, setSchoolClasses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState("");

  const load = () => listCourseStudents({ course_id: courseId || undefined }).then((r) => setRows(r.data?.data || []));
  useEffect(() => { listCourses().then((r) => setCourses(r.data?.data || [])); }, []);
  useEffect(() => { load(); }, [courseId]);
  useEffect(() => {
    if (!form?.course_id) return;
    getCourse(form.course_id).then((r) => setClasses(r.data?.data?.classes || []));
  }, [form?.course_id]);

  async function save(event) {
    event.preventDefault();
    setError("");
    const discount = form.discount_percent === "" || form.discount_percent == null ? 0 : Number(form.discount_percent);
    if (discount !== 0 && (!Number.isFinite(discount) || discount < 1 || discount > 100)) {
      setError("A discount must be from 1 to 100. Decimals are allowed.");
      return;
    }
    const selected = classes.find((item) => String(item.id) === String(form.course_class_id));
    if (selected && (selected.fee_amount === null || selected.fee_amount === "")) {
      setError("Set the fee on this class before registering a student.");
      return;
    }
    const payload = {
      course_id: form.course_id,
      course_class_id: form.course_class_id,
      first_name: form.first_name,
      last_name: form.last_name || null,
      father_name: form.father_name || null,
      phone: form.phone || null,
      gender: form.gender || null,
      date_of_birth: form.date_of_birth || null,
      address: form.address || null,
      discount_percent: discount,
    };
    try {
      if (form.id) await updateCourseStudent(form.id, payload);
      else await registerCourseStudent(payload);
      setForm(null);
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not save the student.");
    }
  }

  async function sendToSchool(event) {
    event.preventDefault();
    setError("");
    try {
      await promoteCourseStudent(promote.id, { school_class_id: promote.school_class_id });
      setPromote(null);
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not enroll this student in the school.");
    }
  }

  return <div className="p-4 md:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Course students</h1>
        <p className="text-xs text-gray-500">Choose the course, then the class. The class fee is filled in automatically. A discount, if you give one, is from 1 to 100 and may include decimals. Course fees stay separate from school fees.</p>
      </div>
      {can("course-students.create") && <button type="button" onClick={() => setForm({ ...blank, course_id: courseId })} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">Register student</button>}
    </div>
    {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mb-3 rounded-lg border px-2 py-1.5 text-sm">
      <option value="">All courses</option>
      {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
    </select>
    <div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-gray-50 text-left text-[10px] uppercase text-gray-500"><tr>
          <th className="px-3 py-2">Student</th><th>Course</th><th>Class</th><th>Class fee</th><th>Discount</th><th>Amount due</th><th>Paid</th><th>Actions</th>
        </tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id} className="border-t">
          <td className="px-3 py-2"><b>{row.first_name} {row.last_name}</b><div className="text-[11px] text-gray-400">{row.father_name} {row.phone}</div></td>
          <td>{row.course?.name}</td>
          <td>{row.course_class?.name || "—"}</td>
          <td>{money(row.list_fee ?? row.fee_amount)}</td>
          <td>{Number(row.discount_percent || 0) > 0 ? `${Number(row.discount_percent)}%` : "—"}</td>
          <td>{money(row.fee_amount)}</td>
          <td>{money(row.amount_paid)}</td>
          <td className="whitespace-nowrap py-2">
            <div className="flex items-center gap-1">
              {can("course-students.update") && <button type="button" title="Edit" className="rounded-lg p-1.5 text-teal-700 hover:bg-teal-50" onClick={() => setForm({ ...row, discount_percent: Number(row.discount_percent || 0) > 0 ? row.discount_percent : "" })}><FiEdit2 className="h-3.5 w-3.5" /></button>}
              {can("course-students.promote") && !row.promoted_student_id && !row.student_id && <button type="button" title="Enroll in school" className="rounded-lg p-1.5 text-indigo-700 hover:bg-indigo-50" onClick={async () => {
                if (!schoolClasses.length) {
                  const response = await get("/student-management/students/filter-options");
                  const body = response.data?.data || response.data || {};
                  setSchoolClasses(body.classes || []);
                  setBranches(body.branches || []);
                }
                setPromote({ id: row.id, branch_id: "", school_class_id: "" });
              }}><FiUserPlus className="h-3.5 w-3.5" /></button>}
              {row.promoted_student_id && <span title="In school" className="rounded-lg p-1.5 text-emerald-700"><FiCheck className="h-3.5 w-3.5" /></span>}
              {can("course-students.delete") && <button type="button" title="Remove" className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" onClick={async () => { await deleteCourseStudent(row.id); load(); }}><FiTrash2 className="h-3.5 w-3.5" /></button>}
            </div>
          </td>
        </tr>)}</tbody>
      </table>
    </div>

    {form && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={save} className="w-full max-w-lg rounded-xl bg-white p-4">
        <h2 className="mb-3 font-bold">{form.id ? "Edit course student" : "Register a new course student"}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-semibold text-gray-600">Course
            <select required disabled={!!form.id} value={form.course_id || ""} onChange={(e) => setForm({ ...form, course_id: e.target.value, course_class_id: "" })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm disabled:bg-gray-50">
              <option value="">Select</option>
              {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">Class
            <select required value={form.course_class_id || ""} onChange={(e) => setForm({ ...form, course_class_id: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm">
              <option value="">Select</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {[["first_name", "First name"], ["last_name", "Last name"], ["father_name", "Father name"], ["phone", "Phone"], ["date_of_birth", "Date of birth"], ["address", "Address"]].map(([key, label]) =>
            <label key={key} className="text-xs font-semibold text-gray-600">{label}
              <input required={key === "first_name"} type={key === "date_of_birth" ? "date" : "text"} value={form[key] || ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
            </label>)}
          <label className="text-xs font-semibold text-gray-600">Gender
            <select value={form.gender || ""} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm">
              <option value="">Select</option><option value="male">Male</option><option value="female">Female</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">Discount %
            <input type="number" min="1" max="100" step="0.01" placeholder="No discount" value={form.discount_percent ?? ""} onChange={(e) => setForm({ ...form, discount_percent: e.target.value })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
          </label>
          {(() => {
            const selected = classes.find((item) => String(item.id) === String(form.course_class_id));
            if (!selected) return <p className="text-xs text-gray-500 sm:col-span-2">Select a class. Its fee is applied automatically.</p>;
            return <div className="rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-900 sm:col-span-2">
              <div>Class fee: {money(selected.fee_amount)} AFN</div>
              {(selected.subjects || []).length > 0 && <div className="mt-1">Subjects: {selected.subjects.map((subject) => subject.name).join("، ")}</div>}
              <div className="mt-1 font-semibold">Amount due: {money(amountDue(selected.fee_amount, form.discount_percent))} AFN</div>
              <div className="mt-1 text-teal-800">Leave the discount empty when there is none. A discount is from 1 to 100, and decimals are allowed. This amount is a course fee, not a school fee.</div>
            </div>;
          })()}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => setForm(null)} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
          <button className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">Save</button>
        </div>
      </form>
    </div>}

    {promote && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={sendToSchool} className="w-full max-w-md rounded-xl bg-white p-4">
        <h2 className="font-bold text-gray-800">Enroll in the school</h2>
        <p className="mt-1 text-xs text-gray-500">One click creates the family, phase 1 and phase 2 from the details already saved on this course student. Choose the branch first, then the class in that branch.</p>
        <select required value={promote.branch_id} onChange={(e) => setPromote({ ...promote, branch_id: e.target.value, school_class_id: "" })} className="mt-3 w-full rounded-lg border px-2 py-1.5 text-sm">
          <option value="">Branch</option>
          {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select>
        <select required disabled={!promote.branch_id} value={promote.school_class_id} onChange={(e) => setPromote({ ...promote, school_class_id: e.target.value })} className="mt-2 w-full rounded-lg border px-2 py-1.5 text-sm disabled:bg-gray-50">
          <option value="">{promote.branch_id ? "School class" : "Select a branch first"}</option>
          {schoolClasses.filter((item) => String(item.branch_id) === String(promote.branch_id)).map((item) => <option key={item.id} value={item.id}>{item.class_name || item.name} {item.section || ""}</option>)}
        </select>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => setPromote(null)} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
          <button className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white">Create school enrollment</button>
        </div>
      </form>
    </div>}
  </div>;
}
