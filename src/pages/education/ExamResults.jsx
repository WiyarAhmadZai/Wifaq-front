import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FiDownload, FiPrinter } from "react-icons/fi";
import {
  examResultFormData,
  examResultSheet,
  saveExamResults,
  saveExamResultSettings,
  downloadAllClassReports,
  examReportCards,
  downloadExamReportPdf,
  saveReportSubjectOrder,
} from "../../api/gradebook";
import { useAuth } from "../../admin/context/AuthContext";
import { Page, Header, Card, TableCard, thCls, tdCls, Btn, Banner, Loading, LoadingRow } from "./gradebookUi";
import { useI18n } from "../../i18n/I18nContext";

const EXAMS = {
  chaharnima: { label: "Chaharnima Marks", max: 40 },
  salana: { label: "Salana Marks", max: 60 },
};

const COMPONENT_FIELDS = [
  { key: "homework", field: "homework_score", label: "Homework" },
  { key: "performance", field: "performance_score", label: "Performance" },
  { key: "paper", field: "paper_score", label: "Paper" },
];
const RESULT_NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const formatResultNumber = (value) => RESULT_NUMBER.format(Number(value) || 0);

function classGroupKey(schoolClass) {
  return `${schoolClass.grade_id || ""}:${schoolClass.class_name}`;
}

