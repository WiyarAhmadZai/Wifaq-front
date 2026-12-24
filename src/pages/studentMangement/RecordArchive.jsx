import { useEffect, useState } from "react";
import { del, get, post } from "../../api/axios";
import { useAuth } from "../../admin/context/AuthContext";
import Swal from "sweetalert2";

const TYPES = [
  ["annual_report", "Annual report"],
  ["midyear_report", "Mid-year report"],
  ["monthly_report", "Monthly report"],
  ["report_card", "Report card"],
  ["complete_pdf", "Complete PDF"],
  ["4d_evaluation", "4D development"],
  ["transcript", "Transcript"],
  ["other", "Other"],
];

const YEARS = ["1404-1405", "1405-1406", "1403-1404"];

function saveBlob(res, fallbackName) {
  const cd = res.headers?.["content-disposition"] || "";
  const m = /filename="?([^";]+)"?/i.exec(cd);
  const named = m ? m[1] : fallbackName;
  const url = URL.createObjectURL(new Blob([res.data], { type: res.data?.type || "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = named;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function RecordArchive() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission("annual-reports.manage");
  const canDownload = hasPermission("annual-reports.download") || canManage;
  const [year, setYear] = useState("1405-1406");
  const [type, setType] = useState("annual_report");
  const [queueOnly, setQueueOnly] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [studentCode, setStudentCode] = useState("");
  const [singleFile, setSingleFile] = useState(null);
  const [notes, setNotes] = useState("");
  const [dims, setDims] = useState({ intellectual: "", personal: "", social: "", practical: "" });

  function load() {
    setLoading(true);
    const params = { per_page: 80 };
    if (year) params.academic_year = year;
    if (type) params.record_type = type;
    if (queueOnly) params.queue = 1;
    get("/student-management/annual-reports/records", { params, cache: false })
      .then((res) => setRows(res.data?.data || []))
      .catch(() => Swal.fire("Could not load records", "Check that the record archive tables exist, then try again.", "error"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [year, type, queueOnly]);

  async function uploadBulk(fileList) {
    if (!fileList?.length) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("academic_year", year);
      form.append("record_type", type);
      Array.from(fileList).forEach((file) => form.append("files[]", file));
      const res = await post("/student-management/annual-reports/records/bulk", form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 180000,
      });
      const data = res.data?.data || {};
      Swal.fire(
        "Upload finished",
        `${data.matched || 0} attached to a student. ${data.queued || 0} waiting for review.${(data.skipped || []).length ? ` Skipped: ${data.skipped.join(", ")}` : ""}`,
        "success"
      );
      load();
    } catch (err) {
      Swal.fire("Upload failed", err.response?.data?.message || "The files could not be stored.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function uploadOne() {
    if (!studentCode.trim() || !singleFile) {
      Swal.fire("Missing details", "Enter the student code and choose a file.", "warning");
      return;
    }
    setBusy(true);
    try {
      const list = await get("/student-management/annual-reports", {
        params: { search: studentCode.trim(), per_page: 10 },
        cache: false,
      });
      const students = list.data?.data || [];
      const code = studentCode.trim();
      const match = students.find((row) => String(row.student_id || "") === code) || (students.length === 1 ? students[0] : null);
      if (!match) {
        Swal.fire("Student not found", "Use the student code, or a name that matches only one student.", "warning");
        return;
      }
      const form = new FormData();
      form.append("student_id", match.id);
      form.append("academic_year", year);
      form.append("record_type", type);
      form.append("file", singleFile);
      if (notes.trim()) form.append("notes", notes.trim());
      Object.entries(dims).forEach(([key, value]) => {
        if (value.trim()) form.append(key, value.trim());
      });
      await post("/student-management/annual-reports/records", form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      });
      setSingleFile(null);
      setNotes("");
      Swal.fire("Saved", "The file is stored as a new version. Earlier files stay.", "success");
      load();
    } catch (err) {
      Swal.fire("Save failed", err.response?.data?.message || "The file could not be stored.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function downloadFile(row) {
    try {
      const res = await get(`/student-management/annual-reports/records/${row.id}/file`, { responseType: "blob", cache: false });
      saveBlob(res, row.original_name);
    } catch {
      Swal.fire("Download failed", "The file could not be opened.", "error");
    }
  }

  async function downloadZip(row) {
    if (!row.student_id) return;
    try {
      const res = await get(`/student-management/annual-reports/${row.student_id}/records/zip`, {
        params: year ? { academic_year: year } : {},
        responseType: "blob",
        cache: false,
      });
      saveBlob(res, `student-records-${row.student_code || row.student_id}.zip`);
    } catch (err) {
      Swal.fire("ZIP failed", err.response?.data?.message || "The archive could not be packed.", "error");
    }
  }

  async function matchRow(row) {
    const result = await Swal.fire({
      title: "Attach to a student",
      input: "text",
      inputPlaceholder: "Student code",
      showCancelButton: true,
      confirmButtonText: "Attach",
    });
    if (!result.isConfirmed || !result.value) return;
    try {
      await post(`/student-management/annual-reports/records/${row.id}/match`, { student_code: result.value.trim() });
      load();
    } catch (err) {
      Swal.fire("Not attached", err.response?.data?.message || "No student has that code.", "error");
    }
  }

  async function act(row, action) {
    try {
      if (action === "remove") {
        const ok = await Swal.fire({ title: "Remove this draft?", showCancelButton: true, confirmButtonText: "Remove" });
        if (!ok.isConfirmed) return;
        await del(`/student-management/annual-reports/records/${row.id}`);
      } else {
        await post(`/student-management/annual-reports/records/${row.id}/${action}`);
      }
      load();
    } catch (err) {
      Swal.fire("Could not update", err.response?.data?.message || "Please try again.", "error");
    }
  }

  return (
    <div>
      <p className="text-sm text-[#5A7A7E] mb-4">
        Store last year and this year files on each student: annual, mid-year, monthly, a complete PDF, or a report card.
        Name each file with the student code, or with a full name that matches only one student. Unmatched files wait in the review list.
        A new upload becomes the next version. A locked file is not replaced.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        <select value={year} onChange={(e) => setYear(e.target.value)} className="px-3 py-2 text-sm border border-[#D0E0E0] rounded-xl">
          {YEARS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} className="px-3 py-2 text-sm border border-[#D0E0E0] rounded-xl">
          {TYPES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-xs text-[#052528]">
          <input type="checkbox" checked={queueOnly} onChange={(e) => setQueueOnly(e.target.checked)} />
          Review queue only
        </label>
      </div>

      {canManage && (
        <div className="grid md:grid-cols-2 gap-3 mb-4">
          <div className="bg-white border border-[#D0E0E0] rounded-2xl p-4">
            <div className="text-sm font-bold text-[#0D5C63] mb-2">Bulk upload</div>
            <p className="text-xs text-[#5A7A7E] mb-2">PDF, scan, or a ZIP. The year and type above apply to every file in this batch.</p>
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp,.zip,application/pdf,application/zip"
              disabled={busy}
              onChange={(e) => uploadBulk(e.target.files)}
              className="text-xs"
            />
          </div>
          <div className="bg-white border border-[#D0E0E0] rounded-2xl p-4">
            <div className="text-sm font-bold text-[#0D5C63] mb-2">One student</div>
            <input
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder="Student code"
              className="px-3 py-2 text-sm border border-[#D0E0E0] rounded-xl w-full mb-2"
            />
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setSingleFile(e.target.files?.[0] || null)} className="text-xs mb-2" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note (optional)" className="px-3 py-2 text-sm border border-[#D0E0E0] rounded-xl w-full mb-2" />
            <div className="grid grid-cols-2 gap-2 mb-2">
              {["intellectual", "personal", "social", "practical"].map((key) => (
                <input
                  key={key}
                  value={dims[key]}
                  onChange={(e) => setDims({ ...dims, [key]: e.target.value })}
                  placeholder={key}
                  className="px-2 py-1.5 text-xs border border-[#D0E0E0] rounded-lg"
                />
              ))}
            </div>
            <button type="button" onClick={uploadOne} disabled={busy} className="px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60" style={{ background: "#0D5C63" }}>
              Save new version
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#5A7A7E]">Loading records…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-[#5A7A7E]">No files for this year and type yet.</p>
      ) : (
        <div className="bg-white border border-[#D0E0E0] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-[#F4F8F8] text-[#0D5C63] text-left text-xs">
              <tr>
                <th className="p-3">Student</th>
                <th className="p-3">File</th>
                <th className="p-3">Year</th>
                <th className="p-3">Version</th>
                <th className="p-3">Status</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-[#D0E0E0]">
                  <td className="p-3">
                    {row.student_name || <span className="text-[#C9A227]">Unmatched · {row.match_hint || row.original_name}</span>}
                    {row.student_code ? <div className="text-xs text-[#5A7A7E]">{row.student_code}</div> : null}
                  </td>
                  <td className="p-3">{row.original_name}<div className="text-xs text-[#5A7A7E]">{row.record_type_label}</div></td>
                  <td className="p-3">{row.academic_year}</td>
                  <td className="p-3">v{row.version}</td>
                  <td className="p-3">{row.status}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      {canDownload && (
                        <button type="button" onClick={() => downloadFile(row)} className="px-2 py-1 rounded-lg text-xs font-bold text-[#0D5C63] border border-[#0D5C63]">Open</button>
                      )}
                      {canDownload && row.student_id && (
                        <button type="button" onClick={() => downloadZip(row)} className="px-2 py-1 rounded-lg text-xs font-bold text-[#0D5C63] border border-[#0D5C63]">Student ZIP</button>
                      )}
                      {canManage && !row.student_id && (
                        <button type="button" onClick={() => matchRow(row)} className="px-2 py-1 rounded-lg text-xs font-bold text-white" style={{ background: "#C9A227" }}>Match</button>
                      )}
                      {canManage && row.student_id && row.status !== "locked" && (
                        <>
                          <button type="button" onClick={() => act(row, "verify")} className="px-2 py-1 rounded-lg text-xs font-bold text-white" style={{ background: "#0D5C63" }}>Verify</button>
                          <button type="button" onClick={() => act(row, "lock")} className="px-2 py-1 rounded-lg text-xs font-bold text-white" style={{ background: "#0A3A3E" }}>Lock</button>
                          <button type="button" onClick={() => act(row, "remove")} className="px-2 py-1 rounded-lg text-xs font-bold text-[#8A3B3B] border border-[#8A3B3B]">Remove</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
