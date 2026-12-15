import { get, post, put } from "./axios";

// Gradebook + Homework module — mirrors /api/gradebook/*.
// Two flows converge on one marking screen: homework submissions (seeded from
// delivered lesson plans) and standalone assessments. Grades carry a numeric
// score + a required 4D dimension + a required qualitative tag.
const BASE = "/gradebook";

// The 4D spine — same keys/colours as the Lesson Plan module.
export const DIMENSIONS = [
  { key: "intellectual", label: "Intellectual", color: "#14919B" },
  { key: "character", label: "Character", color: "#C9A227" },
  { key: "social", label: "Social", color: "#C2607A" },
  { key: "practical", label: "Practical", color: "#2E7D5B" },
];

export const ASSESSMENT_TYPES = [
  { value: "homework", label: "Homework" },
  { value: "short_quiz", label: "Short quiz" },
  { value: "monthly_exam", label: "Monthly exam" },
  { value: "term_exam", label: "Term exam" },
  { value: "project", label: "Project" },
  { value: "class_activity", label: "Class activity" },
];

// ── Vocabulary ──────────────────────────────────────────────────────────
export const getTags = () => get(`${BASE}/tags`);

// ── Assessments (standalone flow) ───────────────────────────────────────
export const assessmentFormData = () => get(`${BASE}/assessments/form-data`);
export const linkablePlans = (params) => get(`${BASE}/assessments/linkable-plans`, { params });
export const listAssessments = (params = {}) => get(`${BASE}/assessments`, { params });
export const createAssessment = (data) => post(`${BASE}/assessments`, data);
export const getAssessment = (id) => get(`${BASE}/assessments/${id}`);
export const getQuestions = (id) => get(`${BASE}/assessments/${id}/questions`);
export const saveQuestions = (id, data) => put(`${BASE}/assessments/${id}/questions`, data);

// ── Grades (the marking backend) ────────────────────────────────────────
export const saveGrade = (data) => post(`${BASE}/grades`, data);
export const updateGrade = (id, data) => put(`${BASE}/grades/${id}`, data);
export const voidGrade = (id, voided_reason) => post(`${BASE}/grades/${id}/void`, { voided_reason });
export const rewardGrade = (id) => post(`${BASE}/grades/${id}/reward`, {});

// ── Homework review queue ───────────────────────────────────────────────
export const assignHomework = (data) => post(`${BASE}/homework`, data);
export const homeworkQueue = (params = {}) => get(`${BASE}/homework/queue`, { params });
export const homeworkAssignment = (id) => get(`${BASE}/homework/assignment/${id}`);
export const homeworkSubmission = (id) => get(`${BASE}/homework/${id}`);
export const markHomework = (id, data) => post(`${BASE}/homework/${id}/mark`, data);

// ── Gradebook reads ─────────────────────────────────────────────────────
export const classGradebook = (classId, subjectId, params = {}) =>
  get(`${BASE}/class/${classId}/subject/${subjectId}`, { params });
export const studentSubject = (studentId, subjectId, params = {}) =>
  get(`${BASE}/student/${studentId}/subject/${subjectId}`, { params });
export const academicSummary = (studentId, params = {}) =>
  get(`${BASE}/student/${studentId}/academic-summary`, { params });

// ── Term exams (year-defining: midterm /40 + final /60 + re-exam /100) ──
export const TERM_EXAMS = [
  { key: "midterm", label: "Midterm", max: 40 },
  { key: "final", label: "Final term", max: 60 },
  { key: "reexam", label: "Re-exam", max: 100 },
];
export const termExamFormData = () => get(`${BASE}/term-exams/form-data`);
export const termExamSheet = (params) => get(`${BASE}/term-exams/sheet`, { params });
export const saveTermExam = (data) => post(`${BASE}/term-exams/save`, data);

