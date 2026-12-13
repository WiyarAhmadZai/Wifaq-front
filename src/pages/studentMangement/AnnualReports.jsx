import { useEffect, useState } from "react";
import { get } from "../../api/axios";
import Swal from "sweetalert2";
import PrintSheet from "../../components/PrintSheet";

/**
 * Annual report under Students.
 *
 * The list only loads names. Opening one student loads that child's report.
 * Download is a PDF file. Print uses the same pages on screen.
 */

function saveBlob(res, fallbackName) {
  const cd = res.headers?.["content-disposition"] || "";
  const m = /filename="?([^";]+)"?/i.exec(cd);
  const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = m ? m[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function Empty({ children }) {
  return <p className="text-sm italic text-[#5A7A7E]">{children}</p>;
}

function Section({ n, title, children }) {
  return (
    <section className="mb-8 break-inside-avoid">
      <h2 className="text-base font-bold text-[#0D5C63] border-b-2 border-[#C9A227] pb-1 mb-3">{n}. {title}</h2>
      {children}
    </section>
  );
}

function ReportBody({ report }) {
  const s = report.student;
  const obs = report.observations;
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
          <div>Father's name: {s.father_name || "—"}</div>
          <div>Student code: {s.code || "—"} · Class: {s.class || "—"}</div>
          <div>Date of birth: {s.date_of_birth || "—"}{s.grade ? ` · ${s.grade}` : ""}{s.term ? ` · ${s.term}` : ""}</div>
        </div>
      </div>

      <Section n="1" title="Overview">
        <p>{report.summary}</p>
        <p className="mt-2 text-[#5A7A7E]">The order of this report is fixed: profile, observations, family contact, cards, exams, science projects, memorisation, Best of the Week, and the gallery. Empty sections stay in place.</p>
      </Section>

      <Section n="2" title="Profile and interview">
        {Object.keys(report.profile.personal).length === 0 && Object.keys(report.profile.interview).length === 0 && (
          <Empty>No profile answers have been recorded yet.</Empty>
        )}
        {Object.entries(report.profile.personal).map(([label, text]) => (
          <p key={label} className="mb-2"><strong>{label}.</strong> {text}</p>
        ))}
        {Object.entries(report.profile.interview).map(([label, text]) => (
          <p key={label} className="mb-2"><strong>{label}.</strong> {text}</p>
        ))}
      </Section>

      <Section n="3" title="Observations">
        <table className="w-full text-xs border border-[#D0E0E0] mb-3">
          <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr><th className="p-2 text-left">Kind</th><th className="p-2 text-left">Number</th></tr></thead>
          <tbody>
            {[["Positive", obs.positive], ["Routine", obs.routine], ["Concern", obs.concern], ["Urgent", obs.urgent]].map(([k, n]) => (
              <tr key={k} className="border-t border-[#D0E0E0]"><td className="p-2">{k}</td><td className="p-2">{n}</td></tr>
            ))}
          </tbody>
        </table>
        {obs.total > obs.shown && <p className="text-xs text-[#5A7A7E] mb-2">Showing the latest {obs.shown} of {obs.total}.</p>}
        {obs.rows.length === 0 && <Empty>No observations have been recorded yet.</Empty>}
        {obs.rows.map((row, i) => (
          <div key={i} className="mb-3 pb-2 border-b border-[#F4F8F8]">
            <div className="font-semibold">{row.date || "Undated"} · {row.category || "note"}{row.dimension ? ` · ${row.dimension}` : ""}{row.subject ? ` · ${row.subject}` : ""}</div>
            <div>{row.description}</div>
            {row.recommendation && <div className="text-[#5A7A7E]">Recommendation: {row.recommendation}</div>}
          </div>
        ))}
      </Section>

      <Section n="4" title="Contact with parents">
        <p className="mb-2">{report.contacts.total} contact{report.contacts.total === 1 ? "" : "s"} on record.</p>
        {report.contacts.rows.length === 0 && <Empty>No parent contact has been recorded yet.</Empty>}
        {report.contacts.rows.map((row, i) => (
          <div key={i} className="mb-3 pb-2 border-b border-[#F4F8F8]">
            <div className="font-semibold">{row.date || "Undated"} · {(row.method || "contact").replaceAll("_", " ")}{row.person ? ` · ${row.person}` : ""}</div>
            {row.subject && <div className="font-semibold">{row.subject}</div>}
            {row.message && <div>{row.message}</div>}
            {row.response && <div className="text-[#5A7A7E]">Parent's response: {row.response}</div>}
          </div>
        ))}
      </Section>

      <Section n="5" title="Recognition cards">
        <p className="mb-2">{report.cards.total} cards: {report.cards.best} of merit, {report.cards.bad} of concern.</p>
        {report.cards.rows.length === 0 ? <Empty>No cards have been issued yet.</Empty> : (
          <table className="w-full text-xs border border-[#D0E0E0]">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr><th className="p-2 text-left">Date</th><th className="p-2 text-left">Track</th><th className="p-2 text-left">Colour</th><th className="p-2 text-left">Reason</th></tr></thead>
            <tbody>
              {report.cards.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]">
                  <td className="p-2">{row.date || "—"}</td>
                  <td className="p-2">{row.track || "—"}</td>
                  <td className="p-2">{row.color || "—"}</td>
                  <td className="p-2">{row.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section n="6" title="Exam scores">
        <p className="mb-2">Term exams: midterm out of 40, final out of 60. A subject passes at a total of 40.</p>
        {report.exams.rows.length === 0 ? <Empty>No term exam scores have been entered yet.</Empty> : (
          <table className="w-full text-xs border border-[#D0E0E0] mb-4">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr>
              {["Subject", "Midterm", "Final", "Total", "Result", "Re-exam"].map((h) => <th key={h} className="p-2 text-left">{h}</th>)}
            </tr></thead>
            <tbody>
              {report.exams.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]">
                  <td className="p-2">{row.subject}</td>
                  <td className="p-2">{row.midterm ?? "—"}</td>
                  <td className="p-2">{row.final ?? "—"}</td>
                  <td className="p-2">{row.total ?? "—"}</td>
                  <td className="p-2">{row.passed == null ? "Incomplete" : row.passed ? "Passed" : "Not passed"}</td>
                  <td className="p-2">{row.reexam ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="font-semibold mb-2">Monthly exams</p>
        {report.monthly.rows.length === 0 ? <Empty>No monthly exam scores have been entered yet.</Empty> : (
          <table className="w-full text-xs border border-[#D0E0E0]">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr>
              {["Date", "Exam", "Subject", "Score"].map((h) => <th key={h} className="p-2 text-left">{h}</th>)}
            </tr></thead>
            <tbody>
              {report.monthly.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]">
                  <td className="p-2">{row.date || "—"}</td>
                  <td className="p-2">{row.title}</td>
                  <td className="p-2">{row.subject || "—"}</td>
                  <td className="p-2">{row.score ?? "—"}{row.max ? ` / ${row.max}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section n="7" title="Science projects">
        {report.projects.rows.length === 0 && <Empty>No science project has been recorded yet.</Empty>}
        {report.projects.rows.map((row, i) => (
          <div key={i} className="mb-3">
            <div className="font-semibold">{row.title || "Project"} · {row.date || "Undated"} · {row.status === "commended" ? "Commended" : "Participated"}</div>
            {row.description && <div>{row.description}</div>}
          </div>
        ))}
      </Section>

      <Section n="8" title="Memorisation">
        <p className="mb-2">{report.memorization.memorized} item{report.memorization.memorized === 1 ? "" : "s"} marked memorised.{report.memorization.score != null ? ` Activity score: ${report.memorization.score} out of 10.` : ""}</p>
        {report.memorization.notes && <p className="mb-2">{report.memorization.notes}</p>}
        {report.memorization.rows.length === 0 ? <Empty>No memorised items have been recorded yet.</Empty> : (
          <table className="w-full text-xs border border-[#D0E0E0]">
            <thead className="bg-[#F4F8F8] text-[#0D5C63]"><tr><th className="p-2 text-left">Item</th><th className="p-2 text-left">Memorised on</th></tr></thead>
            <tbody>
              {report.memorization.rows.map((row, i) => (
                <tr key={i} className="border-t border-[#D0E0E0]"><td className="p-2">{row.name}</td><td className="p-2">{row.date || "—"}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section n="9" title="Best of the Week">
        <p className="mb-2">{report.awards.total} week{report.awards.total === 1 ? "" : "s"} selected.</p>
        {report.awards.rows.length === 0 && <Empty>This student has not been selected as Best of the Week yet.</Empty>}
        {report.awards.rows.map((row, i) => (
          <div key={i} className="mb-3">
            <div className="font-semibold">{row.topic || "Weekly topic"}{row.from ? ` · ${row.from} – ${row.to || ""}` : ""}{row.dimension ? ` · ${row.dimension}` : ""}{row.nominations ? ` · ${row.nominations} nominations` : ""}</div>
            {row.citation && <div>{row.citation}</div>}
          </div>
        ))}
      </Section>

      <Section n="10" title="Gallery">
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
    </div>
  );
}

export default function AnnualReports() {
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
      const res = await get(`/student-management/annual-reports/${id}`, { cache: false });
      setReport(res.data?.data || null);
    } catch (err) {
      Swal.fire("Could not open the report", err.response?.data?.message || "Please try again.", "error");
    } finally {
      setOpening(false);
    }
  }

  async function downloadPdf() {
    if (!report) return;
    setDownloading(true);
    try {
      const res = await get(`/student-management/annual-reports/${report.student.id}/pdf`, { responseType: "blob", cache: false, timeout: 0 });
      saveBlob(res, `annual-report-${report.student.id}.pdf`);
    } catch {
      Swal.fire("Download failed", "The PDF could not be created.", "error");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="p-4 md:p-6">
      <div className="mb-4">
        <h1 className="text-xl font-bold text-[#0A3A3E]">Annual Report</h1>
        <p className="text-sm text-[#5A7A7E]">One fixed report for each student, from the records already in the system. The list stays light. The full report loads when you open a name.</p>
      </div>

      {!report && (
        <>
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
          </div>

          {loading || opening ? (
            <p className="text-sm text-[#5A7A7E]">{opening ? "Opening the report…" : "Loading students…"}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-[#5A7A7E]">No students match this filter.</p>
          ) : (
            <div className="bg-white border border-[#D0E0E0] rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[#F4F8F8] text-[#0D5C63] text-left text-xs">
                  <tr>
                    <th className="p-3">Student</th>
                    <th className="p-3">Father's name</th>
                    <th className="p-3">Class</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-[#D0E0E0]">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          {row.photo_url ? <img src={row.photo_url} alt="" className="w-8 h-8 rounded-full object-cover" /> : <span className="w-8 h-8 rounded-full bg-[#F4F8F8]" />}
                          <span>
                            <span className="font-semibold block">{row.name}</span>
                            <span className="text-[11px] text-[#5A7A7E]">{row.code}</span>
                          </span>
                        </div>
                      </td>
                      <td className="p-3">{row.father_name || "—"}</td>
                      <td className="p-3">{row.class || "—"}</td>
                      <td className="p-3 text-right">
                        <button onClick={() => openStudent(row.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold text-white" style={{ background: "#0D5C63" }}>
                          Open report
                        </button>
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

      {report && (
        <div>
          <div className="flex flex-wrap gap-2 mb-4">
            <button onClick={() => setReport(null)} className="px-3 py-2 rounded-xl text-xs font-semibold border border-[#D0E0E0]">Back to list</button>
            <button onClick={() => setPrinting(true)} className="px-3 py-2 rounded-xl text-xs font-bold text-white" style={{ background: "#0D5C63" }}>Print</button>
            <button onClick={downloadPdf} disabled={downloading} className="px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60" style={{ background: "#C9A227" }}>
              {downloading ? "Downloading…" : "Download PDF"}
            </button>
          </div>
          <div className="bg-white border border-[#D0E0E0] rounded-2xl p-6 md:p-10">
            <ReportBody report={report} />
          </div>
        </div>
      )}

      <PrintSheet open={printing} onClose={() => setPrinting(false)} title="Annual Report" orientation="portrait">
        {report && <ReportBody report={report} />}
      </PrintSheet>
    </div>
  );
}
