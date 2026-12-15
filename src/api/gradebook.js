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