// Independent subject marks and report cards for Chaharnima / Salana.
export const examResultFormData = () => get(`${BASE}/exam-results/form-data`);
export const examResultSheet = (params) => get(`${BASE}/exam-results/sheet`, { params });
export const saveExamResults = (data) => post(`${BASE}/exam-results/save`, data);
export const saveExamResultSettings = (data) => put(`${BASE}/exam-results/settings`, data);
export const examReportCards = (params, config = {}) => get(`${BASE}/exam-results/report-cards`, { params, timeout: 60000, ...config, cache: false });
export const saveReportSubjectOrder = (data) => put(`${BASE}/exam-results/report-cards/subject-order`, data);
function downloadFilename(response, fallback) {
  const header = response.headers?.["content-disposition"] || "";
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf) {
    try { return decodeURIComponent(utf[1].trim().replace(/"/g, "")); } catch { /* use the fallback */ }
  }
  const plain = /filename="([^"]+)"/i.exec(header);
  return plain?.[1] || fallback;
}

export const downloadExamReportPdf = async (params, documentType = "result-sheet", fallbackName = "") => {
  let response;
  try {
    response = await get(`${BASE}/exam-results/report-cards/pdf`, {
      params: { ...params, document_type: documentType },
      responseType: "blob",
      timeout: params.all_classes ? 0 : 300000,
      cache: false,
    });
  } catch (error) {
    const data = error.response?.data;
    if (data && typeof data.text === "function") {
      const text = await data.text();
      let message = "PDF could not be downloaded.";
      try { message = JSON.parse(text).message || message; } catch { /* keep the fallback */ }
      const wrapped = new Error(message);
      wrapped.response = { data: { message } };
      throw wrapped;
    }
    throw error;
  }
  const type = response.data?.type || response.headers?.["content-type"] || "";
  if (String(type).includes("json")) {
    const text = await response.data.text();
    let message = "PDF could not be downloaded.";
    try { message = JSON.parse(text).message || message; } catch { /* keep the fallback */ }
    const error = new Error(message);
    error.response = { data: { message } };
    throw error;
  }
  const fallback = fallbackName || `${documentType}-${params.exam_type}-${params.all_classes ? "all-classes" : params.class_id}.pdf`;
  const buffer = await response.data.arrayBuffer();
  const head = new Uint8Array(buffer.slice(0, 5));
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
  if (!isZip && !isPdf) {
    const error = new Error("The download was not a PDF. Try again.");
    error.response = { data: { message: error.message } };
    throw error;
  }
  const named = downloadFilename(response, fallback);
  const filename = isZip ? named.replace(/\.pdf$/i, ".zip") : named.replace(/\.zip$/i, ".pdf");
  const url = URL.createObjectURL(new Blob([buffer], { type: isZip ? "application/zip" : "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c ^= bytes[i];
    for (let bit = 0; bit < 8; bit += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function buildZip(files) {
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  files.forEach((file) => {
    const name = encoder.encode(String(file.name || "sheet.pdf").replace(/\\/g, "/"));
    const data = file.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true);
    local.set(name, 30);
    parts.push(local, data);
    const cen = new Uint8Array(46 + name.length);
    const cenView = new DataView(cen.buffer);
    cenView.setUint32(0, 0x02014b50, true);
    cenView.setUint16(4, 20, true);
    cenView.setUint16(6, 20, true);
    cenView.setUint32(16, crc, true);
    cenView.setUint32(20, data.length, true);
    cenView.setUint32(24, data.length, true);
    cenView.setUint16(28, name.length, true);
    cenView.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + data.length;
  });
  const centralStart = offset;
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, centralStart, true);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}

async function unzipStored(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const files = [];
  let offset = 0;
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    let size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    if ((flags & 8) && size === 0) {
      const next = bytes.subarray(dataStart).findIndex((_, index, list) => index + 3 < list.length && list[index] === 0x50 && list[index + 1] === 0x4b);
      size = next >= 0 ? next : bytes.length - dataStart;
    }
    const compressed = bytes.subarray(dataStart, dataStart + size);
    let data = compressed;
    if (method === 8 && typeof DecompressionStream !== "undefined") {
      data = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    } else if (method !== 0) {
      throw new Error("This class file could not be unpacked.");
    }
    if (name && !name.endsWith("/")) files.push({ name: name.split("/").pop(), data });
    offset = dataStart + size;
  }
  return files;
}

async function fetchReportFile(params) {
  let response;
  try {
    response = await get(`${BASE}/exam-results/report-cards/pdf`, {
      params,
      responseType: "blob",
      timeout: 180000,
      cache: false,
    });
  } catch (error) {
    const data = error.response?.data;
    if (data && typeof data.text === "function") {
      const text = await data.text();
      let message = "PDF could not be downloaded.";
      try { message = JSON.parse(text).message || message; } catch { /* keep the fallback */ }
      const wrapped = new Error(message);
      wrapped.response = { data: { message } };
      throw wrapped;
    }
    throw error;
  }
  const buffer = await response.data.arrayBuffer();
  const head = new Uint8Array(buffer.slice(0, 5));
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
  if (!isZip && !isPdf) {
    const error = new Error("PDF could not be downloaded.");
    error.response = { data: { message: error.message } };
    throw error;
  }
  return { buffer, isZip };
}

/** One class at a time, then one zip with a folder for every class. */
export async function downloadAllClassReports({ classes, academicTermId, examType, documentType = "result-sheet", onProgress }) {
  const files = [];
  const used = new Set();
  for (let index = 0; index < classes.length; index += 1) {
    const item = classes[index];
    if (onProgress) onProgress(`${index + 1} / ${classes.length}`);
    const { buffer, isZip } = await fetchReportFile({
      class_id: item.id,
      academic_term_id: academicTermId,
      exam_type: examType,
      document_type: documentType,
      bundle: "class",
    });
    let folder = String(item.label || `class-${item.id}`).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || `class-${item.id}`;
    const base = folder;
    let n = 2;
    while (used.has(folder)) {
      folder = `${base} (${n})`;
      n += 1;
    }
    used.add(folder);
    if (isZip) {
      const inner = await unzipStored(buffer);
      inner.forEach((file) => files.push({ name: `${folder}/${file.name}`, data: file.data }));
    } else {
      files.push({ name: `${folder}/${folder}.pdf`, data: new Uint8Array(buffer) });
    }
  }
  if (!files.length) {
    const error = new Error("PDF could not be downloaded.");
    error.response = { data: { message: error.message } };
    throw error;
  }
  const type = examType === "chaharnima" ? "chaharnima" : "salana";
  saveBlob(buildZip(files), `${documentType}-${type}-all-classes.zip`);
}

// ── Promotion ───────────────────────────────────────────────────────────
export const promotionBoard = (params) => get(`${BASE}/promotion/board`, { params });
export const confirmPromotion = (data) => post(`${BASE}/promotion/confirm`, data);
export const assignPromotion = (data) => post(`${BASE}/promotion/assign`, data);
export const studentAcademicHistory = (studentId) => get(`${BASE}/promotion/student/${studentId}/history`);

// ── Parent-facing (scoped to the parent's own children) ─────────────────
export const parentChildren = () => get(`/parent/gradebook/children`);
export const parentHomework = (params = {}) => get(`/parent/gradebook/homework`, { params });
export const parentHomeworkShow = (id) => get(`/parent/gradebook/homework/${id}`);
export const parentSubmitHomework = (id, formData) =>
  post(`/parent/gradebook/homework/${id}/submit`, formData, { headers: { "Content-Type": "multipart/form-data" } });
export const parentFeed = (params = {}) => get(`/parent/gradebook/feed`, { params });
export const parentPerformance = (params) => get(`/parent/gradebook/performance`, { params });

// ── Admin panels (leadership) ───────────────────────────────────────────
export const crossClassSummary = (params = {}) => get(`${BASE}/admin/cross-class-summary`, { params });
export const homeworkCompliance = () => get(`${BASE}/admin/homework-compliance`);
export const coaching = () => get(`${BASE}/admin/coaching`);

// ── Weekly class test (questions / correct → %, 13 weeks) ──────────────────
export const weeklyFormData = () => get(`${BASE}/weekly/form-data`);
export const weeklySheet = (params) => get(`${BASE}/weekly/sheet`, { params });
export const saveWeekly = (data) => post(`${BASE}/weekly/save`, data);
