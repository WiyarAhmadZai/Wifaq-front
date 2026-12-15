import { useState, useEffect, useCallback } from "react";
import CrudPage from "../../components/CrudPage";
import TransferStepsModal, { TRANSFER_STEPS } from "./TransferStepsModal";
import StudentEditModal from "./StudentEditModal";
import StudentIdCard from "./StudentIdCard";
import BulkCardsButton from "./BulkCardsButton";
import FamilyContactButton from "./FamilyContactButton";
import Swal from "sweetalert2";
import { FiEdit2, FiCreditCard, FiTrendingUp } from "react-icons/fi";
import PromoteStudentModal from "./PromoteStudentModal";
import { generateUniformInvoice } from "../../api/financial";
import { get, peekCache } from "../../api/axios";
import { listCourses, getCourse, enrollSchoolStudent } from "../../api/courses";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../admin/context/AuthContext";

import { fmtDate } from "../../utils/formErrors";
import StudentAvatar from "../../components/students/StudentAvatar";

function CourseEnrollModal({ student, onClose }) {
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const [discount, setDiscount] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { listCourses().then((r) => setCourses(r.data?.data || [])); }, []);
  useEffect(() => {
    if (!courseId) return;
    getCourse(courseId).then((r) => setClasses(r.data?.data?.classes || []));
  }, [courseId]);
  async function save(event) {
    event.preventDefault();
    setError("");
    try {
      const percent = discount === "" ? 0 : Number(discount);
      if (percent !== 0 && (!Number.isFinite(percent) || percent < 1 || percent > 100)) {
        setError("A discount must be from 1 to 100. Decimals are allowed.");
        return;
      }
      await enrollSchoolStudent({ course_id: courseId, course_class_id: classId, student_id: student.id, discount_percent: percent });
      onClose();
    } catch (e) {
      setError(e.response?.data?.message || "Could not enroll this student.");
    }
  }
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
    <form onClick={(e) => e.stopPropagation()} onSubmit={save} className="w-full max-w-md rounded-xl bg-white p-4">
      <h3 className="font-bold text-gray-800">Enroll {student.first_name} in a course</h3>
      <p className="mt-1 text-xs text-gray-500">The school record stays as it is. This only adds the student to the course.</p>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      <select required value={courseId} onChange={(e) => { setCourseId(e.target.value); setClassId(""); }} className="mt-3 w-full rounded-lg border px-2 py-1.5 text-sm">
        <option value="">Course</option>
        {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
      </select>
      <select required value={classId} onChange={(e) => setClassId(e.target.value)} className="mt-2 w-full rounded-lg border px-2 py-1.5 text-sm">
        <option value="">Class</option>
        {classes.map((item) => <option key={item.id} value={item.id}>{item.name}{item.fee_amount != null ? ` — ${Number(item.fee_amount).toLocaleString()} AFN` : ""}</option>)}
      </select>
      <label className="mt-2 block text-xs font-semibold text-gray-600">Discount %
        <input type="number" min="1" max="100" step="0.01" placeholder="No discount" value={discount} onChange={(e) => setDiscount(e.target.value)} className="mt-1 w-full rounded-lg border px-2 py-1.5 text-sm" />
      </label>
      {classId && <p className="mt-2 text-xs text-teal-800">Amount due: {(() => {
        const selected = classes.find((item) => String(item.id) === String(classId));
        const list = Number(selected?.fee_amount || 0);
        const percent = discount === "" ? 0 : Number(discount);
        const due = Number.isFinite(percent) ? Math.round(list * (1 - percent / 100) * 100) / 100 : list;
        return due.toLocaleString();
      })()} AFN. This is a course fee, separate from the school fee.</p>}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg border px-3 py-1.5 text-xs">Cancel</button>
        <button className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">Enroll</button>
      </div>
    </form>
  </div>;
}

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];
const STUDENT_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "graduated", label: "Graduated" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "transferred", label: "Transferred" },
];

