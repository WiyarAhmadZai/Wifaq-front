import { useEffect, useState } from "react";
import { get, post } from "../../api/axios";
import { useAuth } from "../../admin/context/AuthContext";
import Swal from "sweetalert2";
import PrintSheet from "../../components/PrintSheet";
import RecordArchive from "./RecordArchive";

/**
 * Annual report under Students.
 *
 * The list only loads names. Opening one student loads that child's report.
 * Downloads are available as PDF or HTML. Print uses the same pages on screen.
 */

function saveBlob(res, fallbackName, contentType) {
  const cd = res.headers?.["content-disposition"] || "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const m = /filename="?([^";]+)"?/i.exec(cd);
  const named = star ? decodeURIComponent(star[1]) : (m ? m[1] : fallbackName);
  const url = URL.createObjectURL(new Blob([res.data], { type: contentType || res.data?.type || "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = named;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function Empty({ children }) {
  return <p className="text-sm italic text-[#5A7A7E]">{children}</p>;
}

const SECTION_OPTIONS = [
  ["overview", "Overview"],
  ["profile", "Profile and interview"],
  ["observations", "Observations"],
  ["contacts", "Contact with parents"],
  ["cards", "Recognition cards"],
  ["exams", "Exam scores"],
  ["projects", "Science projects"],
  ["memorization", "Memorisation"],
  ["awards", "Best of the Week"],
  ["gallery", "Gallery"],
  ["family", "Family questionnaire"],
];

function defaultSections() {
  return Object.fromEntries(SECTION_OPTIONS.map(([key]) => [key, true]));
}

function chosenSections(included) {
  return SECTION_OPTIONS.map(([key]) => key).filter((key) => included[key]);
}

function SectionPicker({ included, onChange }) {
  return (
    <div className="mb-4 p-3 bg-white border border-[#D0E0E0] rounded-2xl">
      <div className="text-xs font-bold text-[#0D5C63] mb-2">Include in the download</div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {SECTION_OPTIONS.map(([key, label]) => (
          <label key={key} className="flex items-center gap-1.5 text-xs text-[#052528]">
            <input
              type="checkbox"
              checked={!!included[key]}
              onChange={() => onChange({ ...included, [key]: !included[key] })}
            />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-[#5A7A7E]">Unchecked sections stay out of the preview, print, and download. The name, father's name and photo stay.</p>
    </div>
  );
}

function scriptDir(text) {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(String(text || "")) ? "rtl" : "ltr";
}

function Section({ n, title, children }) {
  return (
    <section className="mb-8 break-inside-avoid">
      <h2 className="text-base font-bold text-[#0D5C63] border-b-2 border-[#C9A227] pb-1 mb-3">{n}. {title}</h2>
      {children}
    </section>
  );
}

function ReportBody({ report, included }) {
  const s = report.student;
  const obs = report.observations;
  const lastName = String(s.last_name || "").replace(/^[—–\-ـ]+$/u, "").trim();
  const show = (key) => !included || included[key];
  let n = 0;
  const facts = [
    [(report.analysis?.subjects || 0) > 0, "Subjects with a mark", report.analysis?.subjects],
    [(report.analysis?.passed || 0) > 0, "Subjects passed", report.analysis?.passed],
    [!!report.analysis?.strongest, "Highest subject total", `${report.analysis?.strongest || ""} · ${report.analysis?.strongest_total ?? ""}`],
    [!!report.analysis?.weakest, "Lowest subject total", `${report.analysis?.weakest || ""} · ${report.analysis?.weakest_total ?? ""}`],
    [(report.analysis?.observations || 0) > 0, "Observations", `${report.analysis?.observations}${report.analysis?.concerns ? ` · ${report.analysis.concerns} of concern` : ""}`],
    [(report.analysis?.memorized || 0) > 0, "Memorised items", report.analysis?.memorized],
    [(report.analysis?.awards || 0) > 0, "Best of the Week", report.analysis?.awards],
    [(report.analysis?.projects || 0) > 0, "Science projects", report.analysis?.projects],
    [(report.analysis?.family_answers || 0) > 0, "Family answers", report.analysis?.family_answers],
  ].filter(([on]) => on);
  return (
    <div className="text-[#052528] text-sm leading-relaxed">
      <div className="text-[11px] font-bold tracking-wide text-[#0D5C63]">WIFAQ EDUCATIONAL AND ACADEMIC NETWORK</div>
      <h1 className="text-2xl font-bold text-[#0D5C63] mt-1">Annual student report</h1>
      <p className="text-xs text-[#5A7A7E] mb-4">کلنی راپور · گزارش سالانه · {report.generated_at}</p>

      <div className="flex gap-4 items-start mb-6">
        {s.photo_url ? (
          <img src={s.photo_url} alt="" className="w-20 h-24 object-cover rounded-lg border border-[#D0E0E0]" />
        ) : (
          <div className="w-20 h-24 rounded-lg bg-[#F4F8F8] border border-[#D0E0E0] grid place-items-center text-xs text-[#5A7A7E]">No photo</div>
        )}
        <div>
          <div className="text-lg font-bold text-[#0D5C63]">{s.name}</div>
          {s.father_name ? <div>Father's name: {s.father_name}</div> : null}
          {lastName ? <div>Last name: {lastName}</div> : null}
          <div>Student code: {s.code || ""} · Class: {s.class || ""}</div>
          <div>Date of birth: {s.date_of_birth || ""}{s.grade ? ` · ${s.grade}` : ""}{s.term ? ` · ${s.term}` : ""}</div>
          <div>Format: {report.level_label || ""}</div>
        </div>
      </div>

      {facts.length > 0 && (
        <table className="w-full text-xs border border-[#D0E0E0] mb-6">
          <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr><th className="p-2 text-left">Item</th><th className="p-2 text-left">From the record</th></tr></thead>
          <tbody>
            {facts.map(([, label, value]) => (
              <tr key={label} className="border-t border-[#D0E0E0]"><td className="p-2">{label}</td><td className="p-2">{value}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      {show("overview") && (
      <Section n={++n} title="Overview">
        <p>{report.summary}</p>
      </Section>
      )}

      {show("profile") && (
      <Section n={++n} title="Profile and interview">
        {Object.keys(report.profile?.personal || {}).length === 0 && Object.keys(report.profile?.interview || {}).length === 0 && (report.profile?.sections || []).length === 0 && (
          <Empty>No profile answers have been recorded yet.</Empty>
        )}
        {Object.entries(report.profile?.personal || {}).map(([label, text]) => (
          <p key={label} className="mb-2"><strong>{label}.</strong> {text}</p>
        ))}
        {Object.entries(report.profile?.interview || {}).map(([label, text]) => (
          <p key={label} className="mb-2"><strong>{label}.</strong> {text}</p>
        ))}
        {(report.profile.sections || []).map((block) => (
          <div key={block.title} className="mt-3">
            <p className="font-semibold text-[#0D5C63] mb-1">{block.title}</p>
            {Object.entries(block.rows || {}).map(([label, text]) => (
              <p key={label} className="mb-2"><strong>{label}.</strong> {text}</p>
            ))}
          </div>
        ))}
      </Section>
      )}

      {show("observations") && (
      <Section n={++n} title="Observations">
        <table className="w-full text-xs border border-[#D0E0E0] mb-3">
          <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr><th className="p-2 text-left">Kind</th><th className="p-2 text-left">Number</th></tr></thead>
          <tbody>
            {[["Positive", obs.positive], ["Routine", obs.routine], ["Concern", obs.concern], ["Urgent", obs.urgent]].filter(([, count]) => count > 0).map(([k, count]) => (
              <tr key={k} className="border-t border-[#D0E0E0]"><td className="p-2">{k}</td><td className="p-2">{count}</td></tr>
            ))}
          </tbody>
        </table>
        {obs.total > obs.shown && <p className="text-xs text-[#5A7A7E] mb-2">Showing the latest {obs.shown} of {obs.total}.</p>}
        {obs.rows.length === 0 && <Empty>No observations have been recorded yet.</Empty>}
        {obs.rows.map((row, i) => (
          <div key={i} className="mb-3 pb-2 border-b border-[#F4F8F8]">
            <div className="font-semibold">{row.date || "Undated"} · {row.category || "note"}{row.dimension ? ` · ${row.dimension}` : ""}{row.subject ? ` · ${row.subject}` : ""}</div>
            <div>{row.description}</div>
            {row.change && <div>Change: {row.change}</div>}
            {row.interpretation && <div>Another reading: {row.interpretation}</div>}
            {row.urgency && <div>Why it was urgent: {row.urgency}</div>}
            {row.recommendation && <div className="text-[#5A7A7E]">Recommendation: {row.recommendation}</div>}
          </div>
        ))}
      </Section>
      )}

      {show("contacts") && (
      <Section n={++n} title="Contact with parents">
        <p className="mb-2">{report.contacts.total} contact{report.contacts.total === 1 ? "" : "s"} on record.</p>
        {report.contacts.rows.length === 0 && <Empty>No parent contact has been recorded yet.</Empty>}
        {report.contacts.rows.map((row, i) => (
          <div key={i} className="mb-3 pb-2 border-b border-[#F4F8F8]">
            <div className="font-semibold">{row.date || "Undated"} · {(row.method || "contact").replaceAll("_", " ")}{row.person ? ` · ${row.person}` : ""}</div>
            {row.subject && <div className="font-semibold">{row.subject}</div>}
            {row.message && <div>{row.message}</div>}
            {row.response && <div className="text-[#5A7A7E]">Parent's response: {row.response}</div>}
            {row.concerns && <div>Parent's concerns: {row.concerns}</div>}
            {row.follow_up && <div>Follow-up: {row.follow_up}</div>}
            {row.notes && <div className="text-[#5A7A7E]">{row.notes}</div>}
          </div>
        ))}
      </Section>
      )}

      {show("cards") && (
      <Section n={++n} title="Recognition cards">
        <p className="mb-2">{report.cards.total} cards: {report.cards.best} of merit, {report.cards.bad} of concern.</p>
        {report.cards.rows.length === 0 ? <Empty>No cards have been issued yet.</Empty> : (
          <table className="w-full text-xs border border-[#D0E0E0]">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr><th className="p-2 text-left">Date</th><th className="p-2 text-left">Track</th><th className="p-2 text-left">Colour</th><th className="p-2 text-left">Reason</th></tr></thead>
            <tbody>
              {report.cards.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]">
                  <td className="p-2">{row.date || ""}</td>
                  <td className="p-2">{row.track || ""}</td>
                  <td className="p-2">{row.color || ""}</td>
                  <td className="p-2">{row.reason || ""}{row.citation && row.citation !== row.reason ? ` ${row.citation}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      )}

      {show("exams") && (
      <Section n={++n} title="Exam scores">
        {report.exams.rows.length === 0 ? null : (
        <>
        <p className="mb-2">Term exams: midterm out of 40, final out of 60. A subject passes at a total of 40.</p>
          <table className="w-full text-xs border border-[#D0E0E0] mb-4">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr>
              {["Subject", "Midterm", "Final", "Total", "Result", "Re-exam"].map((h) => <th key={h} className="p-2 text-left">{h}</th>)}
            </tr></thead>
            <tbody>
              {report.exams.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]">
                  <td className="p-2">{row.subject}</td>
                  <td className="p-2">{row.midterm ?? ""}</td>
                  <td className="p-2">{row.final ?? ""}</td>
                  <td className="p-2">{row.total ?? ""}</td>
                  <td className="p-2">{row.passed == null ? "Incomplete" : row.passed ? "Passed" : "Not passed"}</td>
                  <td className="p-2">{row.reexam ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
        )}
        {report.monthly.rows.length === 0 ? null : (
        <>
        <p className="font-semibold mb-2">Monthly exams</p>
          <table className="w-full text-xs border border-[#D0E0E0]">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr>
              {["Date", "Exam", "Subject", "Score"].map((h) => <th key={h} className="p-2 text-left">{h}</th>)}
            </tr></thead>
            <tbody>
              {report.monthly.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]">
                  <td className="p-2">{row.date || ""}</td>
                  <td className="p-2">{row.title}</td>
                  <td className="p-2">{row.subject || ""}</td>
                  <td className="p-2">{row.score ?? ""}{row.max ? ` / ${row.max}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
        )}
      </Section>
      )}

      {show("projects") && (
      <Section n={++n} title="Science projects">
        {report.projects.rows.length === 0 && <Empty>No science project has been recorded yet.</Empty>}
        {report.projects.rows.map((row, i) => (
          <div key={i} className="mb-3">
            <div className="font-semibold">{row.title || "Project"} · {row.date || "Undated"} · {row.status === "commended" ? "Commended" : "Participated"}</div>
            {row.description && <div>{row.description}</div>}
          </div>
        ))}
      </Section>
      )}

      {show("memorization") && (
      <Section n={++n} title="Memorisation">
        <p className="mb-2">{report.memorization.memorized} item{report.memorization.memorized === 1 ? "" : "s"} marked memorised.{report.memorization.score != null ? ` Activity score: ${report.memorization.score} out of 10.` : ""}</p>
        {report.memorization.notes && <p className="mb-2">{report.memorization.notes}</p>}
        {report.memorization.rows.length === 0 ? <Empty>No memorised items have been recorded yet.</Empty> : (
          <div className={report.memorization.rows.length > 8 ? "grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1" : "grid grid-cols-2 gap-x-4 gap-y-1"}>
            {report.memorization.rows.map((row, i) => (
              <div key={i}>{row.name}</div>
            ))}
          </div>
        )}
      </Section>
      )}

      {show("awards") && (
      <Section n={++n} title="Best of the Week">
        <p className="mb-2">{report.awards.total} week{report.awards.total === 1 ? "" : "s"} selected.</p>
        {report.awards.rows.length === 0 && <Empty>This student has not been selected as Best of the Week yet.</Empty>}
        {report.awards.rows.map((row, i) => (
          <div key={i} className="mb-3">
            <div className="font-semibold">{row.topic || "Weekly topic"}{row.from ? ` · ${row.from} ${row.to || ""}` : ""}{row.dimension ? ` · ${row.dimension}` : ""}{row.nominations ? ` · ${row.nominations} nominations` : ""}</div>
            {row.citation && <div>{row.citation}</div>}
          </div>
        ))}
      </Section>
      )}

      {show("family") && (
      <Section n={++n} title="Family questionnaire">
        <p className="mb-2 text-[#5A7A7E]">
          <span dir="rtl">پرسشنامه فامیل</span>
          <span dir="ltr"> · the answers this family wrote for this student.</span>
        </p>
        {Object.keys(report.family?.rows || {}).length === 0 ? <Empty>No family answers have been recorded yet.</Empty> : (
          <table className="w-full text-sm border border-[#D0E0E0]" dir="rtl">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]">
              <tr>
                <th className="p-2 text-right w-[38%]" dir="rtl">پوښتنه</th>
                <th className="p-2 text-right" dir="rtl">د والد ځواب</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(report.family?.rows || {}).map(([label, text]) => {
                const questionDir = scriptDir(label);
                const answerDir = scriptDir(text);
                return (
                  <tr key={label} className="border-t border-[#D0E0E0] align-top">
                    <td dir={questionDir} className={`p-2 font-semibold ${questionDir === "rtl" ? "text-right" : "text-left"}`}>{label}</td>
                    <td dir={answerDir} className={`p-2 whitespace-pre-wrap ${answerDir === "rtl" ? "text-right" : "text-left"}`}>{text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>
      )}

      {show("gallery") && (
      <Section n={++n} title="Gallery">
        <p className="mb-2">{report.gallery.total} moment{report.gallery.total === 1 ? "" : "s"} in the gallery. The pictures stay in the gallery; the report keeps their captions.</p>
        {report.gallery.rows.length === 0 && <Empty>The gallery is empty.</Empty>}
        {report.gallery.rows.map((row, i) => (
          <div key={i} className="mb-2">
            <span className="font-semibold">{row.caption || "Untitled moment"}</span>
            {row.date ? ` · ${row.date}` : ""}
            {row.description && <div>{row.description}</div>}
          </div>
        ))}
      </Section>
      )}
    </div>
  );
}

export default function AnnualReports() {
  const { hasPermission } = useAuth();
  const canDownload = hasPermission("annual-reports.download") || hasPermission("annual-reports.manage");
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [classes, setClasses] = useState([]);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [opening, setOpening] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [zipping, setZipping] = useState(null);
  const [included, setIncluded] = useState(defaultSections);
  const [tab, setTab] = useState("report");

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      const params = { page, per_page: 25 };
      if (search.trim()) params.search = search.trim();
      if (classId) params.class_id = classId;
      get("/student-management/annual-reports", { params, cache: false })
        .then((res) => {
          setRows(res.data?.data || []);
          setMeta(res.data?.meta || { current_page: 1, last_page: 1, total: 0 });
          setClasses(res.data?.classes || []);
        })
        .catch(() => Swal.fire("Could not load students", "Check that you can open Student Information, then try again.", "error"))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, classId, page]);

  async function openStudent(id) {
    setOpening(true);
    try {
      const res = await get(`/student-management/annual-reports/${id}`, { cache: false, timeout: 180000 });
      setReport(res.data?.data || null);
    } catch (err) {
      const timedOut = err.code === "ECONNABORTED";
      Swal.fire("Could not open the report", err.response?.data?.message || (timedOut ? "The report took too long." : "Please try again."), "error");
    } finally {
      setOpening(false);
    }
  }

  function sectionsParam() {
    const keys = chosenSections(included);
    if (!keys.length) {
      Swal.fire("Choose a section", "Tick at least one part to include in the download.", "warning");
      return null;
    }
    return keys.join(",");
  }

  async function downloadPdf(studentId, studentName) {
    const sections = sectionsParam();
    if (!sections) return;
    setDownloading(true);
    try {
      const res = await get(`/student-management/annual-reports/${studentId}/pdf`, {
        params: { sections },
        responseType: "blob",
        cache: false,
        timeout: 120000,
      });
      if (res.data?.type && String(res.data.type).includes("json")) {
        throw new Error("pdf");
      }
      saveBlob(res, `${studentName || "student"} - کلنی راپور.pdf`);
    } catch (err) {
      const message = err.code === "ECONNABORTED"
        ? "PDF generation took too long. Try downloading the HTML version instead."
        : err.response?.data?.message || "The PDF could not be created.";
      Swal.fire("Download failed", message, "error");
    } finally {
      setDownloading(false);
    }
  }

  async function downloadHtml(studentId, studentName) {
    const sections = sectionsParam();
    if (!sections) return;
    setDownloading(true);
    try {
      const res = await get(`/student-management/annual-reports/${studentId}/html`, {
        params: { sections },
        responseType: "blob",
        cache: false,
        timeout: 60000,
      });
      if (res.data?.type && String(res.data.type).includes("json")) {
        throw new Error("html");
      }
      saveBlob(res, `${studentName || "student"} - کلنی راپور.html`, "text/html;charset=utf-8");
    } catch (err) {
      const message = err.code === "ECONNABORTED"
        ? "The HTML report took too long. Please try again."
        : err.response?.data?.message || "The HTML report could not be created.";
      Swal.fire("Download failed", message, "error");
    } finally {
      setDownloading(false);
    }
  }

  async function downloadAll(format) {
    const sections = sectionsParam();
    if (!sections) return;
    setZipping(format);
    try {
      const payload = { format, sections };
      if (search.trim()) payload.search = search.trim();
      if (classId) payload.class_id = classId;
      const res = await post("/student-management/annual-reports/zip", payload, { responseType: "blob", timeout: 1800000 });
      if (res.data?.type && String(res.data.type).includes("json")) {
        throw new Error("zip");
      }
      saveBlob(res, `student-annual-reports-${format}.zip`);
    } catch (err) {
      const message = err.code === "ECONNABORTED"
        ? "Preparing all reports took too long. Filter by class and try again."
        : err.response?.data?.message || "The reports could not be packed. Please try again.";
      Swal.fire("Download failed", message, "error");
    } finally {
      setZipping(null);
    }
  }

  return (
    <div className="p-4 md:p-6">
      <div className="mb-4">
        <h1 className="text-xl font-bold text-[#0A3A3E]">Student Annual Report</h1>
        <p className="text-sm text-[#5A7A7E]">One fixed report for each student, from the records already in the system. The list stays light. The full report loads when you open a name.</p>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" onClick={() => setTab("report")} className={`px-3 py-2 rounded-xl text-xs font-bold ${tab === "report" ? "text-white" : "text-[#0D5C63] border border-[#D0E0E0]"}`} style={tab === "report" ? { background: "#0D5C63" } : undefined}>
          Generated report
        </button>
        <button type="button" onClick={() => { setTab("archive"); setReport(null); }} className={`px-3 py-2 rounded-xl text-xs font-bold ${tab === "archive" ? "text-white" : "text-[#0D5C63] border border-[#D0E0E0]"}`} style={tab === "archive" ? { background: "#0D5C63" } : undefined}>
          Reports and records
        </button>
      </div>

      {tab === "archive" && <RecordArchive />}

      {tab === "report" && !report && (
        <>
          <SectionPicker included={included} onChange={setIncluded} />
          <div className="flex flex-wrap gap-2 mb-4">
            <input
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              placeholder="Search by name, code or father's name"
              className="px-3 py-2 text-sm border border-[#D0E0E0] rounded-xl w-full sm:w-80"
            />
            <select
              value={classId}
              onChange={(e) => { setPage(1); setClassId(e.target.value); }}
              className="px-3 py-2 text-sm border border-[#D0E0E0] rounded-xl"
            >
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {canDownload && (
              <>
                <button
                  type="button"
                  onClick={() => downloadAll("pdf")}
                  disabled={!!zipping || downloading}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60"
                  style={{ background: "#C9A227" }}
                >
                  {zipping === "pdf" ? "Preparing PDFs…" : "Download all PDFs"}
                </button>
                <button
                  type="button"
                  onClick={() => downloadAll("html")}
                  disabled={!!zipping || downloading}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60"
                  style={{ background: "#0D5C63" }}
                >
                  {zipping === "html" ? "Preparing HTML…" : "Download all HTML"}
                </button>
              </>
            )}
          </div>

          {loading ? (
            <p className="text-sm text-[#5A7A7E]">Loading students…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-[#5A7A7E]">No students match this filter.</p>
          ) : (
            <div className="bg-white border border-[#D0E0E0] rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[#F4F8F8] text-[#0D5C63] text-left text-xs">
                  <tr>
                    <th className="p-3">Student</th>
                    <th className="p-3">Father's name</th>
                    <th className="p-3">Last name</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-[#D0E0E0]">
                      <td className="p-3 font-semibold">{row.first_name || row.name}</td>
                      <td className="p-3">{row.father_name || ""}</td>
                      <td className="p-3">{row.last_name || ""}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button onClick={() => openStudent(row.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold text-white" style={{ background: "#0D5C63" }}>
                            Open report
                          </button>
                          {canDownload && (
                            <>
                              <button onClick={() => downloadPdf(row.id, row.name)} disabled={downloading || zipping} className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#0D5C63] border border-[#0D5C63] disabled:opacity-50">
                                Download PDF
                              </button>
                              <button onClick={() => downloadHtml(row.id, row.name)} disabled={downloading || zipping} className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#0D5C63] border border-[#0D5C63] disabled:opacity-50">
                                Download HTML
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {meta.last_page > 1 && (
                <div className="flex items-center justify-between px-3 py-2 text-xs text-[#5A7A7E] border-t border-[#D0E0E0]">
                  <span>{meta.total} students</span>
                  <span className="flex gap-2">
                    <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="disabled:opacity-40">Previous</button>
                    <span>{meta.current_page} / {meta.last_page}</span>
                    <button disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)} className="disabled:opacity-40">Next</button>
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === "report" && report && (
        <div>
          <div className="flex flex-wrap gap-2 mb-4">
            <button onClick={() => setReport(null)} className="px-3 py-2 rounded-xl text-xs font-semibold border border-[#D0E0E0]">Back to list</button>
            <button onClick={() => setPrinting(true)} className="px-3 py-2 rounded-xl text-xs font-bold text-white" style={{ background: "#0D5C63" }}>Print</button>
            {canDownload && (
              <>
                <button onClick={() => downloadPdf(report.student.id, report.student.name)} disabled={downloading} className="px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60" style={{ background: "#C9A227" }}>
                  {downloading ? "Downloading…" : "Download PDF"}
                </button>
                <button onClick={() => downloadHtml(report.student.id, report.student.name)} disabled={downloading} className="px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60" style={{ background: "#0D5C63" }}>
                  {downloading ? "Downloading…" : "Download HTML"}
                </button>
              </>
            )}
          </div>
          <SectionPicker included={included} onChange={setIncluded} />
          <div className="bg-white border border-[#D0E0E0] rounded-2xl p-6 md:p-10">
            <ReportBody report={report} included={included} />
          </div>
        </div>
      )}

      <PrintSheet open={printing} onClose={() => setPrinting(false)} title="Student Annual Report" orientation="portrait">
        {report && <ReportBody report={report} included={included} />}
      </PrintSheet>
    </div>
  );
}