function ClassAndSection({ classes, classId, onChange, allowAll = false }) {
  const groups = useMemo(() => {
    const map = new Map();
    classes.forEach((schoolClass) => {
      const key = classGroupKey(schoolClass);
      if (!map.has(key)) map.set(key, { key, name: schoolClass.grade?.name ? `${schoolClass.grade.name} · ${schoolClass.class_name}` : schoolClass.class_name });
    });
    return [...map.values()];
  }, [classes]);
  const allSelected = classId === "all";
  const selected = classes.find((schoolClass) => String(schoolClass.id) === String(classId));
  const groupKey = selected ? classGroupKey(selected) : "";
  const groupClasses = classes.filter((schoolClass) => classGroupKey(schoolClass) === groupKey);

  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <label className="text-xs font-semibold text-gray-600">Class
        <select value={allSelected ? "all" : groupKey} onChange={(event) => {
          const nextKey = event.target.value;
          if (nextKey === "all") {
            onChange("all");
            return;
          }
          const firstSection = classes.find((schoolClass) => classGroupKey(schoolClass) === nextKey);
          onChange(firstSection ? String(firstSection.id) : "");
        }} className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
          <option value="">Select class</option>
          {allowAll && <option value="all">All classes</option>}
          {groups.map((group) => <option key={group.key} value={group.key}>{group.name}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold text-gray-600">Section
        <select value={allSelected ? "" : (classId || "")} disabled={allSelected} onChange={(event) => onChange(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm disabled:bg-gray-50">
          <option value="">{allSelected ? "All sections" : "Select section"}</option>
          {!allSelected && groupClasses.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.section || schoolClass.class_name}</option>)}
        </select>
      </label>
    </div>
  );
}

function termSelect(terms, value, onChange) {
  return (
    <label className="text-xs font-semibold text-gray-600">Academic year
      <select value={value || ""} onChange={(event) => onChange(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
        <option value="">Select academic year</option>
        {terms.map((term) => <option key={term.id} value={term.id}>{term.name}{term.is_current ? " · Current" : ""}</option>)}
      </select>
    </label>
  );
}

export default function SubjectMarksPage({ examType = "chaharnima" }) {
  const { hasPermission, isSuperAdmin } = useAuth();
  const { t } = useI18n();
  const exam = EXAMS[examType] || EXAMS.chaharnima;
  const [meta, setMeta] = useState(null);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [termId, setTermId] = useState("");
  const [rows, setRows] = useState([]);
  // A list of {exam_type, component_key, max_marks}; it was seeded as {} and
  // `components.find` crashed the page before (or without) the setup loading.
  const [components, setComponents] = useState([]);
  const [passingMark, setPassingMark] = useState(40);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    examResultFormData().then((response) => {
      const data = response.data || {};
      setMeta(data);
      setComponents(Array.isArray(data.components) ? data.components : []);
      setPassingMark(data.passing_mark ?? 40);
      const firstClass = data.classes?.[0];
      if (firstClass) setClassId(String(firstClass.id));
      const currentTerm = data.terms?.find((term) => term.is_current) || data.terms?.[0];
      if (currentTerm) setTermId(String(currentTerm.id));
    }).catch((requestError) => setError(requestError.response?.data?.message || "Could not load exam setup."))
      .finally(() => setLoading(false));
  }, []);

  const pairs = (meta?.pairs || []).filter((pair) => String(pair.school_class_id) === String(classId));
  const currentComponents = COMPONENT_FIELDS.map((field) => ({
    ...field,
    config: components.find((item) => item.exam_type === examType && item.component_key === field.key),
  }));
  const componentTotal = Math.round(currentComponents.reduce((total, field) => total + Number(field.config?.max_marks || 0), 0) * 100) / 100;

  function handleClassChange(nextClassId) {
    const nextPair = (meta?.pairs || []).find((pair) => String(pair.school_class_id) === String(nextClassId));
    setClassId(String(nextClassId));
    setSubjectId(nextPair ? String(nextPair.subject_id) : "");
  }

  useEffect(() => {
    if (pairs.length && !pairs.some((pair) => String(pair.subject_id) === String(subjectId))) setSubjectId(String(pairs[0].subject_id));
    if (!pairs.length) setSubjectId("");
  }, [classId, meta]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!classId || !subjectId || !termId) {
      setRows([]);
      setBusy(false);
      return undefined;
    }
    let active = true;
    setBusy(true);
    setError("");
    examResultSheet({ class_id: classId, subject_id: subjectId, academic_term_id: termId, exam_type: examType })
      .then((response) => {
        if (active) setRows((response.data?.data || []).map((row) => ({ ...row })));
      })
      .catch((requestError) => {
        if (!active) return;
        setRows([]);
        setError(requestError.response?.data?.message || "Could not load marks.");
      }).finally(() => {
        if (active) setBusy(false);
      });

    return () => {
      active = false;
    };
  }, [classId, subjectId, termId, examType]);

  function updateScore(studentId, field, value) {
    setRows((currentRows) => currentRows.map((row) => row.student_id === studentId ? { ...row, [field]: value } : row));
  }

  function focusNext(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const inputs = [...document.querySelectorAll("[data-mark-entry] input")];
    const index = inputs.indexOf(event.currentTarget);
    inputs[index + 1]?.focus();
  }

  async function saveMarks() {
    setError("");
    setFeedback("");
    if (componentTotal !== exam.max) {
      setError(t("{} component maximums must add up to {}.", t(exam.label), exam.max));
      return;
    }
    for (const row of rows) {
      for (const field of currentComponents) {
        const value = row[field.field];
        const maximum = Number(field.config?.max_marks || 0);
        if (value !== null && value !== "" && value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > maximum)) {
          setError(t("{}: {} must be between 0 and {}.", row.name, t(field.label), maximum));
          return;
        }
      }
    }
    setBusy(true);
    try {
      const response = await saveExamResults({
        class_id: Number(classId),
        subject_id: Number(subjectId),
        academic_term_id: Number(termId),
        exam_type: examType,
        rows: rows.map((row) => ({
          student_id: row.student_id,
          homework_score: row.homework_score === "" ? null : row.homework_score,
          performance_score: row.performance_score === "" ? null : row.performance_score,
          paper_score: row.paper_score === "" ? null : row.paper_score,
        })),
      });
      setFeedback(t(response.data?.message || "Marks saved."));
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || "Marks could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  function updateComponent(componentKey, value) {
    setComponents((current) => current.map((item) => item.exam_type === examType && item.component_key === componentKey
      ? { ...item, max_marks: value }
      : item));
  }

  async function saveSettings() {
    const allComponents = {};
    for (const type of Object.keys(EXAMS)) {
      allComponents[type] = Object.fromEntries(COMPONENT_FIELDS.map((field) => {
        const setting = components.find((item) => item.exam_type === type && item.component_key === field.key);
        return [field.key, Number(setting?.max_marks || 0)];
      }));
      const total = Math.round(Object.values(allComponents[type]).reduce((sum, value) => sum + value, 0) * 100) / 100;
      if (total !== EXAMS[type].max) {
        setError(t("{} components must add up to {}.", t(EXAMS[type].label), EXAMS[type].max));
        return;
      }
    }
    setError("");
    try {
      await saveExamResultSettings({ passing_mark: Number(passingMark), components: allComponents });
      setFeedback(t("Exam settings saved."));
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || "Settings could not be saved."));
    }
  }

  if (loading) return <Loading />;
  const selectedPair = pairs.find((pair) => String(pair.subject_id) === String(subjectId));
  const canSave = hasPermission(`${examType}-marks.create`) || hasPermission(`${examType}-marks.update`) || hasPermission("subject-marks.manage") || isSuperAdmin;
  const canConfigure = meta?.can_configure && hasPermission("subject-marks.manage");

  return (
    <Page>
      <Header
        title={t(exam.label)}
        subtitle={t("{} marks per subject · Homework, class performance, paper", exam.max)}
      />
      {error && <Banner kind="error" onClose={() => setError("")}>{error}</Banner>}
      {feedback && <Banner onClose={() => setFeedback("")}>{feedback}</Banner>}
      <Card className="mb-4 space-y-4">
        <ClassAndSection classes={meta?.classes || []} classId={classId} onChange={handleClassChange} />
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-gray-600">Subject
            <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
              <option value="">Select subject</option>
              {pairs.map((pair) => <option key={pair.subject_id} value={pair.subject_id}>{pair.subject_name}</option>)}
            </select>
          </label>
          {termSelect(meta?.terms || [], termId, setTermId)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
          <span>{selectedPair?.class_name}{selectedPair?.section ? ` · ${selectedPair.section}` : ""}{selectedPair?.subject_name ? ` · ${selectedPair.subject_name}` : ""}</span>
          <span>{t("Components total:")} <strong className={componentTotal === exam.max ? "text-emerald-700" : "text-red-700"}>{componentTotal} / {exam.max}</strong></span>
        </div>
      </Card>

      {canConfigure && <Card className="mb-4">
        <button type="button" onClick={() => setSettingsOpen((open) => !open)} className="flex w-full items-center justify-between text-left text-sm font-bold text-gray-800">
          {t("Mark settings")} <span aria-hidden>{settingsOpen ? "−" : "+"}</span>
        </button>
        {settingsOpen && <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {currentComponents.map((field) => <label key={field.key} className="text-xs font-semibold text-gray-600">{t("{} maximum", t(field.label))}
              <input type="number" min="0" max={exam.max} step="0.5" value={field.config?.max_marks ?? ""} onChange={(event) => updateComponent(field.key, event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
            </label>)}
            <label className="text-xs font-semibold text-gray-600">{t("Passing percentage")}
              <input type="number" min="0" max="100" step="0.5" value={passingMark} onChange={(event) => setPassingMark(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
            </label>
          </div>
          <p className="text-xs text-gray-500">{t("Chaharnima must total 40 and Salana must total 60. Current {} total: {}.", t(exam.label), componentTotal)}</p>
          <Btn onClick={saveSettings}>{t("Save settings")}</Btn>
        </div>}
      </Card>}

      {busy && <LoadingRow />}
      {!busy && rows.length > 0 && <>
        <TableCard>
          <thead><tr>
            <th className={thCls}>Student</th>
            <th className={`${thCls} text-right`}>{t("{} /{}", t("Homework"), currentComponents[0]?.config?.max_marks ?? "")}</th>
            <th className={`${thCls} text-right`}>{t("{} /{}", t("Performance"), currentComponents[1]?.config?.max_marks ?? "")}</th>
            <th className={`${thCls} text-right`}>{t("{} /{}", t("Paper"), currentComponents[2]?.config?.max_marks ?? "")}</th>
            <th className={`${thCls} text-right`}>{t("{} /{}", t("Total"), exam.max)}</th>
          </tr></thead>
          <tbody data-mark-entry>
            {rows.map((row) => {
              const total = COMPONENT_FIELDS.reduce((sum, field) => sum + (Number(row[field.field]) || 0), 0);
              return <tr key={row.student_id} className="hover:bg-gray-50">
                <td className={tdCls}><span className="font-semibold text-gray-800">{row.name}</span>{row.father_name && <span className="ml-2 text-xs text-gray-500">· {row.father_name}</span>}<span className="block text-[11px] text-gray-400">{row.admission_no || ""}</span></td>
                {currentComponents.map((field) => <td key={field.key} className={`${tdCls} text-right`}>
                  <input data-mark-entry type="number" inputMode="decimal" min="0" max={field.config?.max_marks} step="0.5" value={row[field.field] ?? ""} onChange={(event) => updateScore(row.student_id, field.field, event.target.value)} onKeyDown={focusNext} className="w-24 rounded-md border border-gray-200 px-2 py-1.5 text-right text-sm tabular-nums" aria-label={t("{} marks for {}", t(field.label), row.name)} />
                </td>)}
                <td className={`${tdCls} text-right font-bold tabular-nums`}>{total.toFixed(2)}</td>
              </tr>;
            })}
          </tbody>
        </TableCard>
        <div className="sticky bottom-3 mt-4 flex justify-end"><Btn onClick={saveMarks} disabled={!canSave || busy || componentTotal !== exam.max} size="lg">{t("Save class marks")}</Btn></div>
      </>}
      {!busy && rows.length === 0 && <Card><p className="py-8 text-center text-sm text-gray-500">{t("Choose a class, section, subject, and academic year to enter marks.")}</p></Card>}
    </Page>
  );
}

// ── Report documents ────────────────────────────────────────────────────
// Three printable documents share one data set. Each mirrors the backend PDF
// view of the same name (resources/views/reports/*) so Print and Download
// produce the same page.
const DOCUMENTS = [
  { key: "result-sheet", label: "Result sheet", orientation: "portrait" },
  { key: "certificate", label: "Certificate", orientation: "landscape" },
  { key: "shahadatnama", label: "Shahadatnama", orientation: "portrait" },
];
const num = (value) => (value === null || value === undefined ? "—" : formatResultNumber(Math.round(Number(value) * 10) / 10));
const columnSum = (rows, key) => {
  const values = rows.map((row) => row[key]).filter((value) => value !== null && value !== undefined && value !== "");
  return values.length ? values.reduce((total, value) => total + Number(value), 0) : null;
};
const passLabel = (passed) => (passed === null ? "ناتکمیل" : passed ? "کامیاب" : "ناکام");
function DocName({ children }) {
  return children;
}

function arcPath(cx, cy, r, from, to) {
  const end = Math.min(to, from + 359.99);
  const point = (angle) => [cx + r * Math.sin((angle * Math.PI) / 180), cy - r * Math.cos((angle * Math.PI) / 180)];
  const [x1, y1] = point(from);
  const [x2, y2] = point(end);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${end - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

function Ring({ value, color }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0));
  return <svg viewBox="0 0 80 80" className="rs-ring" aria-hidden>
    <circle cx="40" cy="40" r="31" fill="none" stroke="#e7e1d2" strokeWidth="9" />
    {percent > 0 && <path d={arcPath(40, 40, 31, 0, percent * 3.6)} fill="none" stroke={color} strokeWidth="9" />}
    <text x="40" y="46" fontSize="17" fontWeight="700" textAnchor="middle" fill="#0b3d3a">{formatResultNumber(Math.round(percent))}%</text>
  </svg>;
}

function StarGlyph({ filled }) {
  return <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden>
    <polygon points="8,1.2 10.1,5.8 15.2,6.2 11.3,9.5 12.5,14.4 8,11.8 3.5,14.4 4.7,9.5 0.8,6.2 5.9,5.8" fill={filled ? "#d4a62d" : "#e2dccb"} />
  </svg>;
}
function Stars({ score, positive, count }) {
  const filled = score === null || score === undefined ? 0 : Math.max(0, Math.min(5, Math.round(Number(score) / 2)));
  return <span className="rs-stars" dir="ltr" aria-label={`${filled}/5`}>
    {[0, 1, 2, 3, 4].map((index) => <StarGlyph key={index} filled={index < filled} />)}
    {positive !== null && positive !== undefined && <small className="rs-pos">{formatResultNumber(positive)}%</small>}
    {count > 0 && <small className="rs-pos">{formatResultNumber(count)}</small>}
  </span>;
}

const LEVEL_TONE = { "عالی": "lvl-4", "خیلی خوب": "lvl-3", "خوب": "lvl-2", "فعال": "lvl-1" };

/* One A4 page: who, the marks, attendance, the four dimensions, school
 * activities (levels worked out from the records), honours (attendance and
 * discipline against the class), and the three comments. */
function ResultSheetDoc({ student, report, activeClass, examType }) {
  const isSalana = examType === "salana";
  const subjects = student.subjects;
  const components = Object.fromEntries((report.components || []).map((item) => [item.component_key, Number(item.max_marks)]));
  const subjectMax = subjects[0]?.max_score ?? 0;
  const attendance = student.attendance;
  const honours = student.honours || {};
  const percent = (value) => (value === null || value === undefined ? "—" : `${num(value)}%`);

  const fewSubjects = subjects.length > 0 && subjects.length <= 11;
  const markClass = subjects.length > 11 ? "rs-marks rs-fit" : fewSubjects ? "rs-marks rs-roomy" : "rs-marks";
  return <div className="rs-page">
    <header className="rs-band">
      <img className="rs-logo rs-logo-moe" src="/moe-logo.png" alt="" />
      <div className="rs-title">
        <b>شبکه تعلیمی و علمی وفاق</b>
        <h1>اطلاعنامه پیشرفت تعلیمی</h1>
        <small>سال تعلیمی <bdi dir="ltr" className="rs-ltr">{toEnglishDigits(report.academic_term?.name)}</bdi> · {isSalana ? "سالانه" : "نیمسال اول"}</small>
      </div>
      <img className="rs-logo" src="/wifaq-logo-clear.png" alt="" />
    </header>
    <div className="rs-main">

    <section className="rs-kpis">
      <div className="rs-card rs-student">
        {student.photo_url ? <img src={student.photo_url} alt="" /> : <span className="rs-photo">عکس<br />متعلم</span>}
        <div><b>{student.name}</b>{student.father_name && <span>فرزند {student.father_name}</span>}<span>صنف: <bdi dir="ltr" className="rs-ltr">{activeClass?.class_name} {activeClass?.section || ""}</bdi></span><small dir="ltr" className="rs-ltr">{student.admission_no || "—"}</small></div>
      </div>
      <div className="rs-card rs-kpi"><small>درجه</small><b>{student.grade || "—"}</b></div>
      <div className="rs-card rs-kpi"><small>فیصدی کل</small><Ring value={student.percentage} color="#3aa59a" /></div>
      <div className="rs-card rs-kpi"><small>حاضری</small>{attendance.rate === null ? <><b>—</b><span>حاضری ثبت نشده</span></> : <Ring value={attendance.rate} color="#2e8b57" />}</div>
    </section>

    <section className={`rs-row rs-marks-row${fewSubjects ? " rs-roomy" : ""}`}>
      <div className="rs-card"><h2 className="dark rs-center">نمرات مضامین</h2>
        <table className={markClass}>
          {isSalana ? <>
            <thead>
              <tr>
                <th rowSpan={2} style={{ textAlign: "center", verticalAlign: "middle" }}>مضامین</th>
                <th colSpan={2}>چهار و نیم‌ماهه</th>
                <th colSpan={2}>سالانه</th>
                <th rowSpan={2}>مجموعه</th>
              </tr>
              <tr>
                <th>نمره پوره</th><th>نمره اخذ شده</th>
                <th>نمره پوره</th><th>نمره اخذ شده</th>
              </tr>
            </thead>
            <tbody>{subjects.map((subject) => {
              const failed = subject.total_score !== null && subject.total_score !== undefined && subject.total_score !== "" && Number(subject.total_score) < 40;
              return <tr key={subject.subject_id}>
                <td><DocName>{subject.subject_name}</DocName></td>
                <td className="full"><bdi dir="ltr" className="rs-ltr">40</bdi></td>
                <td>{num(subject.chaharnima_score)}</td>
                <td className="full"><bdi dir="ltr" className="rs-ltr">60</bdi></td>
                <td>{num(subject.salana_score)}</td>
                <td className={failed ? "sum fail" : "sum"}><b>{num(subject.total_score)}</b></td>
              </tr>;
            })}</tbody>
            <tfoot><tr>
              <td>مجموعه</td>
              <td className="full"><bdi dir="ltr" className="rs-ltr">{formatResultNumber(subjects.length * 40)}</bdi></td>
              <td>{num(columnSum(subjects, "chaharnima_score"))}</td>
              <td className="full"><bdi dir="ltr" className="rs-ltr">{formatResultNumber(subjects.length * 60)}</bdi></td>
              <td>{num(columnSum(subjects, "salana_score"))}</td>
              <td className="sum"><b>{num(columnSum(subjects, "total_score"))}</b></td>
            </tr></tfoot>
          </> : <>
            <thead><tr><th style={{ textAlign: "center" }}>مضامین</th><th>کار خانگی <bdi dir="ltr" className="rs-ltr">({formatResultNumber(components.homework || 0)})</bdi></th><th>فعالیت صنفی <bdi dir="ltr" className="rs-ltr">({formatResultNumber(components.performance || 0)})</bdi></th><th>تحریری <bdi dir="ltr" className="rs-ltr">({formatResultNumber(components.paper || 0)})</bdi></th><th>مجموع <bdi dir="ltr" className="rs-ltr">({formatResultNumber(subjectMax)})</bdi></th></tr></thead>
            <tbody>{subjects.map((subject) => <tr key={subject.subject_id}><td><DocName>{subject.subject_name}</DocName></td><td>{num(subject.homework_score)}</td><td>{num(subject.performance_score)}</td><td>{num(subject.paper_score)}</td><td><b>{num(subject.total_score)}</b></td></tr>)}</tbody>
            <tfoot><tr>
              <td>مجموعه</td>
              <td>{num(columnSum(subjects, "homework_score"))}</td>
              <td>{num(columnSum(subjects, "performance_score"))}</td>
              <td>{num(columnSum(subjects, "paper_score"))}</td>
              <td><b>{num(columnSum(subjects, "total_score"))}</b></td>
            </tr></tfoot>
          </>}
        </table>
      </div>
      <div className="rs-card"><h2 className="dark">حاضری</h2>
        <table className="rs-attend">
          <tbody>
            <tr><th>روزهای درسی</th><td><bdi dir="ltr" className="rs-ltr">{formatResultNumber(attendance.recorded_days)}</bdi></td></tr>
            <tr><th>حاضر</th><td className="ok"><bdi dir="ltr" className="rs-ltr">{formatResultNumber(attendance.present_days)}</bdi></td></tr>
            <tr><th>غیرحاضر</th><td className="bad"><bdi dir="ltr" className="rs-ltr">{formatResultNumber(attendance.absent_days)}</bdi></td></tr>
            <tr><th>نیم‌روز</th><td><bdi dir="ltr" className="rs-ltr">{formatResultNumber(attendance.half_days)}</bdi></td></tr>
            <tr><th>فیصدی حاضری</th><td className="ok"><bdi dir="ltr" className="rs-ltr">{attendance.rate === null ? "—" : `${num(attendance.rate)}%`}</bdi></td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section className="rs-row rs-thirds">
      <div className="rs-card"><h2 className="green">ارزیابی چهاربعدی</h2><dl className="rs-list">
        {[["intellectual", "آموزشی"], ["character", "اخلاقی"], ["social", "اجتماعی"], ["practical", "عملی"]].map(([key, label]) => <div key={key}><dt className="green-text">{label}</dt><dd><Stars score={student.four_d?.[key]} positive={student.four_d_positive?.[key]} count={student.four_d_count?.[key]} /></dd></div>)}
      </dl></div>
      <div className="rs-card"><h2 className="gold">فعالیت‌های ویژه مکتب</h2><dl className="rs-list">
        {(student.activities || []).map((a) => <div key={a.key}>
          <dt>{a.label}</dt>
          <dd>
            {a.key === "memorization"
              ? (a.score === null || a.score === undefined ? "—" : <bdi dir="ltr" className="rs-ltr">{num(a.score)}/{formatResultNumber(a.max_score)} · {num(a.percentage)}%</bdi>)
              : a.key === "weekly"
                ? (a.won || a.count > 0
                  ? <><span className="rs-level lvl-3">برتر</span> <bdi dir="ltr" className="rs-ltr">{formatResultNumber(a.count)}</bdi></>
                  : <span className={a.level ? `rs-level ${LEVEL_TONE[a.level]}` : "muted"}>{a.level || "—"}</span>)
                : <span className={a.level ? `rs-level ${LEVEL_TONE[a.level]}` : "muted"}>{a.level || "—"}</span>}
            {a.key === "weekly" && a.winner_percentage !== null && a.winner_percentage !== undefined && (
              <bdi dir="ltr" className="rs-ltr">{num(a.winner_percentage)}%</bdi>
            )}
          </dd>
        </div>)}
      </dl></div>
      <div className="rs-card"><h2 className="green">افتخارات</h2><dl className="rs-list">
        <div><dt>حاضری</dt><dd><bdi dir="ltr" className="rs-ltr">{percent(honours.attendance_rate)}</bdi></dd></div>
        <div><dt>بالاتر از همصنفان</dt><dd><bdi dir="ltr" className="rs-ltr">{percent(honours.attendance_ahead_of)}</bdi></dd></div>
        <div><dt>نظم و انضباط</dt><dd><bdi dir="ltr" className="rs-ltr">{percent(honours.discipline_rate)}</bdi></dd></div>
        <div><dt>موضوع هفته</dt><dd><bdi dir="ltr" className="rs-ltr">{formatResultNumber(honours.weekly_wins || 0)}</bdi> بار</dd></div>
      </dl></div>
    </section>
    </div>

    <div className="rs-bottom">
    <section className="rs-row rs-signs">
      <div className="rs-card rs-comment"><b>نظر و امضای استاد رهنما</b><span className="rs-signline">امضا</span></div>
      <div className="rs-card rs-comment"><b>امضای سرمعلم</b><span className="rs-signline">امضا</span></div>
      <div className="rs-card rs-comment"><b>امضای مدیر مکتب</b><span className="rs-signline">امضا</span></div>
      <div className="rs-card rs-comment rs-stamp"><b>تاپه</b><span className="rs-seal">محل مهر</span></div>
    </section>
    <footer className="rs-foot"><span>اطلاعنامه پیشرفت تعلیمی · <bdi dir="ltr" className="rs-ltr">{toEnglishDigits(report.academic_term?.name)}</bdi></span><span dir="ltr">Wifaq Educational and Academic Network</span></footer>
    </div>
  </div>;
}

function CertificateDoc({ student, report, activeClass, examType }) {
  const isSalana = examType === "salana";
  const period = isSalana ? "سال تعلیمی" : "نیمسال اول";
  const className = `${activeClass?.class_name || ""} ${activeClass?.section || ""}`.trim();
  return <div className="cert-page">
    <img className="cert-bg" src="/certificate-bg.jpg" alt="" />
    <div className="cert-medal">{isSalana ? "پایان" : "نیمه اول"}<br />سال تعلیمی</div>
    <div className="cert-text">
      <b>{student.name}</b> فرزند <b>{student.father_name || "...................."}</b>، متعلم صنف <b dir="ltr" className="rs-ltr">{className}</b><br />
      با کمال مسرت و افتخار، این تقدیرنامه را به مناسبت رشد و پیشرفت چشمگیر شما در ابعاد چهارگانه آموزشی، اخلاقی، اجتماعی و عملی در {period} <bdi dir="ltr" className="rs-ltr">{toEnglishDigits(report.academic_term?.name)}</bdi> به شما تقدیم می‌نماییم. تلاش، پشتکار، مسؤولیت‌پذیری و عملکرد شایسته شما، مایه خرسندی خانواده و افتخار مکتب وفاق است. امیدواریم با حفظ این روحیه، همواره در مسیر دانش، اخلاق و خدمت به جامعه گام‌های استوار بردارید. از خداوند متعال برای شما سلامتی، توفیق، سربلندی و موفقیت‌های روزافزون را می‌خواهیم.
    </div>
  </div>;
}

const EN_NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const toEnglishDigits = (value) => String(value ?? "").replace(/[۰-۹]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit)).replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
const enNum = (value) => (value === null || value === undefined || value === "" ? "—" : EN_NUMBER.format(Number(value)));
const enInt = (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Number(value) || 0);

function ShahadatnamaDoc({ student, report, activeClass, examType }) {
  const isSalana = examType === "salana";
  const components = Object.fromEntries((report.components || []).map((item) => [item.component_key, Number(item.max_marks)]));
  const verdict = !student.complete ? "ناتکمیل" : student.passed ? (isSalana ? "کامیاب — ارتقا به صنف بالاتر" : "کامیاب") : "ناکام";
  return <div className="sh-page"><div className="sh-inner">
    <img className="sh-watermark" src="/wifaq-logo-clear.png" alt="" />
    <header className="sh-top">
      <img src="/wifaq-logo-clear.png" alt="Wifaq School" />
      <div><b>شبکه تعلیمی و اکادمیک وفاق · مکتب وفاق</b><small>پیوند · علم · روح · زندگی</small><h1>شهادتنامه</h1><p>نتایج امتحان {isSalana ? "سالانه" : "چهار و نیم‌ماهه"} · سال تعلیمی {toEnglishDigits(report.academic_term?.name)}</p></div>
      {student.photo_url ? <img className="sh-photo" src={student.photo_url} alt="" /> : <span className="sh-photo">عکس<br />متعلم</span>}
    </header>
    <table className="sh-identity"><tbody>
      <tr><th>نام:</th><td>{student.name}</td><th>نام پدر:</th><td>{student.father_name || "—"}</td></tr>
      <tr><th>صنف:</th><td><bdi dir="ltr" className="rs-ltr">{activeClass?.class_name} {activeClass?.section || ""}</bdi></td><th>شماره اساس:</th><td><bdi dir="ltr" className="rs-ltr">{student.admission_no || "—"}</bdi></td></tr>
    </tbody></table>
    <table className="sh-marks">
      <thead><tr><th style={{ width: "8%" }}>شماره</th><th style={{ width: "26%" }}>مضامین</th>
        {isSalana ? <><th>چهار و نیم‌ماهه <bdi dir="ltr" className="rs-ltr">(40)</bdi></th><th>سالانه <bdi dir="ltr" className="rs-ltr">(60)</bdi></th></> : <><th>کار خانگی <bdi dir="ltr" className="rs-ltr">({enInt(components.homework || 0)})</bdi></th><th>فعالیت صنفی <bdi dir="ltr" className="rs-ltr">({enInt(components.performance || 0)})</bdi></th><th>تحریری <bdi dir="ltr" className="rs-ltr">({enInt(components.paper || 0)})</bdi></th></>}
        <th>مجموع <bdi dir="ltr" className="rs-ltr">({enInt(student.subjects[0]?.max_score ?? 0)})</bdi></th><th>درجه</th><th>نتیجه</th></tr></thead>
      <tbody>{student.subjects.map((subject, index) => <tr key={subject.subject_id}><td>{enInt(index + 1)}</td><td><DocName>{subject.subject_name}</DocName></td>
        {isSalana ? <><td>{enNum(subject.chaharnima_score)}</td><td>{enNum(subject.salana_score)}</td></> : <><td>{enNum(subject.homework_score)}</td><td>{enNum(subject.performance_score)}</td><td>{enNum(subject.paper_score)}</td></>}
        <td><b>{enNum(subject.total_score)}</b></td><td>{subject.grade || "—"}</td><td>{passLabel(subject.passed)}</td></tr>)}
        <tr className="sh-total"><td /><td>مجموعه</td>
          {isSalana ? <><td>{enNum(columnSum(student.subjects, "chaharnima_score"))}</td><td>{enNum(columnSum(student.subjects, "salana_score"))}</td></> : <><td>{enNum(columnSum(student.subjects, "homework_score"))}</td><td>{enNum(columnSum(student.subjects, "performance_score"))}</td><td>{enNum(columnSum(student.subjects, "paper_score"))}</td></>}
          <td><b>{enNum(columnSum(student.subjects, "total_score"))}</b></td><td /><td />
        </tr></tbody>
    </table>
    <div className="sh-summary">
      <div><small>مجموع نمرات</small><b className="rs-ltr" dir="ltr">{enNum(student.total_score)} / {enInt(student.maximum_score)}</b></div>
      <div><small>فیصدی</small><b>{enNum(student.percentage)}%</b></div>
      <div><small>درجه</small><b>{student.grade || "—"}</b></div>
      <div><small>رتبه در صنف</small><b>{student.rank ? enInt(student.rank) : "—"}</b></div>
      <div><small>حاضر</small><b className="rs-ltr" dir="ltr">{enInt(student.attendance.present_days)}</b></div>
      <div><small>غیرحاضر</small><b className="rs-ltr" dir="ltr">{enInt(student.attendance.absent_days)}</b></div>
    </div>
    <div className="sh-verdict">نتیجه نهایی: {verdict}</div>
    <footer className="sh-signs"><span>امضای نگران صنف</span><span>امضای سرمعلم</span><span>امضای مدیر مکتب</span><span className="sh-seal">مهر مکتب</span></footer>
  </div></div>;
}

const DOCUMENT_VIEWS = { "result-sheet": ResultSheetDoc, certificate: CertificateDoc, shahadatnama: ShahadatnamaDoc };

export function ReportCardsPage({ examType = "chaharnima" }) {
  const exam = EXAMS[examType] || EXAMS.chaharnima;
  const [meta, setMeta] = useState(null);
  const [classId, setClassId] = useState("");
  const [termId, setTermId] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState("");
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [documentType, setDocumentType] = useState("result-sheet");
  const [printStudentId, setPrintStudentId] = useState(null);
  const [printingAll, setPrintingAll] = useState(false);
  const [viewStudentId, setViewStudentId] = useState(null);

  useEffect(() => {
    examResultFormData().then((response) => {
      const data = response.data || {};
      setMeta(data);
      if (data.classes?.[0]) setClassId(String(data.classes[0].id));
      const currentTerm = data.terms?.find((term) => term.is_current) || data.terms?.[0];
      if (currentTerm) setTermId(String(currentTerm.id));
    }).catch((requestError) => setError(requestError.response?.data?.message || "Could not load report-card setup."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!classId || !termId) return undefined;
    const controller = new AbortController();
    let active = true;
    const requestKey = `${classId}:${termId}:${examType}`;
    setLoading(true);
    setError("");
    setViewStudentId(null);
    setPrintStudentId(null);
    setPrintingAll(false);
    examReportCards(
      classId === "all"
        ? { all_classes: 1, academic_term_id: termId, exam_type: examType }
        : { class_id: classId, academic_term_id: termId, exam_type: examType },
      { signal: controller.signal },
    ).then((response) => {
      if (active) setReport({ ...response.data, request_key: requestKey });
    }).catch((requestError) => {
      if (!active || requestError.code === "ERR_CANCELED" || requestError.name === "CanceledError") return;
      setReport(null);
      setError(requestError.response?.data?.message || "Could not load report cards.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [classId, termId, examType]);

  useEffect(() => {
    if (!viewStudentId || report?.request_key !== `${classId}:${termId}:${examType}`) return undefined;
    const current = (report?.students || []).find((student) => String(student.student_id) === String(viewStudentId));
    const ownerClassId = current?.class?.id || classId;
    if (!ownerClassId || ownerClassId === "all") return undefined;
    if (!current || current.detail) return undefined;
    const controller = new AbortController();
    examReportCards(
      { class_id: ownerClassId, academic_term_id: termId, exam_type: examType, student_id: viewStudentId, detail: 1 },
      { signal: controller.signal },
    ).then((response) => {
      const detailed = response.data?.students?.[0];
      if (!detailed) return;
      setReport((previous) => {
        if (!previous || previous.request_key !== `${classId}:${termId}:${examType}`) return previous;
        return {
          ...previous,
          students: previous.students.map((student) => (
            String(student.student_id) === String(detailed.student_id) ? { ...detailed, class: student.class, detail: true } : student
          )),
        };
      });
    }).catch((requestError) => {
      if (requestError.code === "ERR_CANCELED" || requestError.name === "CanceledError") return;
    });
    return () => controller.abort();
  }, [viewStudentId, classId, termId, examType, report]);

  const classesForYear = useMemo(() => {
    const all = meta?.classes || [];
    if (!termId) return all;
    const matched = all.filter((schoolClass) => String(schoolClass.academic_term_id || "") === String(termId));
    return matched.length ? matched : all;
  }, [meta, termId]);

  useEffect(() => {
    if (classId === "all" || !classesForYear.length) return;
    if (!classesForYear.some((schoolClass) => String(schoolClass.id) === String(classId))) {
      setClassId(String(classesForYear[0].id));
    }
  }, [classesForYear, classId]);

  if (!meta && loading) return <Loading />;
  const allClasses = classId === "all";
  const students = [...(report?.students || [])].sort((a, b) => {
    if (allClasses) {
      const classOrder = `${a.class?.grade?.name || ""} ${a.class?.class_name || ""} ${a.class?.section || ""}`
        .localeCompare(`${b.class?.grade?.name || ""} ${b.class?.class_name || ""} ${b.class?.section || ""}`);
      if (classOrder) return classOrder;
    }
    const rankA = a.rank ?? 100000;
    const rankB = b.rank ?? 100000;
    if (rankA !== rankB) return rankA - rankB;
    return (Number(b.percentage) || 0) - (Number(a.percentage) || 0);
  });
  const activeClass = classesForYear.find((schoolClass) => String(schoolClass.id) === String(classId))
    || (meta?.classes || []).find((schoolClass) => String(schoolClass.id) === String(classId));
  const reportReady = report?.request_key === `${classId}:${termId}:${examType}`;
  const activeDocument = DOCUMENTS.find((item) => item.key === documentType) || DOCUMENTS[0];
  const DocumentView = DOCUMENT_VIEWS[activeDocument.key];
  const shownStudentId = printStudentId || viewStudentId;
  const documents = printingAll
    ? students
    : shownStudentId
      ? students.filter((student) => student.student_id === shownStudentId)
      : [];

  function placeSubject(subjectId, position) {
    const current = students[0]?.subjects || [];
    const from = current.findIndex((row) => row.subject_id === subjectId);
    const to = Math.max(0, Math.min(current.length - 1, position - 1));
    if (from < 0 || from === to || orderBusy) return;
    const next = current.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const previousStudents = students;
    setReport((previous) => previous ? {
      ...previous,
      students: previous.students.map((student) => ({
        ...student,
        subjects: next
          .map((row) => student.subjects.find((item) => item.subject_id === row.subject_id))
          .filter(Boolean)
          .concat(student.subjects.filter((item) => !next.some((row) => row.subject_id === item.subject_id))),
      })),
    } : previous);
    setOrderBusy(true);
    setError("");
    saveReportSubjectOrder({ class_id: classId, subject_ids: next.map((row) => row.subject_id) })
      .catch((requestError) => {
        setReport((previous) => previous ? { ...previous, students: previousStudents } : previous);
        setError(requestError.response?.data?.message || "Subject order could not be saved.");
      })
      .finally(() => setOrderBusy(false));
  }

  function printDocument(studentId = null) {
    setViewStudentId(null);
    setPrintStudentId(studentId);
    setPrintingAll(studentId == null);
    window.addEventListener("afterprint", () => {
      setPrintStudentId(null);
      setPrintingAll(false);
    }, { once: true });
    window.setTimeout(() => window.print(), 300);
  }

  async function downloadPdf(studentId = null) {
    setDownloading(true);
    setDownloadProgress("");
    setError("");
    const student = studentId ? students.find((row) => row.student_id === studentId) : null;
    try {
      if (!student && allClasses) {
        const classes = [];
        const seen = new Set();
        students.forEach((row) => {
          const id = row.class?.id;
          if (!id || seen.has(id)) return;
          seen.add(id);
          const label = `${row.class?.class_name || ""} ${row.class?.section || ""}`.trim();
          classes.push({ id, label: label || `class-${id}` });
        });
        await downloadAllClassReports({
          classes,
          academicTermId: termId,
          examType,
          documentType,
          onProgress: setDownloadProgress,
        });
        return;
      }
      const params = student
        ? { class_id: student.class?.id || classId, academic_term_id: termId, exam_type: examType, student_id: studentId }
        : { class_id: classId, academic_term_id: termId, exam_type: examType };
      const classBit = `${student?.class?.class_name || activeClass?.class_name || ""} ${student?.class?.section || activeClass?.section || ""}`.trim();
      const fallback = student
        ? `${classBit ? `${classBit} - ` : ""}${student.name || "student"}.pdf`.replace(/[\\/:*?"<>|]/g, " ")
        : `${documentType}-${examType}-${classBit || "class"}.pdf`.replace(/[\\/:*?"<>|]/g, " ");
      await downloadExamReportPdf(params, documentType, fallback);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || "PDF could not be downloaded.");
    } finally {
      setDownloading(false);
      setDownloadProgress("");
    }
  }

  return <Page>
    <Header title={exam.label.replace("Marks", "Report Card")} subtitle="Result sheets, certificates and shahadatnama · print or download as PDF" actions={<div className="no-print flex flex-wrap gap-2">
      <Btn tone="outline" onClick={() => printDocument()} disabled={!students.length || orderBusy}><FiPrinter aria-hidden /> Print all</Btn>
      <Btn onClick={() => downloadPdf()} disabled={!students.length || downloading || orderBusy}><FiDownload aria-hidden /> {downloading ? (downloadProgress || "Downloading…") : "Download PDF"}</Btn>
    </div>} />
    {error && <Banner kind="error" onClose={() => setError("")}>{error}</Banner>}
    <Card className="no-print mb-4 grid gap-3 sm:grid-cols-2">
      <ClassAndSection classes={classesForYear} classId={classId} onChange={setClassId} allowAll />
      {termSelect(meta?.terms || [], termId, setTermId)}
      <div className="sm:col-span-2">
        <span className="text-xs font-semibold text-gray-600">Document</span>
        <div className="mt-1 flex flex-wrap gap-2" role="radiogroup">
          {DOCUMENTS.map((item) => <button key={item.key} type="button" role="radio" aria-checked={documentType === item.key} onClick={() => setDocumentType(item.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${documentType === item.key ? "border-teal-700 bg-teal-700 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-teal-50"}`}>{item.label}</button>)}
        </div>
      </div>
    </Card>
    {(loading || (classId && termId && !reportReady && !error)) && <LoadingRow />}
    {!loading && reportReady && students.length > 0 && <>
      <Card className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-bold text-gray-800">{allClasses ? "All classes" : `${activeClass?.grade?.name || ""} · ${activeClass?.class_name || ""} ${activeClass?.section || ""}`}</div>
        <div className="text-xs text-gray-500">{students.length} students · {report?.academic_term?.name}</div>
      </Card>
      {!allClasses && (students[0]?.subjects || []).length > 0 && <Card className="no-print mb-3">
        <button type="button" onClick={() => setOrderOpen((open) => !open)} className="flex w-full items-center justify-between text-left">
          <span className="text-sm font-bold text-gray-800">Subject order</span>
          <span className="text-xs font-semibold text-teal-700">{orderOpen ? "Hide" : "Set order"}</span>
        </button>
        {orderOpen && <>
          <p className="mt-1 text-xs text-gray-500">Pick a number for each subject. That order is used for every student in this class on print and download, and it stays until you change it. Each class keeps its own order.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {students[0].subjects.map((subject, index) => (
              <label key={subject.subject_id} className="flex items-center gap-2 rounded-lg border border-gray-100 px-2 py-1.5">
                <select
                  aria-label={`Order for ${subject.subject_name}`}
                  value={index + 1}
                  disabled={orderBusy}
                  onChange={(event) => placeSubject(subject.subject_id, Number(event.target.value))}
                  className="w-14 rounded border border-gray-200 bg-white px-1 py-1 text-sm"
                >
                  {students[0].subjects.map((_, optionIndex) => <option key={optionIndex + 1} value={optionIndex + 1}>{optionIndex + 1}</option>)}
                </select>
                <span className="text-sm text-gray-800">{subject.subject_name}</span>
              </label>
            ))}
          </div>
        </>}
      </Card>}
      <div className="no-print overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full min-w-[720px]">
          <thead><tr><th className={thCls}>Student</th>{allClasses && <th className={thCls}>Class</th>}<th className={`${thCls} text-right`}>Total</th><th className={`${thCls} text-right`}>Percent</th><th className={`${thCls} text-right`}>Rank</th><th className={`${thCls} text-right`}>Present</th><th className={`${thCls} text-right`}>Absent</th><th className={thCls}>Result</th><th className={thCls}>Actions</th></tr></thead>
          <tbody>{students.map((student) => <tr key={student.student_id} className="border-b border-gray-100">
            <td className={tdCls}>{student.name}</td>
            {allClasses && <td className={tdCls}>{student.class?.class_name} {student.class?.section || ""}</td>}
            <td className={`${tdCls} text-right tabular-nums`}>{formatResultNumber(student.total_score)} / {formatResultNumber(student.maximum_score)}</td>
            <td className={`${tdCls} text-right tabular-nums`}>{formatResultNumber(student.percentage)}%</td>
            <td className={`${tdCls} text-right`}>{student.rank ? formatResultNumber(student.rank) : "—"}</td>
            <td className={`${tdCls} text-right`}>{formatResultNumber(student.attendance.present_days)}</td>
            <td className={`${tdCls} text-right`}>{formatResultNumber(student.attendance.absent_days)}</td>
            <td className={tdCls}>{student.complete ? student.passed ? "Pass" : "Fail" : "Incomplete"}</td>
            <td className={`${tdCls} whitespace-nowrap`}>
              <button type="button" className="font-semibold text-teal-700 hover:underline" onClick={() => setViewStudentId(student.student_id)}>View</button>
              <button type="button" className="ml-3 text-gray-500 hover:text-teal-700" title="Print" aria-label="Print" disabled={orderBusy} onClick={() => printDocument(student.student_id)}><FiPrinter aria-hidden /></button>
              <button type="button" className="ml-2 text-gray-500 hover:text-teal-700" title="Download PDF" aria-label="Download PDF" disabled={downloading || orderBusy} onClick={() => downloadPdf(student.student_id)}><FiDownload aria-hidden /></button>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      {documents.length > 0 && createPortal(<section className={`report-print-area doc-${activeDocument.key} ${viewStudentId ? "screen-preview" : ""}`}>
        {viewStudentId && <div className="screen-preview-toolbar no-print">
          <strong>{students.find((student) => student.student_id === viewStudentId)?.name}</strong>
          <span className="doc-switch">{DOCUMENTS.map((item) => <button key={item.key} type="button" className={documentType === item.key ? "active" : ""} onClick={() => setDocumentType(item.key)}>{item.label}</button>)}</span>
          <button type="button" onClick={() => printDocument(viewStudentId)}><FiPrinter aria-hidden /> Print</button>
          <button type="button" disabled={downloading} onClick={() => downloadPdf(viewStudentId)}><FiDownload aria-hidden /> Download PDF</button>
          <button type="button" onClick={() => setViewStudentId(null)}>Close</button>
        </div>}
        {documents.map((student) => <article className="report-card" key={student.student_id} dir="rtl" lang="fa-AF">
          <DocumentView student={student} report={report} activeClass={student.class || activeClass} examType={examType} />
        </article>)}
      </section>, document.body)}
    </>}
    {!loading && reportReady && !students.length && <Card><p className="py-8 text-center text-sm text-gray-500">No students or report data are available for this class and year.</p></Card>}
    <style>{`@media print { @page { size: A4 ${activeDocument.orientation}; margin: ${activeDocument.key === "shahadatnama" ? "5mm" : "0"}; } }`}</style>
    <style>{REPORT_STYLES}</style>
  </Page>;
}

const REPORT_STYLES = `
  .report-card { color:#17302e; font-family:"Noto Naskh Arabic",Tahoma,serif; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .report-card * { box-sizing:border-box; }
  .report-print-area { display:none; }
  .report-print-area.screen-preview { display:block; position:fixed; z-index:70; inset:0; overflow:auto; padding:24px; background:rgba(19,47,45,.82); }
  .screen-preview-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; max-width:297mm; margin:0 auto 12px; padding:10px 14px; background:#fff; border-radius:6px; }
  .screen-preview-toolbar strong { margin-right:auto; }
  .screen-preview-toolbar button { display:inline-flex; align-items:center; gap:5px; padding:6px 11px; border:1px solid #d1d5db; border-radius:5px; color:#075d5a; font-size:12px; background:#fff; }
  .screen-preview-toolbar .doc-switch { display:inline-flex; gap:4px; margin-left:8px; }
  .screen-preview-toolbar .doc-switch button.active { background:#0f5f5b; color:#fff; border-color:#0f5f5b; }
  .screen-preview .report-card { width:fit-content; margin:0 auto 18px; box-shadow:0 10px 30px rgba(0,0,0,.25); }

  /* اطلاعنامه — A4 portrait dashboard */
  .rs-page { position:relative; box-sizing:border-box; width:210mm; height:297mm; min-height:297mm; padding:3mm 3mm 36mm; background:#f7f3ea; font-family:Vazirmatn,"Noto Naskh Arabic",Tahoma,sans-serif; font-variant-numeric:lining-nums; font-feature-settings:"locl" 0; font-size:8.2pt; display:flex; flex-direction:column; gap:1.6mm; overflow:hidden; }
  .rs-main { flex:1; min-height:0; display:flex; flex-direction:column; gap:1.6mm; overflow:hidden; }
  .rs-bottom { position:absolute; left:3mm; right:3mm; bottom:2mm; }
  .rs-ltr { direction:ltr; unicode-bidi:isolate; }
  /* One A4 sheet, edge to edge. The signature block is pinned to the bottom. */
  @media print { .rs-page { width:210mm; height:297mm; min-height:297mm; max-height:297mm; margin:0; overflow:hidden; break-inside:avoid; page-break-inside:avoid; } }
  .rs-level { padding:.3mm 2mm; border-radius:2mm; font-weight:700; }
  .lvl-4 { background:#0f5f5b; color:#fff !important; } .lvl-3 { background:#3aa59a; color:#fff !important; }
  .lvl-2 { background:#e6f3f1; color:#0f5f5b !important; } .lvl-1 { background:#fbf3dc; color:#a07a14 !important; }
  .rs-list .muted { color:#b8b0a0; font-weight:400; }
  .rs-awards small { color:#7c7465; font-weight:400; }
  .rs-band { display:grid; grid-template-columns:32mm 1fr 32mm; align-items:center; gap:2mm; padding:2mm 3mm; background:#0b4f4c; color:#fff; flex:none; }
  .rs-logo { width:30mm; height:12mm; object-fit:contain; justify-self:center; }
  .rs-logo-moe { width:14mm; height:14mm; }
  .rs-title { text-align:center; min-width:0; } .rs-title b { display:block; color:#fff; font-size:13.5pt; line-height:1.25; white-space:nowrap; }
  .rs-title h1 { margin:.4mm 0 0; color:#e5c76b; font-size:13pt; white-space:nowrap; } .rs-title small { color:#d6e6e3; font-size:7.5pt; }
  .rs-card { background:#fff; border:.25mm solid #e3dccb; overflow:hidden; }
  .rs-card h2 { margin:0; padding:1.4mm 2mm; color:#fff; font-size:8pt; }
  .rs-card h2.rs-center { text-align:center; }
  .rs-card h2.teal { background:#0f5f5b; } .rs-card h2.dark { background:#10302e; } .rs-card h2.gold { background:#c9a227; } .rs-card h2.green { background:#2e8b57; }
  .rs-kpis { display:grid; grid-template-columns:40fr 20fr 20fr 20fr; gap:2mm; flex:none; }
  .rs-student { display:flex; align-items:center; gap:2.5mm; padding:2mm; }
  .rs-student img, .rs-photo { flex:none; width:17mm; height:21mm; object-fit:cover; border:.3mm solid #d9cfb8; }
  .rs-photo { display:grid; place-items:center; background:#efe9da; color:#9b927d; font-size:6pt; text-align:center; }
  .rs-student b { display:block; font-size:10pt; } .rs-student span { display:block; color:#6b7a77; } .rs-student small { color:#9b927d; font-size:6.5pt; }
  .rs-kpi { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:25mm; text-align:center; }
  .rs-kpi small { color:#7a8a87; font-size:6.5pt; } .rs-kpi b { font-size:17pt; color:#0b3d3a; line-height:1.2; } .rs-kpi span { color:#8a958f; font-size:6.5pt; }
  .rs-ring { width:17mm; height:17mm; }
  .rs-row { display:grid; gap:2mm; min-height:0; }
  .rs-marks-row { flex:1; min-height:0; overflow:hidden; }
  .rs-thirds { flex:none; }
  .rs-signs { flex:none; height:30mm; }
  .rs-marks-row > .rs-card, .rs-thirds > .rs-card { height:100%; display:flex; flex-direction:column; }
  .rs-marks-row > .rs-card > table { flex:1; height:100%; }
  .rs-charts { grid-template-columns:36fr 36fr 28fr; } .rs-charts .rs-card { min-height:46mm; }
  .rs-bars { display:flex; gap:1mm; height:34mm; padding:2mm 2mm 0; }
  .rs-bar-group { flex:1; display:flex; flex-direction:column; min-width:0; }
  .rs-bar-pair { flex:1; display:flex; align-items:flex-end; justify-content:center; gap:.4mm; border-bottom:.3mm solid #d9cfb8; }
  .rs-bar-pair i { display:block; width:35%; max-width:3.2mm; }
  .rs-bar-group span { overflow:hidden; padding-top:.6mm; color:#4f5f5c; font-size:5.6pt; text-align:center; white-space:nowrap; text-overflow:ellipsis; }
  .rs-legend { display:flex; gap:3mm; padding:1mm 2mm; font-size:6.5pt; } .rs-legend i { display:inline-block; width:2.4mm; height:2.4mm; }
  .rs-line { display:block; width:100%; height:26mm; padding:2mm 2mm 0; }
  .rs-line-labels { display:flex; padding:0 2mm 2mm; } .rs-line-labels span { flex:1; text-align:center; color:#4f5f5c; font-size:6pt; } .rs-line-labels b { display:block; color:#0f5f5b; }
  .rs-donut { display:flex; align-items:center; gap:2mm; padding:3mm 2mm; } .rs-donut svg { width:22mm; height:22mm; flex:none; }
  .rs-donut ul { margin:0; padding:0; list-style:none; font-size:6.5pt; } .rs-donut li { display:flex; align-items:center; gap:1mm; padding:.4mm 0; }
  .rs-donut li i { width:2.2mm; height:2.2mm; border-radius:50%; } .rs-donut li span { margin-right:1.5mm; color:#6b7a77; }
  .rs-marks-row { grid-template-columns:70fr 30fr; }
  .rs-marks { width:100%; border-collapse:collapse; border:.25mm solid #d9d0bc; }
  .rs-marks thead { height:1px; }
  .rs-marks th, .rs-marks td { border:.25mm solid #e4dcc8; }
  .rs-marks th { background:#10302e; color:#fff; font-size:6.6pt; padding:1.5mm 1.6mm; font-weight:600; text-align:center; vertical-align:middle; border-color:rgba(255,255,255,.35); }
  .rs-marks td.full { color:#c0392b; font-weight:700; }
  .rs-marks td.sum { color:#1b7a43; font-weight:700; }
  .rs-marks td.sum.fail { color:#c0392b; }
  .rs-marks thead th[rowspan] { vertical-align:middle; text-align:center; }
  .rs-marks td { padding:1.7mm 2mm; text-align:center; }
  .rs-marks.rs-fit th { padding:.7mm 1.2mm; font-size:6pt; }
  .rs-marks.rs-fit td { padding:.55mm 1.5mm; font-size:6.6pt; }
  .rs-marks.rs-roomy td { padding:2.6mm 2mm; font-size:9pt; height:7.2mm; }
  .rs-marks.rs-roomy th { padding:1.8mm 1.2mm; font-size:7.4pt; }
  .rs-marks-row.rs-roomy .rs-attend th, .rs-marks-row.rs-roomy .rs-attend td { padding:2.8mm 2mm; font-size:9.5pt; }
  .rs-attend { width:100%; border-collapse:collapse; }
  .rs-attend th, .rs-attend td { padding:1.6mm 2mm; border:.25mm solid #e3dccb; }
  .rs-attend th { width:62%; text-align:right; font-weight:600; white-space:nowrap; background:#faf7f0; }
  .rs-attend td { width:38%; text-align:center; font-weight:700; color:#0f5f5b; direction:ltr; background:#fff; }
  .rs-marks thead th { text-align:center; }
  .rs-marks thead th:first-child, .rs-marks tbody td:first-child, .rs-marks tfoot td:first-child { text-align:center !important; vertical-align:middle; font-weight:600; }
  .rs-marks tbody tr:nth-child(even) td { background:#faf7f0; }
  .rs-marks tfoot td { background:#f4e9bf; font-weight:700; border-top:.4mm solid #d4a62d; }
  .rs-marks .grade { color:#0f6b64; font-weight:700; } .rs-marks .fail { color:#c9685e; font-weight:700; }
  .rs-list { flex:1; display:flex; flex-direction:column; justify-content:space-evenly; margin:0; padding:1.5mm 2.5mm; }
  .rs-list div { display:flex; justify-content:flex-start; align-items:center; gap:3mm; padding:1mm 0; border-bottom:.2mm solid #ece6d8; }
  .rs-list dd { margin:0; font-weight:700; color:#0f5f5b; white-space:nowrap; }
  .rs-list .ok, .green-text { color:#2e8b57; font-weight:700; } .rs-list .bad, .rs-card .bad { color:#c9685e; }
  .rs-stars { display:inline-flex; align-items:center; gap:.4mm; } .rs-stars .on { color:#d4a62d; }
  .rs-stars .rs-pos { margin-left:1.2mm; color:#a07a14; font-size:6.5pt; font-weight:700; letter-spacing:0; }
  .rs-circles { color:#c9c0aa!important; font-weight:400!important; letter-spacing:.8mm; }
  .rs-thirds { grid-template-columns:repeat(3,1fr); }
  .rs-signs { grid-template-columns:repeat(4,1fr); }
  .rs-blanks { padding:1mm 2mm 2mm; } .rs-blanks span { display:block; height:5.4mm; padding-top:1mm; border-bottom:.25mm dotted #b9b09b; }
  .rs-awards { margin:0; padding:2mm 6mm 2mm 2mm; }
  .rs-comment { display:flex; flex-direction:column; justify-content:space-between; height:30mm; min-height:0; padding:2mm; }
  .rs-comment b { color:#0f5f5b; }
  .rs-signline { margin-top:auto; padding-top:8mm; border-top:.35mm solid #8a958f; color:#8a958f; text-align:center; }
  .rs-stamp { align-items:center; }
  .rs-seal { display:grid; place-items:center; width:22mm; height:22mm; margin-top:3mm; border:.45mm dashed #c9a227; border-radius:50%; color:#a07a14; font-size:7pt; }
  .rs-foot { display:flex; justify-content:space-between; margin-top:1.5mm; color:#9b927d; font-size:6pt; }

  /* تقدیرنامه — the approved artwork, A4 landscape, edge to edge */
  .cert-page { position:relative; width:297mm; height:210mm; overflow:hidden; background:#fff; color:#111; }
  .cert-bg { position:absolute; left:0; top:0; width:297mm; height:210mm; z-index:0; }
  .cert-medal { position:absolute; z-index:1; left:212.5mm; top:32.5mm; width:30mm; text-align:center; font-size:10.5pt; font-weight:800; color:#3d2c06; line-height:1.35; }
  .cert-text { position:absolute; z-index:1; left:37mm; top:88.5mm; width:219mm; text-align:justify; font-size:14.5pt; line-height:10.1mm; }
  .cert-text b { color:#0b4f4c; }

  /* شهادتنامه — framed A4 portrait */
  .sh-page { width:196mm; height:283mm; padding:1.2mm; background:#fff; border:2.2mm solid #d4a62d; font-size:9pt; }
  .sh-inner { position:relative; display:flex; flex-direction:column; height:100%; padding:6mm 7mm; border:.6mm solid #0f5f5b; overflow:hidden; }
  .sh-watermark { position:absolute; top:50%; left:50%; width:110mm; transform:translate(-50%,-50%); opacity:.06; pointer-events:none; }
  .sh-top { position:relative; display:grid; grid-template-columns:30mm 1fr 30mm; align-items:center; padding-bottom:3mm; border-bottom:.5mm solid #d4a62d; text-align:center; }
  .sh-top > img { width:26mm; }
  .sh-top b { display:block; color:#0f5f5b; font-size:12pt; } .sh-top small { color:#9b7416; font-size:8pt; }
  .sh-top h1 { margin:1mm 0; color:#0b4f4c; font-size:30pt; } .sh-top p { margin:0; color:#9b7416; font-size:10pt; }
  .sh-photo { display:grid; place-items:center; width:26mm; height:32mm; object-fit:cover; border:.4mm solid #d4a62d; color:#9b927d; font-size:7.5pt; justify-self:end; }
  .sh-identity { position:relative; width:100%; margin-top:4mm; border-collapse:collapse; }
  .sh-identity th, .sh-identity td { padding:2.2mm 2mm; border-bottom:.2mm dotted #b9b09b; text-align:right; font-size:9.5pt; }
  .sh-identity th { width:17%; color:#6b7a77; font-weight:400; } .sh-identity td { width:33%; font-weight:700; }
  .sh-marks { position:relative; width:100%; margin-top:5mm; border-collapse:collapse; table-layout:fixed; }
  .sh-marks th { padding:2mm 1mm; background:#0f5f5b; color:#fff; font-size:8.5pt; border:.2mm solid #0f5f5b; }
  .sh-marks td { padding:1.8mm 1mm; border:.2mm solid #b6c9c4; text-align:center; }
  .sh-marks td:nth-child(2) { text-align:right; font-weight:700; } .sh-marks tbody tr:nth-child(even) td { background:rgba(15,95,91,.05); }
  .sh-marks tr.sh-total td { background:#f4e9bf; font-weight:700; border-top:.4mm solid #d4a62d; }
  .sh-summary { position:relative; display:grid; grid-template-columns:repeat(6,1fr); margin-top:4mm; border:.3mm solid #d4a62d; }
  .sh-summary div { padding:2mm 1mm; background:#fbf6e6; text-align:center; border-left:.3mm solid #d4a62d; } .sh-summary div:last-child { border-left:0; }
  .sh-summary small { display:block; color:#7a6a3a; font-size:7.5pt; } .sh-summary b { color:#0b4f4c; font-size:11pt; }
  .sh-verdict { position:relative; margin-top:4mm; padding:2.5mm; border:.5mm solid #0f5f5b; background:#eef6f4; color:#0b4f4c; font-size:12pt; font-weight:700; text-align:center; }
  .sh-signs { position:relative; display:grid; grid-template-columns:repeat(4,1fr); align-items:end; gap:6mm; margin-top:auto; padding-top:10mm; color:#4f5f5c; font-size:8.5pt; text-align:center; }
  .sh-signs span { padding-top:1.5mm; border-top:.3mm solid #4f5f5c; }
  .sh-signs .sh-seal { display:grid; place-items:center; justify-self:center; width:22mm; height:22mm; border:.4mm dashed #d4a62d; color:#c9b27a; }

  @media print {
    /* The documents sit directly under <body> (portal); everything else is removed
       from layout, not just hidden, so it cannot push out an extra blank page. */
    html, body { height:auto!important; min-height:0!important; margin:0!important; padding:0!important; overflow:visible!important; background:white!important; }
    body > *:not(.report-print-area) { display:none!important; }
    .report-print-area { display:block!important; position:static!important; inset:auto!important; width:auto!important; margin:0!important; padding:0!important; overflow:visible!important; background:white!important; }
    .screen-preview-toolbar, .no-print { display:none!important; }
    .report-card { display:block!important; width:auto!important; margin:0!important; box-shadow:none!important; break-after:page; page-break-after:always; break-inside:avoid; }
    .report-card:last-child { break-after:auto; page-break-after:auto; }
    .rs-page { width:210mm; height:297mm; min-height:297mm; max-height:297mm; margin:0; padding:3mm 3mm 36mm; overflow:hidden; display:flex; }
    .sh-page { height:272mm; overflow:hidden; box-sizing:border-box; }
    .cert-page, .cert-bg, .rs-page, .rs-band, .sh-page { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    .cert-page { height:209mm; overflow:hidden; }
  }
`;