const statusBadge = (val) => {
  const map = {
    active: "bg-emerald-100 text-emerald-700",
    graduated: "bg-blue-100 text-blue-700",
    withdrawn: "bg-gray-100 text-gray-500",
    transferred: "bg-amber-100 text-amber-700",
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${map[val] || "bg-gray-100 text-gray-700"}`}>
      {val?.replace(/_/g, " ")}
    </span>
  );
};

const TRANSFER_STEP_SHORT = {
  transfer_agreement: "Agreement done",
  transfer_first_parcha: "First Parcha done",
  transfer_sawabiq: "Records done",
  transfer_assurance_request: "Assurance done",
  transfer_itminaniya: "Itminaniya done",
};

const lastCompletedTransferLabel = (item) => {
  let label = null;
  for (const step of TRANSFER_STEPS) {
    if (item[step.key]) label = TRANSFER_STEP_SHORT[step.key];
    else break;
  }
  return label;
};

// Either module unlocks this roster: its own `enrolled-students.*` grant, or
// the wider `students.*` one held by the registration manager.
const PERMISSION_BASES = ["enrolled-students", "students"];

const PHASE_2_PARAMS = { registration_status: "phase_2" };

const FILTER_OPTIONS_URL = "/student-management/students/filter-options";

const hasLocalScript = (value) => /[\u0600-\u06FF]/.test(String(value || ""));

/** Grades are stored in English. A class whose own name was typed in Pashto
 *  or Dari still shows as that English grade plus its section. */
const classLabel = (cls) => {
  if (!cls) return "—";
  const stored = String(cls.class_name || "").trim();
  const grade = String(cls.grade?.name || cls.grade_name || "").trim();
  const section = String(cls.section || "").trim();
  if (stored && !hasLocalScript(stored)) return stored;
  if (grade && !hasLocalScript(grade)) {
    return section && !hasLocalScript(section) ? `${grade} - ${section}` : grade;
  }
  return stored || grade || "—";
};

/** Rows → [{ value, label }], tolerating both bare arrays and { data: [...] }. */
const toOptions = (rows, label) => {
  const list = Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : [];
  return list
    .map((row) => ({ value: row.id, label: label(row) || `#${row.id}` }))
    .filter((o) => o.value != null);
};

export default function EnrolledStudents() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  // The edit modal saves through the shared student/family write endpoints.
  // Those resolve to `students` / `parents` on the backend, which now accepts
  // `enrolled-students.*` as an alias for them (PathPermissionMiddleware::
  // PREFIX_ALIAS_BASES) — so either module unlocks the button, and both are
  // actually enforced by the API.
  const canWith = (action) =>
    PERMISSION_BASES.some((base) => hasPermission(`${base}.${action}`) || hasPermission(`${base}.manage`));
  const canUpdate = canWith("update");
  // Per-action-button permissions. Each roster button carries its own grant so
  // a section owner can be given, say, the ID card without also handing over
  // transfers or family contact. The shared `students.*` register still unlocks
  // the same buttons (canWith checks both bases), and the backend enforces each
  // one through PathPermissionMiddleware::PERMISSION_OVERRIDES.
  const canIdCard = canWith("id-card");
  const canBulkCards = canWith("bulk-cards");
  const canTransfer = canWith("transfer");
  const canContact = canWith("contact");
  // The uniform invoice posts to the finance module (fee-invoices), which is a
  // separate grant — showing the button without it just produced a 403 toast.
  const canInvoice = hasPermission("fee-invoices.create") || hasPermission("fee-invoices.manage");
  const canEnrollCourse = hasPermission("course-students.enroll") || hasPermission("course-students.manage");
  const [courseTarget, setCourseTarget] = useState(null);
  const [transferStudent, setTransferStudent] = useState(null);
  const [editStudent, setEditStudent] = useState(null);
  // Which student's ID card is open. The modal fetches, draws and prints it.
  const [cardStudentId, setCardStudentId] = useState(null);
  // Which student's promotion (move to a higher grade) dialog is open.
  const [promoteStudentId, setPromoteStudentId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // Stable identities: the edit modal keys its data load off these props, so a
  // fresh arrow on every render would restart the load mid-edit.
  const closeEditModal = useCallback(() => setEditStudent(null), []);
  const bumpRefreshKey = useCallback(() => setRefreshKey((k) => k + 1), []);
  const closeTransferModal = useCallback(() => setTransferStudent(null), []);
  const [grades, setGrades] = useState([]);
  const [classes, setClasses] = useState([]);
  const [terms, setTerms] = useState([]);
  // Filter dropdown sources. One call to the students module: /grades,
  // /class-management/classes and /academic-terms each require their own
  // module permission (registration-manager has no `classes.view`), so those
  // 403'd and left every dropdown showing nothing but "All".
  useEffect(() => {
    const applyOptions = (payload) => {
      if (!payload) return;
      setGrades(toOptions(payload.grades, (g) => g.name));
      setClasses(
        toOptions(payload.classes, classLabel),
      );
      setTerms(toOptions(payload.academic_terms, (t) => t.name));
    };

    applyOptions(peekCache(FILTER_OPTIONS_URL));
    get(FILTER_OPTIONS_URL)
      .then((r) => applyOptions(r.data))
      .catch((e) => console.error("Failed to load student filter options", e));
  }, []);
  const enrolledFilters = [
    { key: "grade_id", label: "Grade", options: grades, emptyLabel: "No grades found" },
    { key: "class_id", label: "Class", options: classes, emptyLabel: "No classes created yet" },
    { key: "academic_term_id", label: "Term", options: terms, emptyLabel: "No terms found" },
    { key: "gender", label: "Gender", options: GENDER_OPTIONS },
    { key: "status", label: "Status", options: STUDENT_STATUS_OPTIONS },
  ];

  const handleUniformInvoice = async (student) => {
    try {
      const r = await generateUniformInvoice(student.id);
      const inv = r.data?.data;
      Swal.fire("Success", r.data?.message || "Uniform invoice generated.", "success");
      if (inv?.id) {
        navigate(`/finance/fee-invoices/show/${inv.id}`);
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to generate uniform invoice", "error");
    }
  };

  /* The father's contact number, in the slot the transfer status used to hold.
   * `dir="ltr"` because a phone number is read left-to-right even when the row
   * around it is Dari or Pashto. `exportValue` because the on-screen cell is
   * a <span> — without the plain-text twin, Excel and Print would see an
   * empty column and drop it entirely. */
  const fatherPhoneColumn = {
    key: "father_phone",
    label: "Father Number",
    exportValue: (item) => item.family?.father_phone || "",
    render: (_, item) => (item.family?.father_phone
      ? <span dir="ltr" className="text-xs text-gray-700 whitespace-nowrap">{item.family.father_phone}</span>
      : <span className="text-xs text-gray-300">—</span>),
  };

  /* The transfer control, moved out of its own column and into the row's
   * actions. It is the only way to open the transfer steps on this screen, so
   * dropping the column without rehoming the button would have quietly removed
   * the ability to run a transfer. StudentEnrollments already keeps it here. */
  const transferAction = (item) => {
    if (!canTransfer) return null;
    if (item.enrollment_type !== "transfer") return null;
    const done = item.transfer_case_status === "completed";
    // The old column showed how far the transfer had got ("Records done").
    // An icon has no room for that, so it moves into the tooltip rather than
    // being dropped along with the column.
    const progress = done ? "completed" : (lastCompletedTransferLabel(item) || item.transfer_case_status || "pending");
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setTransferStudent(item); }}
        title={`Transfer: ${progress}`}
        className={`p-1.5 rounded-lg transition-colors ${done ? "text-emerald-600 hover:bg-emerald-50" : "text-amber-600 hover:bg-amber-50"}`}
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
        </svg>
      </button>
    );
  };

  return (
    <>
      <CrudPage
        permissionBase={PERMISSION_BASES}
        key={refreshKey}
        title="Enrolled Students — Officially Registered"
        apiEndpoint="/student-management/students/list"
        deleteEndpoint="/student-management/students/delete"
        baseParams={PHASE_2_PARAMS}
        filters={enrolledFilters}
        listColumns={[
          { key: "student_id", label: "Student ID" },
          {
            key: "full_name",
            label: "Name",
            // Plain text for Excel / Print — the on-screen cell is an
            // avatar beside the name, which an export cannot carry.
            exportValue: (item) => item.full_name || "",
            render: (_, item) => (
              <div className="flex items-center gap-2">
                <StudentAvatar student={item} size="sm" />
                <span className="text-sm font-medium text-gray-800">{item.first_name} {item.last_name}</span>
              </div>
            ),
          },
          // Third, right after the student's own name: the column always held
          // the father's name, but "Family" read as though it were a household
          // or a family record, so nobody could tell what the value was.
          { key: "family", label: "Father Name", exportValue: (item) => item.family?.father_name || "", render: (_, item) => item.family?.father_name || "—" },
          { key: "school_class", label: "Class", exportValue: (item) => classLabel(item.school_class), render: (_, item) => classLabel(item.school_class) },
          { key: "date_of_birth", label: "DOB", render: (v) => v ? fmtDate(v) : "—" },
          { key: "final_fee", label: "Monthly Fee", render: (v) => v ? `${Number(v).toLocaleString()} AFN` : "—" },
          {
            key: "uniform_invoice",
            label: "Uniform",
            // The on-screen cell is a button (or a dash); the export
            // carries whether a uniform is needed, nothing else.
            exportValue: (item) => (Boolean(item.need_uniform) && Number(item.uniform_price || 0) > 0 ? "Needed" : ""),
            render: (_, item) => {
              const ok = Boolean(item.need_uniform) && Number(item.uniform_price || 0) > 0;
              if (!ok) return <span className="text-xs text-gray-300">—</span>;
              if (!canInvoice) return <span className="text-xs text-gray-300">Needed</span>;
              return (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUniformInvoice(item);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg"
                >
                  Invoice
                </button>
              );
            },
          },
          { key: "phase_2_completed_at", label: "Enrolled At", render: (v) => v ? fmtDate(v) : "—" },
          { key: "status", label: "Status", render: statusBadge },
          fatherPhoneColumn,
        ]}
        extraHeaderButtons={canBulkCards ? <BulkCardsButton /> : null}
        showRoute="/student-management/students/show"
        searchable={true}
        searchFields={["first_name", "last_name", "student_id"]}
        rowActions={(item) => (
          <>
            {/* Contact the family — WhatsApp or Call */}
            {canContact && <FamilyContactButton family={item.family} />}
            {transferAction(item)}
            {/* Print the ID card — with the QR code that opens this student
                in WEN for whoever scans it, as far as their own account allows. */}
            {canIdCard && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setCardStudentId(item.id); }}
                title="Print ID card"
                className="p-1.5 text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
              >
                <FiCreditCard className="w-3.5 h-3.5" />
              </button>
            )}
            {/* Promote to a higher grade — already enrolled, no re-registration */}
            {canUpdate && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setPromoteStudentId(item.id); }}
                title="Promote to a higher class"
                className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
              >
                <FiTrendingUp className="w-3.5 h-3.5" />
              </button>
            )}
            {/* Edit EVERYTHING (phase 1 + phase 2 + family) in a modal */}
            {canEnrollCourse && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setCourseTarget(item); }}
                title="Enroll in a course"
                className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-lg transition-colors text-[10px] font-bold"
              >
                Course
              </button>
            )}
            {canUpdate && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setEditStudent(item); }}
                title="Edit all student data"
                className="p-1.5 text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
              >
                <FiEdit2 className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}
      />

      {transferStudent && (
        <TransferStepsModal
          student={transferStudent}
          onClose={closeTransferModal}
          onSaved={bumpRefreshKey}
          readOnly={!canUpdate}
        />
      )}

      {cardStudentId && (
        <StudentIdCard studentId={cardStudentId} onClose={() => setCardStudentId(null)} />
      )}

      {courseTarget && (
        <CourseEnrollModal student={courseTarget} onClose={() => setCourseTarget(null)} />
      )}

      {promoteStudentId && (
        <PromoteStudentModal
          studentId={promoteStudentId}
          onClose={() => setPromoteStudentId(null)}
          onSaved={bumpRefreshKey}
        />
      )}

      {editStudent && (
        <StudentEditModal
          studentId={editStudent.id}
          seed={editStudent}
          onClose={closeEditModal}
          onSaved={bumpRefreshKey}
        />
      )}
    </>
  );
}
