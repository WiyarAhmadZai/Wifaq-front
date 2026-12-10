import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../admin/context/AuthContext";
import { get } from "../../api/axios";
import {
  listCourses, getCourse, listCourseStudents, registerCourseStudent,
  updateCourseStudent, deleteCourseStudent, promoteCourseStudent,
} from "../../api/courses";

const blank = { first_name: "", last_name: "", father_name: "", phone: "", gender: "", date_of_birth: "", address: "", course_id: "", course_class_id: "", fee_amount: "" };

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
    try {
      if (form.id) await updateCourseStudent(form.id, form);
      else await registerCourseStudent(form);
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
        <p className="text-xs text-gray-500">These students stay on the course. They do not join a school class until you enroll them in the school.</p>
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
          <th className="px-3 py-2">Student</th><th>Course</th><th>Class</th><th>Fee</th><th>Paid</th><th>Actions</th>
        </tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id} className="border-t">
          <td className="px-3 py-2"><b>{row.first_name} {row.last_name}</b><div className="text-[11px] text-gray-400">{row.father_name} {row.phone}</div></td>
          <td>{row.course?.name}</td>
          <td>{row.course_class?.name || "—"}</td>
          <td>{Number(row.fee_amount || 0).toLocaleString()}</td>
          <td>{Number(row.amount_paid || 0).toLocaleString()}</td>
          <td className="whitespace-nowrap py-2">
            {can("course-students.update") && <button type="button" className="text-xs text-teal-700" onClick={() => setForm(row)}>Edit</button>}
            {can("course-students.promote") && !row.promoted_student_id && !row.student_id && <button type="button" className="ml-2 text-xs font-semibold text-indigo-700" onClick={async () => {
              if (!schoolClasses.length) {
                const response = await get("/student-management/students/filter-options");
                setSchoolClasses(response.data?.data?.classes || response.data?.classes || []);
              }
              setPromote({ id: row.id, school_class_id: "" });
            }}>Enroll in school</button>}
            {row.promoted_student_id && <span className="ml-2 text-[11px] text-emerald-700">In school</span>}
            {can("course-students.delete") && <button type="button" className="ml-2 text-xs text-red-600" onClick={async () => { await deleteCourseStudent(row.id); load(); }}>Remove</button>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>

    {form && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={save} className="w-full max-w-lg rounded-xl bg-white p-4">
        <h2 className="mb-3 font-bold">{form.id ? "Edit course student" : "Register a new course student"}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-semibold text-gray-600">Course
            <select required value={form.course_id || ""} onChange={(e) => setForm({ ...form, course_id: e.target.value, course_class_id: "" })} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm">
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
        <p className="mt-1 text-xs text-gray-500">One click creates the family, phase 1 and phase 2 from the details already saved on this course student. Choose the school class.</p>
        <select required value={promote.school_class_id} onChange={(e) => setPromote({ ...promote, school_class_id: e.target.value })} className="mt-3 w-full rounded-lg border px-2 py-1.5 text-sm">
          <option value="">School class</option>
          {schoolClasses.map((item) => <option key={item.id} value={item.id}>{item.class_name || item.name} {item.section || ""}</option>)}
        </select>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => setPromote(null)} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
          <button className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white">Create school enrollment</button>
        </div>
      </form>
    </div>}
  </div>;
}
