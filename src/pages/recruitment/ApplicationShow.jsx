import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import useSmartBack from "../../hooks/useSmartBack";
import { get, put, post, del, peekCache } from "../../api/axios";
import Swal from "sweetalert2";
import { API_BASE_URL } from "../../api/axios";
import { useResourcePermissions } from "../../admin/utils/useResourcePermissions";
import { useAuth } from "../../admin/context/AuthContext";

import { fmtDate, fmtDateTime } from "../../utils/formErrors";

import { DateField } from "../../components/hr/HrUI";
import OnboardingWelcomeModal from "../../components/OnboardingWelcomeModal";
import { APPLICANT_EMAIL_TEMPLATES, applicantEmailFromTemplate, blankApplicantEmail } from "./applicantEmailTemplates";

/**
 * Turn whatever an applicant typed into a social box into an openable URL.
 *
 * They rarely paste a full link — the real data in the table looks like
 * `ahmad.sadat.edu`, a Facebook username. Wrapping that in an <a href> as-is
 * produces a relative link that resolves against our own domain and 404s, so
 * the value has to be classified first:
 *
 *   1. already absolute (http/https)      → use unchanged
 *   2. a bare link (www. or the platform's
 *      own domain)                        → prefix https://
 *   3. anything else                      → treat as a handle and hang it off
 *                                           the platform's profile base
 *
 * Returns null when there is nothing usable, so the caller renders plain text
 * rather than a link that goes nowhere.
 */
const SOCIAL_BASES = {
  Facebook:    { base: "https://facebook.com/",  hosts: ["facebook.com", "fb.com", "fb.me", "m.facebook.com"] },
  Instagram:   { base: "https://instagram.com/", hosts: ["instagram.com", "instagr.am"] },
  "Twitter/X": { base: "https://x.com/",         hosts: ["x.com", "twitter.com", "mobile.twitter.com"] },
  YouTube:     { base: "https://youtube.com/",   hosts: ["youtube.com", "youtu.be", "m.youtube.com"] },
};

function socialUrl(platform, raw) {
  const value = String(raw ?? "").trim();
  if (!value) return null;

  const cfg = SOCIAL_BASES[platform];
  if (!cfg) return null;

  // 1. Already a full URL.
  if (/^https?:\/\//i.test(value)) return value;

  // 2. Looks like a link the user typed without the scheme.
  const lower = value.toLowerCase();
  if (lower.startsWith("www.") || cfg.hosts.some((h) => lower.startsWith(h) || lower.startsWith("m." + h))) {
    return "https://" + value.replace(/^\/+/, "");
  }

  // 3. A handle. Strip a leading @ or slash; YouTube handles carry the @ in
  //    the path, the others do not.
  const handle = value.replace(/^[@/]+/, "");
  if (!handle) return null;
  return cfg.base + (platform === "YouTube" ? "@" + handle : handle);
}

const STEP_BAR_COLORS = {
  blue: "bg-blue-300",
  teal: "bg-teal-300",
  cyan: "bg-cyan-300",
  emerald: "bg-emerald-300",
};

const STEPS = [
  { key: "received", label: "Received", desc: "Application received", color: "blue", icon: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" },
  { key: "screening", label: "Screening", desc: "Under review", color: "teal", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" },
  { key: "shortlisted", label: "Shortlisted", desc: "Candidate selected", color: "teal", icon: "M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" },
  { key: "interview", label: "Interview", desc: "Interview stage", color: "cyan", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" },
  { key: "offer", label: "Offer", desc: "Job offer sent", color: "teal", icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" },
  { key: "hired", label: "Hired", desc: "Successfully hired", color: "emerald", icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
];

const COLOR_STYLES = {
  blue: { bg: "bg-blue-50", border: "border-blue-200", text: "text-blue-700", icon: "bg-blue-100 text-blue-600", btn: "bg-blue-600 hover:bg-blue-700", light: "bg-blue-100 text-blue-700" },
  teal: { bg: "bg-teal-50", border: "border-teal-200", text: "text-teal-700", icon: "bg-teal-100 text-teal-600", btn: "bg-teal-600 hover:bg-teal-700", light: "bg-teal-100 text-teal-700" },
  cyan: { bg: "bg-cyan-50", border: "border-cyan-200", text: "text-cyan-700", icon: "bg-cyan-100 text-cyan-600", btn: "bg-cyan-600 hover:bg-cyan-700", light: "bg-cyan-100 text-cyan-700" },
  indigo: { bg: "bg-teal-50", border: "border-teal-200", text: "text-teal-700", icon: "bg-teal-100 text-teal-600", btn: "bg-teal-600 hover:bg-teal-700", light: "bg-teal-100 text-teal-700" },
  emerald: { bg: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700", icon: "bg-emerald-100 text-emerald-600", btn: "bg-emerald-600 hover:bg-emerald-700", light: "bg-emerald-100 text-emerald-700" },
  gray: { bg: "bg-gray-50", border: "border-gray-200", text: "text-gray-700", icon: "bg-gray-100 text-gray-600", btn: "bg-gray-600 hover:bg-gray-700", light: "bg-gray-100 text-gray-700" },
};

const DOCUMENT_TYPES = {
  cv_resume: { label: "CV/Resume", icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z", color: "blue" },
  identity_document: { label: "Identity Document", icon: "M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2", color: "teal" },
  educational_document: { label: "Educational Document", icon: "M12 14l9-5-9-5-9 5 9 5z", color: "teal" },
  work_samples: { label: "Work Samples", icon: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z", color: "cyan" },
  voice_introduction: { label: "Voice Introduction", icon: "M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0M12 18v3m-3 0h6", color: "emerald" },
};

const SCREENING_CHECKLIST = [
  { id: "cv_reviewed", label: "CV/Resume reviewed and verified", docType: "cv_resume" },
  { id: "identity_verified", label: "Identity document verified", docType: "identity_document" },
  { id: "education_verified", label: "Educational documents verified", docType: "educational_document" },
  { id: "work_samples_reviewed", label: "Work samples/portfolio reviewed", docType: "work_samples" },
  { id: "qualifications_match", label: "Qualifications match job requirements" },
  { id: "experience_relevant", label: "Work experience is relevant to role" },
];

/* 1–5 star control. Read-only when `onChange` is omitted, which is how other
 * reviewers' ratings are rendered in the feedback list. */
const StarRating = ({ value = 0, onChange, size = "w-7 h-7" }) => (
  <div className="flex items-center gap-1">
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        disabled={!onChange}
        onClick={() => onChange?.(n)}
        title={onChange ? `${n} star${n > 1 ? "s" : ""}` : undefined}
        aria-label={`${n} star${n > 1 ? "s" : ""}`}
        className={onChange ? "transition-transform hover:scale-110 cursor-pointer" : "cursor-default"}
      >
        <svg className={`${size} ${n <= value ? "text-amber-400" : "text-gray-200"}`} fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      </button>
    ))}
  </div>
);

const EMPTY_REVIEW = { rating: 0, recommendation: "", comment: "", flagged_to_hr: false };

/* The applicant's picked options, in the words the form showed them. */
const HOW_HEARD_TEXT = { social_media: "Social media", friend: "Friend or acquaintance", job_ad: "Job advertisement", website: "Wifaq website", other: "Other" };
const howHeardText = (v) => (v ? HOW_HEARD_TEXT[v] || v : "");
const SCENARIO_TEXT = { a: "Take firm disciplinary action to keep order in the class", b: "Try to understand the root cause of the student’s behaviour", c: "Involve the parents or guardians to address the issue", d: "Change my teaching approach to connect better with the student" };
const scenarioText = (v) => (v ? SCENARIO_TEXT[v] || v : "");

/* One labelled value; an empty answer says so instead of vanishing. */
function AnswerRow({ label, value, wide = false, plain = false }) {
  const empty = value == null || value === "" || (Array.isArray(value) && value.length === 0);
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <p className="text-xs text-gray-500 font-semibold mb-1">{label}</p>
      <div className={plain ? "" : "p-3 bg-gray-50 rounded-xl"}>
        {empty
          ? <p className="text-sm text-gray-400 italic">Not answered</p>
          : <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line break-words" dir="auto" data-no-i18n>{value}</p>}
      </div>
    </div>
  );
}

/* A titled block of the application, numbered like the form's steps. */
function AnswerBlock({ n, title, children }) {
  return (
    <section className="rounded-xl border border-gray-200 overflow-hidden">
      <h3 className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-sm font-bold text-gray-800 flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-teal-600 text-white text-[11px] flex items-center justify-center" data-no-i18n>{n}</span>
        <span>{title}</span>
      </h3>
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
    </section>
  );
}

/**
 * The whole application exactly as the applicant submitted it — every step of
 * the public form, every answer — so the first review step needs nothing else.
 */
function SubmittedApplication({ data, formatDate }) {
  const gender = data.gender === "male" ? "Male" : data.gender === "female" ? "Female" : "";
  const exps = data.work_experiences || data.workExperiences || [];
  const skills = (data.unique_skill || []).filter(Boolean);
  let n = 0;
  return (
    <div className="space-y-4">
      <AnswerBlock n={++n} title="About You">
        <AnswerRow plain label="Full Name" value={data.full_name} />
        <AnswerRow plain label="Contact Number" value={data.contact_number} />
        <AnswerRow plain label="Email" value={data.email} />
        <AnswerRow plain label="Tazkira Number" value={data.national_id} />
        <AnswerRow plain label="Date of Birth" value={data.date_of_birth ? formatDate(data.date_of_birth) : ""} />
        <div>
          <p className="text-xs text-gray-500 font-semibold mb-1">Gender</p>
          {gender ? <p className="text-sm text-gray-800">{gender}</p> : <p className="text-sm text-gray-400 italic">Not answered</p>}
        </div>
        <AnswerRow plain label="Native Language" value={data.native_language} />
        <AnswerRow plain label="Place of Origin" value={data.place_of_origin} />
        <AnswerRow plain label="Current Address" value={data.current_address} wide />
        <AnswerRow label="Introduction" value={data.introduction} wide />
      </AnswerBlock>

      <AnswerBlock n={++n} title="Social Media">
        {[["Facebook", data.facebook], ["Instagram", data.instagram], ["Twitter/X", data.twitter_x], ["YouTube", data.youtube]].map(([label, v]) => {
          const href = socialUrl(label, v);
          return (
            <div key={label}>
              <p className="text-xs text-gray-500 font-semibold mb-1">{label}</p>
              {href
                ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline break-all" data-no-i18n>{v}</a>
                : v ? <p className="text-sm text-gray-800 break-all" data-no-i18n>{v}</p> : <p className="text-sm text-gray-400 italic">Not answered</p>}
            </div>
          );
        })}
      </AnswerBlock>

      <AnswerBlock n={++n} title="Motivation">
        <AnswerRow label="Motivation for This Role" value={data.motivation} wide />
        <div className="sm:col-span-2">
          <p className="text-xs text-gray-500 font-semibold mb-1">Unique Skills</p>
          {skills.length
            ? <div className="flex flex-wrap gap-2">{skills.map((sk, i) => <span key={i} className="px-3 py-1 bg-teal-100 text-teal-700 rounded-full text-sm" dir="auto" data-no-i18n>{sk}</span>)}</div>
            : <p className="text-sm text-gray-400 italic">Not answered</p>}
        </div>
      </AnswerBlock>

      <AnswerBlock n={++n} title="Education">
        <AnswerRow plain label="Education Level" value={data.education_level ? data.education_level.replace(/_/g, " ") : ""} />
        <AnswerRow plain label="Field of Study" value={data.field_of_study} />
        <AnswerRow plain label="Institution Name" value={data.institution_name} />
        <div>
          <p className="text-xs text-gray-500 font-semibold mb-1">Total Experience</p>
          <p className="text-sm text-gray-800"><span data-no-i18n>{data.total_experience_years || 0}</span> <span>years</span></p>
        </div>
      </AnswerBlock>

      <AnswerBlock n={++n} title="Work Experience">
        <div className="sm:col-span-2 space-y-3">
          {exps.length ? exps.map((exp, i) => (
            <div key={i} className="p-3 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex justify-between items-start gap-2 mb-1">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-800" dir="auto" data-no-i18n>{exp.job_title || "—"}</p>
                  <p className="text-sm text-gray-600" dir="auto" data-no-i18n>{exp.company_name || "—"}</p>
                </div>
                {exp.duration && <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded shrink-0" dir="auto" data-no-i18n>{exp.duration}</span>}
              </div>
              {exp.responsibilities && <p className="text-sm text-gray-700 whitespace-pre-line break-words" dir="auto" data-no-i18n>{exp.responsibilities}</p>}
            </div>
          )) : <p className="text-sm text-gray-400 italic">No work experience provided</p>}
        </div>
      </AnswerBlock>

      <AnswerBlock n={++n} title="About Wifaq">
        <AnswerRow label="Your key talents and skills" value={data.key_skills} wide />
        <div>
          <p className="text-xs text-gray-500 font-semibold mb-1">How did you hear about Wifaq?</p>
          {data.how_heard ? <p className="text-sm text-gray-800">{howHeardText(data.how_heard)}</p> : <p className="text-sm text-gray-400 italic">Not answered</p>}
        </div>
        <AnswerRow label="Do you know anyone at Wifaq?" value={data.known_person} />
        <AnswerRow label="What do you know about the Wifaq Educational and Academic Network?" value={data.about_wifaq} wide />
      </AnswerBlock>

      <AnswerBlock n={++n} title="Values & attitude">
        <div className="sm:col-span-2">
          <p className="text-xs text-gray-500 font-semibold mb-1">A student is persistently disruptive in class and shows little interest in learning. What do you do?</p>
          <div className="p-3 bg-gray-50 rounded-xl">
            {data.scenario_answer ? <p className="text-sm text-gray-800">{scenarioText(data.scenario_answer)}</p> : <p className="text-sm text-gray-400 italic">Not answered</p>}
          </div>
        </div>
        <AnswerRow label="How do you define responsibility?" value={data.responsibility_definition} wide />
        <AnswerRow label="Describe a time you went beyond your basic duty" value={data.beyond_duty_example} wide />
      </AnswerBlock>

      <AnswerBlock n={++n} title="Life principles & self-discipline">
        <AnswerRow label="Who or what inspires you most in life?" value={data.inspiration} wide />
        <AnswerRow label="What are your core principles and values?" value={data.life_principles} wide />
        <AnswerRow label="How do you manage your time and daily work?" value={data.time_management} wide />
      </AnswerBlock>

      <AnswerBlock n={++n} title="Vision & awareness">
        <AnswerRow label="What are the two major problems in the world today that you think need to be solved?" value={data.world_problems} wide />
        <AnswerRow label="What is one major problem in Afghanistan that must be solved?" value={data.afghanistan_problem} wide />
        <AnswerRow label="What are the two things you think you can do to bring positive change to the world?" value={data.positive_change} wide />
      </AnswerBlock>

      <AnswerBlock n={++n} title="Additional Comments">
        <AnswerRow label="Additional Comments" value={data.notes} wide />
      </AnswerBlock>
    </div>
  );
}

export default function ApplicationShow() {
  const { id } = useParams();
  const navigate = useNavigate();
  // Back returns to wherever the user came from — the filtered/paginated
  // list, a dashboard, a search hit — not always to the top of the module.
  const goBack = useSmartBack("/recruitment/applications");
  const { canCreate, canUpdate, canDelete } = useResourcePermissions("applications");
  // Reviewer identity comes from the session — never typed in.
  const { user, hasPermission } = useAuth();
  const canEmail = hasPermission(["applications.email", "applications.manage"]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checklist, setChecklist] = useState({});
  const [isUpdating, setIsUpdating] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [viewingDoc, setViewingDoc] = useState(null); // Document being viewed in modal
  const [documents, setDocuments] = useState([]); // Separate state for documents
  /* What WEN already knows about this person: earlier applications, the
   * candidate pools they sit in, and any staff record from a time they worked
   * here. Three records that never used to be connected, so a returning
   * colleague was screened as a stranger. */
  const [history, setHistory] = useState(null);
  const [hrObservations, setHrObservations] = useState("");
  const [savingObservations, setSavingObservations] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState(blankApplicantEmail);
  const [sendingInvite, setSendingInvite] = useState(false);

  // Interview scheduling state for Shortlisted stage
  const [interviewData, setInterviewData] = useState({
    interview_type: "technical",
    interview_date: "",
    interview_time: "",
    location: "",
    notes: "",
  });
  const [isScheduling, setIsScheduling] = useState(false);

  // Interview feedback state for Interview stage
  const [interviewSchedule, setInterviewSchedule] = useState(null);
  const [feedbackData, setFeedbackData] = useState({
    feedback_notes: "",
    rating: 0,
    interview_result: "pending",
  });
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  // Offer state
  const [offerData, setOfferData] = useState({
    salary_amount: "",
    salary_currency: "AFN",
    start_date: "",
    probation_months: "",
    review_every_months: "",
    daily_hours: "",
    additional_terms: "",
    job_responsibilities: "",
  });
  const [existingOffer, setExistingOffer] = useState(null);
  const [isSubmittingOffer, setIsSubmittingOffer] = useState(false);
  // The welcome-message prompt. Opens by itself the moment the candidate is
  // hired, and can be reopened from the hired banner for a re-send.
  const [showWelcomeCompose, setShowWelcomeCompose] = useState(false);
  const [offerMode, setOfferMode] = useState("form"); // "form" | "view"
  const [pendingResponsibilityFile, setPendingResponsibilityFile] = useState(null);

  // Email logs state
  const [emailLogs, setEmailLogs] = useState([]);

  // Candidate pools state
  const [candidatePools, setCandidatePools] = useState([]);
  const [availablePools, setAvailablePools] = useState([]);
  const [showPoolModal, setShowPoolModal] = useState(false);
  const [selectedPoolId, setSelectedPoolId] = useState("");
  const [poolNotes, setPoolNotes] = useState("");

  // Reviewer screening feedback state
  const [reviews, setReviews] = useState([]);
  const [reviewsMeta, setReviewsMeta] = useState(null);
  const [reviewForm, setReviewForm] = useState(EMPTY_REVIEW);
  const [isSavingReview, setIsSavingReview] = useState(false);

  useEffect(() => {
    fetchData();
    fetchDocuments();
    fetchEmailLogs();
    fetchCandidatePools();
    if (data?.status === "interview") {
      fetchInterviewSchedule();
    }
  }, [id]);

  useEffect(() => {
    if (data?.status === "interview") {
      fetchInterviewSchedule();
    }
    if (data?.status === "offer" || data?.status === "hired") {
      fetchOffer();
    }
  }, [data?.status]);

  const fetchData = async () => {
    setLoading(true);
    const __cached = peekCache(`/recruitment/applications/${id}`);
    if (__cached) {
      const appData = __cached?.data || __cached;
      setData(appData);
      setHrObservations(appData?.hr_observations || "");
      if (appData?.documents) {
        setDocuments(appData.documents);
      }
      setLoading(false);
    }
    try {
      const response = await get(`/recruitment/applications/${id}`);
      const appData = response.data?.data || response.data;
      setData(appData);
      setHrObservations(appData?.hr_observations || "");
      setHistory(response.data?.history || null);
      if (appData?.documents) {
        setDocuments(appData.documents);
      }
    } catch (error) {
      Swal.fire("Error", "Failed to load application", "error");
    } finally {
      setLoading(false);
    }
  };

  const saveObservations = async () => {
    setSavingObservations(true);
    try {
      await put(`/recruitment/applications/${id}`, { hr_observations: hrObservations });
      setData((prev) => (prev ? { ...prev, hr_observations: hrObservations } : prev));
      Swal.fire({ icon: "success", title: "Observations saved.", timer: 1400, showConfirmButton: false });
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Could not save observations.", "error");
    } finally {
      setSavingObservations(false);
    }
  };

  const openInvite = (templateKey) => {
    setInviteForm(applicantEmailFromTemplate(templateKey, blankApplicantEmail()));
    setInviteOpen(true);
  };

  const sendInvite = async (event) => {
    event.preventDefault();
    setSendingInvite(true);
    try {
      const response = await post("/recruitment/applications/bulk-email", {
        application_ids: [Number(id)],
        subject: inviteForm.subject.trim(),
        message: inviteForm.message.trim(),
        ask_confirmation: inviteForm.ask_confirmation,
        event_at: inviteForm.event_at || null,
        location: inviteForm.location.trim() || null,
      });
      setInviteOpen(false);
      Swal.fire({ icon: "success", title: response.data?.message || "Email sent.", confirmButtonColor: "#0d9488" });
    } catch (error) {
      Swal.fire("Email not sent", error.response?.data?.message || "Could not send the email.", "error");
    } finally {
      setSendingInvite(false);
    }
  };

  const fetchDocuments = async () => {
    try {
      console.log("Fetching documents for application ID:", id);
      const response = await get(`/recruitment/application-documents/${id}`);
      console.log("Documents response:", response.data);
      const docsData = response.data?.data || response.data || [];
      console.log("Parsed documents:", docsData);
      setDocuments(docsData);
    } catch (error) {
      console.error("Error fetching documents:", error);
    }
  };

  const fetchEmailLogs = async () => {
    try {
      const response = await get(`/email-logs/application/${id}`);
      if (response.data?.success) {
        setEmailLogs(response.data.data || []);
      }
    } catch (error) {
      console.error("Error fetching email logs:", error);
    }
  };

  const fetchCandidatePools = async () => {
    try {
      const res = await get(`/recruitment/applications/${id}/pools`);
      setCandidatePools(res.data?.data || []);
    } catch {}
  };

  /* Reviews are re-fetched when the signed-in user resolves, so "my review"
   * can be identified and pre-loaded into the form. */
  useEffect(() => {
    if (id) fetchReviews();
  }, [id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchReviews = async () => {
    try {
      const res = await get(`/recruitment/applications/${id}/reviews`);
      const list = res.data?.data || [];
      setReviews(list);
      setReviewsMeta(res.data?.meta || null);

      // Pre-load this reviewer's own feedback so saving edits it rather than
      // looking like a blank slate — the API upserts on (application, reviewer).
      const mine = list.find((r) => r.reviewer_id === user?.id);
      setReviewForm(mine
        ? {
            rating: mine.rating || 0,
            recommendation: mine.recommendation || "",
            comment: mine.comment || "",
            flagged_to_hr: !!mine.flagged_to_hr,
          }
        : EMPTY_REVIEW);
    } catch (error) {
      console.error("Error fetching reviews:", error);
    }
  };

  const handleSaveReview = async () => {
    if (!reviewForm.rating) {
      Swal.fire("Rating required", "Please select a rating from 1 to 5 stars.", "error");
      return;
    }
    if (!reviewForm.recommendation) {
      Swal.fire("Recommendation required", "Please choose Recommend or Not Recommend.", "error");
      return;
    }

    setIsSavingReview(true);
    try {
      const res = await post(`/recruitment/applications/${id}/reviews`, reviewForm);
      if (res.data?.success) {
        await fetchReviews();
        Swal.fire({
          title: "Saved!",
          text: res.data.message || "Your review has been saved",
          icon: "success",
          timer: 1800,
          showConfirmButton: false,
        });
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to save your review", "error");
    } finally {
      setIsSavingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    const result = await Swal.fire({
      title: "Delete your review?",
      text: "Your rating, recommendation and comment will be removed.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, Delete",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;

    try {
      await del(`/recruitment/applications/${id}/reviews/${reviewId}`);
      await fetchReviews();
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to delete review", "error");
    }
  };

  const fetchAvailablePools = async () => {
    try {
      const res = await get("/recruitment/candidate-pool/active");
      setAvailablePools(res.data?.data || []);
    } catch (e) {
      console.error("fetchAvailablePools failed", e);
      // Fall back to the full pool list so the modal still works even if
      // the active-only endpoint is unreachable.
      try {
        const res = await get("/recruitment/candidate-pool?per_page=100");
        setAvailablePools(res.data?.data || []);
      } catch (e2) {
        console.error("fetchAvailablePools fallback failed", e2);
        setAvailablePools([]);
      }
    }
  };

  const handleAddToPool = async () => {
    if (!selectedPoolId) return;
    try {
      await post(`/recruitment/applications/${id}/pools`, {
        candidate_pool_id: selectedPoolId,
        notes: poolNotes,
      });
      setShowPoolModal(false);
      setSelectedPoolId("");
      setPoolNotes("");
      fetchCandidatePools();
      Swal.fire({ icon: "success", title: "Added to pool", timer: 1500, showConfirmButton: false });
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to add to pool", "error");
    }
  };

  const handleRemoveFromPool = async (memberId) => {
    const pool = candidatePools.find((p) => p.member_id === memberId);
    if (!pool) return;
    try {
      await del(`/recruitment/candidate-pool/${pool.id}/members/${memberId}`);
      setCandidatePools((prev) => prev.filter((p) => p.member_id !== memberId));
    } catch {}
  };

  const handleStatusChange = async (newStatus) => {
    // Confirmation dialog for reject actions
    if (newStatus === "rejected") {
      const result = await Swal.fire({
        title: "Reject Application?",
        text: `Are you sure you want to reject ${data.full_name}'s application? This action cannot be easily undone.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#dc2626",
        cancelButtonColor: "#6b7280",
        confirmButtonText: "Yes, Reject",
        cancelButtonText: "Cancel",
      });
      if (!result.isConfirmed) return;
    }

    setIsUpdating(true);
    try {
      // Send ONLY the status. Posting the whole record made update() see a
      // work_experiences array and delete/recreate every row on each stage
      // move, churning ids and leaving soft-deleted orphans. Every rule in
      // UpdateApplicationRequest is `sometimes`, so a lone status validates.
      await put(`/recruitment/applications/${id}`, { status: newStatus });
      setData((prev) => ({ ...prev, status: newStatus }));
      Swal.fire({
        title: "Updated!",
        text: `Application moved to "${newStatus}"`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      Swal.fire("Error", "Failed to update status", "error");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleWaitingList = async () => {
    const result = await Swal.fire({
      title: "Move to Waiting List?",
      text: `This will place ${data.full_name} on the priority waiting list and send them a notification email.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#d97706",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, Move to Waiting List",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;

    setIsUpdating(true);
    try {
      await put(`/recruitment/applications/${id}/waiting-list`);
      setData((prev) => ({ ...prev, status: "waiting_list" }));
      Swal.fire({
        title: "Moved to Waiting List!",
        text: "A notification email has been sent to the applicant.",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error) {
      Swal.fire("Error", "Failed to move to waiting list", "error");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleScheduleInterview = async () => {
    // Validate required fields
    if (!interviewData.interview_date || !interviewData.interview_time) {
      Swal.fire("Error", "Please select interview date and time", "error");
      return;
    }

    setIsScheduling(true);
    try {
      const response = await post(`/recruitment/applications/${id}/schedule-interview`, {
        interview_type: interviewData.interview_type,
        interview_date: interviewData.interview_date,
        interview_time: interviewData.interview_time,
        location: interviewData.location,
        notes: interviewData.notes,
        send_email: true,
      });

      if (response.data?.success) {
        setData((prev) => ({ ...prev, status: "interview" }));
        Swal.fire({
          title: "Success!",
          text: "Interview scheduled and email sent to candidate",
          icon: "success",
          timer: 2000,
          showConfirmButton: false,
        });
      } else {
        throw new Error(response.data?.message || "Failed to schedule interview");
      }
    } catch (error) {
      console.error("Schedule interview error:", error);
      console.error("Error response:", error.response);
      console.error("Error data:", error.response?.data);
      Swal.fire("Error", error.response?.data?.message || "Failed to schedule interview", "error");
    } finally {
      setIsScheduling(false);
    }
  };

  const fetchInterviewSchedule = async () => {
    try {
      const response = await get(`/recruitment/applications/${id}/interview-schedule`);
      if (response.data?.success) {
        setInterviewSchedule(response.data.data);
        setFeedbackData({
          feedback_notes: response.data.data.feedback_notes || "",
          rating: response.data.data.rating || 0,
          interview_result: response.data.data.interview_result || "pending",
        });
      }
    } catch (error) {
      console.error("Error fetching interview schedule:", error);
    }
  };

  // ==================== OFFER FUNCTIONS ====================

  const fetchOffer = async () => {
    try {
      const response = await get(`/recruitment/applications/${id}/offer`);
      if (response.data?.success) {
        const offer = response.data.data;
        setExistingOffer(offer);
        setOfferData({
          salary_amount: offer.salary_amount || "",
          salary_currency: offer.salary_currency || "AFN",
          start_date: offer.start_date?.split("T")[0] || "",
          probation_months: offer.probation_months || "",
          review_every_months: offer.review_every_months || "",
          daily_hours: offer.daily_hours || "",
          additional_terms: offer.additional_terms || "",
          job_responsibilities: offer.job_responsibilities || "",
        });
        setOfferMode("view");
      }
    } catch (error) {
      // No offer yet - show form
      setOfferMode("form");
    }
  };

  const handleCreateOffer = async (sendEmail = false) => {
    if (!offerData.salary_amount || !offerData.start_date) {
      Swal.fire("Error", "Please fill in salary and start date", "error");
      return;
    }

    setIsSubmittingOffer(true);
    try {
      // STEP 1: Create the offer first (without sending email yet if there's a file)
      const createResponse = await post(`/recruitment/applications/${id}/offer`, {
        ...offerData,
        probation_months: offerData.probation_months || null,
        review_every_months: offerData.review_every_months || null,
        send_email: false, // Always false initially - we'll send after file upload
      });

      if (!createResponse.data?.success) {
        throw new Error(createResponse.data?.message || "Failed to create offer");
      }

      let offerResult = createResponse.data.data;

      // STEP 2: Upload pending responsibility file if selected (before sending email)
      if (pendingResponsibilityFile) {
        try {
          const formData = new FormData();
          formData.append("responsibility_file", pendingResponsibilityFile);
          const fileRes = await post(`/recruitment/applications/${id}/offer/responsibility-file`, formData, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          if (fileRes.data?.success) {
            offerResult = fileRes.data.data;
          }
        } catch (fileErr) {
          console.error("Failed to upload responsibility file:", fileErr);
          Swal.fire("Warning", "Offer created but file upload failed", "warning");
        }
        setPendingResponsibilityFile(null);
      }

      // STEP 3: Now send the email if requested (file is now attached)
      if (sendEmail) {
        try {
          await post(`/recruitment/applications/${id}/offer/send-email`);
          offerResult = { ...offerResult, status: "sent", sent_at: new Date().toISOString() };
        } catch (emailErr) {
          console.error("Failed to send offer email:", emailErr);
          Swal.fire("Warning", "Offer created but email failed to send", "warning");
        }
      }

      setExistingOffer(offerResult);
      setOfferMode("view");
      Swal.fire({
        title: "Success!",
        text: sendEmail ? "Offer created and email sent to candidate" : "Offer created successfully",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || error.message || "Failed to create offer", "error");
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const handleUpdateOffer = async (sendEmail = false) => {
    setIsSubmittingOffer(true);
    try {
      const response = await put(`/recruitment/applications/${id}/offer`, {
        ...offerData,
        probation_months: offerData.probation_months || null,
        review_every_months: offerData.review_every_months || null,
        send_email: false, 
      });

      if (!response.data?.success) {
        throw new Error(response.data?.message || "Failed to update offer");
      }

      let offerResult = response.data.data;

      // STEP 2: Upload pending responsibility file if selected (before sending email)
      if (pendingResponsibilityFile) {
        try {
          const formData = new FormData();
          formData.append("responsibility_file", pendingResponsibilityFile);
          const fileRes = await post(`/recruitment/applications/${id}/offer/responsibility-file`, formData, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          if (fileRes.data?.success) {
            offerResult = fileRes.data.data;
          }
        } catch (fileErr) {
          console.error("Failed to upload responsibility file:", fileErr);
          Swal.fire("Warning", "Offer updated but file upload failed", "warning");
        }
        setPendingResponsibilityFile(null);
      }

      // STEP 3: Now send the email if requested (file is now attached)
      if (sendEmail) {
        try {
          await post(`/recruitment/applications/${id}/offer/send-email`);
          offerResult = { ...offerResult, status: "sent", sent_at: new Date().toISOString() };
        } catch (emailErr) {
          console.error("Failed to send offer email:", emailErr);
          Swal.fire("Warning", "Offer updated but email failed to send", "warning");
        }
      }

      setExistingOffer(offerResult);
      setOfferMode("view");
      Swal.fire({
        title: "Success!",
        text: sendEmail ? "Offer updated and email sent" : "Offer updated successfully",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || error.message || "Failed to update offer", "error");
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const handleOfferResponse = async (response) => {
    const messages = {
      accepted: { title: "Confirm Hiring", text: `Are you sure you want to hire ${data.full_name}? This will finalize the recruitment process and send a welcome email.`, confirmText: "Yes, Hire", color: "#059669" },
      // Kept as a map so declined / negotiated can be wired back in without
      // reshaping the handler. Reading msg.title off an unknown key used to
      // throw before the confirm dialog ever opened.
    };

    const msg = messages[response];
    if (!msg) {
      Swal.fire("Error", `Unsupported offer response: ${response}`, "error");
      return;
    }
    const confirmResult = await Swal.fire({
      title: msg.title,
      text: msg.text,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: msg.color,
      cancelButtonColor: "#6b7280",
      confirmButtonText: msg.confirmText,
      cancelButtonText: "Cancel",
    });

    if (!confirmResult.isConfirmed) return;

    setIsSubmittingOffer(true);
    try {
      const res = await put(`/recruitment/applications/${id}/offer/respond`, {
        response,
        candidate_notes: "",
      });

      if (res.data?.success) {
        setData((prev) => ({ ...prev, status: "hired" }));
        setExistingOffer(res.data.data);

        await Swal.fire({
          title: "Hired!",
          text: `${data.full_name} has been successfully hired. Next: send the welcome message.`,
          icon: "success",
          timer: 2000,
          showConfirmButton: false,
        });

        // HR is prompted rather than left to remember: the welcome message
        // carries the orientation link AND the quiz link, and HR chooses the
        // name and the language(s) it goes out in.
        setShowWelcomeCompose(true);
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to record response", "error");
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const handleSendOfferEmail = async () => {
    setIsSubmittingOffer(true);
    try {
      const response = await post(`/recruitment/applications/${id}/offer/send-email`);
      if (response.data?.success) {
        setExistingOffer((prev) => ({ ...prev, status: "sent", sent_at: new Date().toISOString() }));
        Swal.fire({
          title: "Sent!",
          text: "Offer email sent to candidate",
          icon: "success",
          timer: 2000,
          showConfirmButton: false,
        });
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to send email", "error");
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const handleUploadResponsibilityFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("responsibility_file", file);

    setIsSubmittingOffer(true);
    try {
      const response = await post(`/recruitment/applications/${id}/offer/responsibility-file`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (response.data?.success) {
        setExistingOffer(response.data.data);
        Swal.fire({ title: "Uploaded!", text: "Responsibility file uploaded", icon: "success", timer: 1500, showConfirmButton: false });
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to upload file", "error");
    } finally {
      setIsSubmittingOffer(false);
      e.target.value = "";
    }
  };

  const handleDeleteResponsibilityFile = async () => {
    const result = await Swal.fire({
      title: "Delete File?",
      text: "Are you sure you want to remove the responsibility file?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, Delete",
    });
    if (!result.isConfirmed) return;

    setIsSubmittingOffer(true);
    try {
      const response = await del(`/recruitment/applications/${id}/offer/responsibility-file`);
      if (response.data?.success) {
        setExistingOffer(response.data.data);
        Swal.fire({ title: "Deleted!", text: "File removed", icon: "success", timer: 1500, showConfirmButton: false });
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to delete file", "error");
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const getResponsibilityFileUrl = (fileUrl) => {
    if (!fileUrl) return null;
    if (fileUrl.startsWith("http")) return fileUrl;
    const storageBaseUrl = API_BASE_URL.replace(/\/api$/, "");
    return `${storageBaseUrl}/storage/${fileUrl}`;
  };

  const handleInterviewFeedback = async (result) => {
    // Confirmation dialog for reject-type actions
    if (result === "failed" || result === "no_show") {
      const confirmResult = await Swal.fire({
        title: result === "failed" ? "Reject Candidate?" : "Mark as No Show?",
        text: result === "failed"
          ? `Are you sure you want to reject ${data.full_name}? This will move the application to rejected status.`
          : `Mark ${data.full_name} as a no-show? This will reject the application.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#dc2626",
        cancelButtonColor: "#6b7280",
        confirmButtonText: result === "failed" ? "Yes, Reject" : "Yes, No Show",
        cancelButtonText: "Cancel",
      });
      if (!confirmResult.isConfirmed) return;
    }

    setIsSubmittingFeedback(true);
    try {
      const response = await put(`/recruitment/applications/${id}/interview-feedback`, {
        ...feedbackData,
        interview_result: result,
      });

      if (response.data?.success) {
        const resultMessages = {
          passed: { status: "offer", text: "Candidate passed - moving to Offer stage" },
          failed: { status: "rejected", text: "Candidate rejected" },
          no_show: { status: "rejected", text: "Candidate marked as No Show" },
          pending: { status: "interview", text: "Feedback saved" },
        };
        const resultInfo = resultMessages[result];
        setData((prev) => ({ ...prev, status: resultInfo.status }));
        Swal.fire({
          title: "Success!",
          text: resultInfo.text,
          icon: result === "passed" ? "success" : result === "pending" ? "info" : "warning",
          timer: 2000,
          showConfirmButton: false,
        });
      } else {
        throw new Error(response.data?.message || "Failed to save feedback");
      }
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to save feedback", "error");
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const toggleChecklist = (id) => {
    setChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getDocumentUrl = (fileUrl) => {
    if (!fileUrl) return null;
    if (fileUrl.startsWith("http")) return fileUrl;
    // Remove /api from base URL to get storage base URL
    const storageBaseUrl = API_BASE_URL.replace(/\/api$/, "");
    return `${storageBaseUrl}/storage/${fileUrl}`;
  };

  const openDocument = (doc) => {
    setViewingDoc(doc);
  };

  const closeDocument = () => {
    setViewingDoc(null);
  };

  const getCurrentStepIndex = () => STEPS.findIndex((s) => s.key === data?.status);
  const currentStep = STEPS[getCurrentStepIndex()] || STEPS[0];
  const colors = COLOR_STYLES[currentStep.color] || COLOR_STYLES.teal;

  const formatDate = (date) => date ? fmtDate(date) : "—";
  const formatDateTime = (date) => date ? fmtDateTime(date) : "—";

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-teal-100 border-t-teal-600"></div>
          <span className="text-gray-500 text-sm">Loading application...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500">Application not found</p>
          <button onClick={() => navigate("/recruitment/applications")} className="mt-4 px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700">
            Back to Applications
          </button>
        </div>
      </div>
    );
  }

  const isReceived = data.status === "received";
  const isScreening = data.status === "screening";
  const isShortlisted = data.status === "shortlisted";
  const isInterview = data.status === "interview";
  const isOffer = data.status === "offer";
  const isHired = data.status === "hired";
  const isWaitingList = data.status === "waiting_list";
  const isRejected = data.status === "rejected";

  // Tab Navigation Component
  const TabButton = ({ tab, label, icon }) => (
    <button
      onClick={() => setActiveTab(tab)}
      className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
        activeTab === tab
          ? "bg-teal-600 text-white shadow-md"
          : "bg-white text-gray-600 hover:bg-gray-50 border border-gray-200"
      }`}
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
      </svg>
      {label}
    </button>
  );

  return (
    <div className="px-4 py-6 mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={goBack} className="p-2 text-gray-400 hover:text-teal-600 hover:bg-teal-50 rounded-xl transition-all">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </button>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center text-white font-bold text-lg">
            {data.full_name?.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-800">{data.full_name}</h1>
            <p className="text-sm text-gray-500">{data.job_posting?.title || "Application"} #{String(data.id).padStart(4, "0")}</p>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2 justify-end">
          {canEmail && (
            <>
              <button type="button" onClick={() => openInvite("written_test")}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg">
                Notify for written test
              </button>
              <button type="button" onClick={() => openInvite("demo_class")}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg">
                Invite for Demo Class
              </button>
            </>
          )}
          <span className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
            isWaitingList ? "bg-amber-100 text-amber-700" :
            isRejected ? "bg-red-100 text-red-700" :
            colors.light
          }`}>
            {data.status?.replace(/_/g, " ")}
          </span>
        </div>
      </div>

      {/* Progress Stepper */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
        <div className="flex items-center justify-between">
          {STEPS.map((step, idx) => {
            const isActive = step.key === data.status;
            const isPast = idx < getCurrentStepIndex();
            const stepColors = COLOR_STYLES[step.color];

            return (
              <div key={step.key} className="flex items-center flex-1">
                <div className="flex flex-col items-center">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                    isActive ? `${stepColors.btn} text-white shadow-lg` :
                    isPast ? `${stepColors.icon} shadow-sm` : "bg-gray-100 text-gray-400"
                  }`}>
                    {isPast ? (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={step.icon} />
                      </svg>
                    )}
                  </div>
                  <span className={`text-xs font-medium mt-2 ${isActive ? stepColors.text : isPast ? "text-gray-600" : "text-gray-400"}`}>
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div className={`h-1 flex-1 mx-4 rounded-full ${isPast ? (STEP_BAR_COLORS[step.color] || "bg-gray-300") : "bg-gray-200"}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* HR notes from the interview or the rest of hiring. Kept on the
          applicant, then shown on the staff profile after they are hired. */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6">
        <h2 className="text-sm font-bold text-gray-800">HR observations</h2>
        <p className="text-xs text-gray-500 mt-1 mb-3">
          Write what you noticed in the interview or anywhere in the hiring process. This stays with the candidate and shows on their staff profile after they are hired.
        </p>
        <textarea
          value={hrObservations}
          onChange={(e) => setHrObservations(e.target.value)}
          rows={4}
          maxLength={10000}
          disabled={!canUpdate}
          placeholder="Strengths, concerns, how the demo class went, anything HR should remember..."
          className="w-full p-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none resize-y disabled:bg-gray-50"
        />
        {canUpdate && (
          <div className="flex justify-end mt-3">
            <button type="button" onClick={saveObservations} disabled={savingObservations}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50">
              {savingObservations ? "Saving..." : "Save observations"}
            </button>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6">
        <TabButton tab="overview" label="Overview" icon="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        <TabButton tab="full-info" label="Full Application" icon="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        <TabButton tab="documents" label={`Documents (${documents?.length || 0})`} icon="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </div>

      {/* We have met this person before — say so before anyone starts
          screening them from scratch. */}
      {activeTab === "overview" && history?.has_history && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 overflow-hidden">
          <div className="px-6 py-3 border-b border-amber-200/70 flex items-center gap-2">
            <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 className="text-sm font-bold text-amber-900">WEN has met this applicant before</h3>
          </div>
          <div className="p-5 space-y-4">

            {history.former_staff?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider mb-2">Worked at WEN</p>
                <div className="space-y-2">
                  {history.former_staff.map(s => (
                    <div key={s.id} className="bg-white rounded-xl border border-amber-200 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-gray-800">{s.role || 'Staff'} — {s.employee_id}</span>
                        {s.branch && <span className="text-[11px] text-gray-500">{s.branch}</span>}
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 capitalize">{s.status}</span>
                      </div>
                      {s.termination_reason_label && (
                        <p className="text-xs text-gray-600 mt-1">
                          Left: {s.termination_reason_label}{s.exit_date ? ` (${s.exit_date})` : ''}
                        </p>
                      )}
                      {/* The whole point of recording the reason: whether this
                          person can be taken back is answered before, not after,
                          the interview. */}
                      <p className={`text-xs font-semibold mt-1 ${s.rehire_eligible === true ? 'text-green-700' : s.rehire_eligible === false ? 'text-red-700' : 'text-gray-500'}`}>
                        {s.rehire_eligible === true ? '✓ Eligible for rehire'
                          : s.rehire_eligible === false ? '✕ Not eligible for rehire'
                          : '• Rehire eligibility not decided'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {history.previous_applications?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider mb-2">
                  <span>Earlier applications</span> ({history.previous_applications.length})
                </p>
                <div className="space-y-1.5">
                  {history.previous_applications.map(p => (
                    <button key={p.id} type="button" onClick={() => navigate(`/recruitment/applications/show/${p.id}`)}
                      className="w-full text-left bg-white rounded-xl border border-amber-200 px-4 py-2.5 hover:border-amber-400 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm text-gray-800">{p.position || 'Position not recorded'}</span>
                        <span className="text-[11px] text-gray-500">{p.applied_at}</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        <span className="capitalize">{String(p.status || '').replace(/_/g, ' ')}</span>
                        {p.matched_on?.length > 0 && <> · same {p.matched_on.join(', ')}</>}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {history.candidate_pools?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider mb-2">Already in the candidate registry</p>
                <div className="flex flex-wrap gap-2">
                  {history.candidate_pools.map((p, i) => (
                    <span key={i} className="text-[11px] px-2.5 py-1 rounded-full bg-white border border-amber-200 text-gray-700">
                      {p.pool}{p.category ? ` · ${p.category}` : ''}{p.rating ? ` · ${p.rating}★` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* RECEIVED STAGE */}
            {isReceived && (
              <div className={`rounded-2xl border ${colors.border} ${colors.bg} overflow-hidden`}>
                <div className="px-6 py-4 border-b border-white/50 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${colors.icon} flex items-center justify-center`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">New Application Received</h2>
                    <p className="text-sm text-gray-600">Review the candidate details below</p>
                  </div>
                </div>
                
                <div className="p-6 bg-white">
                  <div className="p-4 mb-5 bg-gray-50 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Applied For</p>
                    <p className="text-sm font-medium text-gray-800" data-no-i18n>{data.job_posting?.title || "—"}</p>
                  </div>
                  {/* Everything the applicant submitted, step by step as they filled it. */}
                  <SubmittedApplication data={data} formatDate={formatDate} />

                  {canUpdate && (
                    <div className="flex gap-3 mt-6 pt-6 border-t border-gray-100">
                      <button
                        onClick={() => handleStatusChange("screening")}
                        disabled={isUpdating}
                        className={`flex-1 py-3 px-4 ${colors.btn} text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                        </svg>
                        {isUpdating ? "Processing..." : "Start Screening"}
                      </button>
                      <button
                        onClick={handleWaitingList}
                        disabled={isUpdating}
                        className="px-4 py-3 bg-amber-50 text-amber-600 border border-amber-200 rounded-xl font-semibold text-sm hover:bg-amber-100 transition-all disabled:opacity-50"
                      >
                        Waiting List
                      </button>
                      <button
                        onClick={() => handleStatusChange("rejected")}
                        disabled={isUpdating}
                        className="px-4 py-3 bg-red-50 text-red-600 border border-red-200 rounded-xl font-semibold text-sm hover:bg-red-100 transition-all disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SCREENING STAGE */}
            {isScreening && (
              <div className={`rounded-2xl border ${colors.border} ${colors.bg} overflow-hidden`}>
                <div className="px-6 py-4 border-b border-white/50 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${colors.icon} flex items-center justify-center`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">Screening in Progress</h2>
                    <p className="text-sm text-gray-600">Review documents and complete checklist</p>
                  </div>
                </div>

                <div className="p-6 bg-white space-y-6">
                  {/* Documents Section in Screening */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                      <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                      </svg>
                      Uploaded Documents ({documents?.length || 0})
                    </h3>
                    {documents && documents.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {documents.map((doc) => {
                          const docType = DOCUMENT_TYPES[doc.document_type] || { label: doc.document_type, icon: "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z", color: "gray" };
                          return (
                            <div key={doc.id} className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center gap-3">
                              <div className={`w-10 h-10 rounded-lg bg-${docType.color}-100 text-${docType.color}-600 flex items-center justify-center`}>
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={docType.icon} />
                                </svg>
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{docType.label}</p>
                                <p className="text-xs text-gray-500">{formatDateTime(doc.uploaded_at)}</p>
                              </div>
                              <button
                                onClick={() => openDocument(doc)}
                                className="p-2 text-teal-600 hover:bg-teal-50 rounded-lg transition-all"
                                title="View Document"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-center">
                        <p className="text-sm text-gray-500">No documents uploaded</p>
                      </div>
                    )}
                  </div>

                  {/* Screening Checklist - Document Focused */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Document Review Checklist</h3>
                    <div className="space-y-2">
                      {SCREENING_CHECKLIST.map((item) => (
                        <label
                          key={item.id}
                          className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                            checklist[item.id] ? "bg-teal-50 border-teal-200" : "bg-gray-50 border-gray-200 hover:border-gray-300"
                          }`}
                        >
                          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                            checklist[item.id] ? "bg-teal-500 border-teal-500" : "border-gray-300"
                          }`}>
                            {checklist[item.id] && (
                              <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </div>
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={checklist[item.id] || false}
                            onChange={() => toggleChecklist(item.id)}
                          />
                          <span className={`text-sm ${checklist[item.id] ? "text-teal-700 font-medium" : "text-gray-700"}`}>
                            {item.label}
                          </span>
                          {item.docType && documents?.some(d => d.document_type === item.docType) && (
                            <span className="ml-auto text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full">
                              Uploaded
                            </span>
                          )}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  {canUpdate && (
                    <div className="flex gap-3 pt-4 border-t border-gray-100">
                      <button
                        onClick={() => handleStatusChange("shortlisted")}
                        disabled={isUpdating}
                        className={`flex-1 py-3 px-4 ${colors.btn} text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {isUpdating ? "Processing..." : "Shortlist Candidate"}
                      </button>
                      <button
                        onClick={handleWaitingList}
                        disabled={isUpdating}
                        className="px-4 py-3 bg-amber-50 text-amber-600 border border-amber-200 rounded-xl font-semibold text-sm hover:bg-amber-100 transition-all disabled:opacity-50"
                      >
                        Waiting List
                      </button>
                      <button
                        onClick={() => handleStatusChange("rejected")}
                        disabled={isUpdating}
                        className="px-4 py-3 bg-red-50 text-red-600 border border-red-200 rounded-xl font-semibold text-sm hover:bg-red-100 transition-all disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SHORTLISTED STAGE */}
            {isShortlisted && (
              <div className={`rounded-2xl border ${colors.border} ${colors.bg} overflow-hidden`}>
                <div className="px-6 py-4 border-b border-white/50 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${colors.icon} flex items-center justify-center`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">Candidate Shortlisted</h2>
                    <p className="text-sm text-gray-600">Schedule interview to proceed</p>
                  </div>
                </div>

                <div className="p-6 bg-white space-y-6">
                  {/* Candidate Summary Card */}
                  <div className="p-4 bg-teal-50 rounded-xl border border-teal-200">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-full bg-teal-600 text-white flex items-center justify-center font-semibold">
                        {data.full_name?.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-gray-800">{data.full_name}</p>
                        <p className="text-sm text-gray-600">{data.total_experience_years || 0} years exp</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="px-2 py-1 bg-white rounded text-xs text-teal-700 border border-teal-200">
                        {data.education_level?.replace(/_/g, " ")}
                      </span>
                      <span className="px-2 py-1 bg-white rounded text-xs text-teal-700 border border-teal-200">
                        {data.field_of_study}
                      </span>
                    </div>
                  </div>

                  {/* Interview Scheduling Form */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                      <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      Schedule Interview
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Interview Type */}
                      <div>
                        <label className="text-xs text-gray-500 mb-1.5 block">Interview Type</label>
                        <select
                          value={interviewData.interview_type}
                          onChange={(e) => setInterviewData({ ...interviewData, interview_type: e.target.value })}
                          className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                        >
                          <option value="phone">Phone Screen</option>
                          <option value="technical">Technical Interview</option>
                          <option value="hr">HR Interview</option>
                          <option value="panel">Panel Interview</option>
                          <option value="final">Final Round</option>
                        </select>
                      </div>

                      {/* Interview Date */}
                      <div>
                        <label className="text-xs text-gray-500 mb-1.5 block">Interview Date</label>
                        <DateField
                          value={interviewData.interview_date}
                          onChange={(e) => setInterviewData({ ...interviewData, interview_date: e.target.value })}
                          className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none" />
                      </div>

                      {/* Interview Time */}
                      <div>
                        <label className="text-xs text-gray-500 mb-1.5 block">Interview Time</label>
                        <input
                          type="time"
                          value={interviewData.interview_time}
                          onChange={(e) => setInterviewData({ ...interviewData, interview_time: e.target.value })}
                          className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                        />
                      </div>

                      {/* Location/Mode */}
                      <div className="md:col-span-2">
                        <label className="text-xs text-gray-500 mb-1.5 block">Location / Meeting Link</label>
                        <input
                          type="text"
                          value={interviewData.location}
                          onChange={(e) => setInterviewData({ ...interviewData, location: e.target.value })}
                          placeholder="Office address, Zoom link, Google Meet, etc."
                          className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                        />
                      </div>

                      {/* Interview Notes */}
                      <div className="md:col-span-2">
                        <label className="text-xs text-gray-500 mb-1.5 block">Interview Notes / Preparation</label>
                        <textarea
                          value={interviewData.notes}
                          onChange={(e) => setInterviewData({ ...interviewData, notes: e.target.value })}
                          rows={3}
                          placeholder="Topics to cover, questions to ask, candidate strengths to verify..."
                          className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  {canUpdate && (
                  <div className="flex gap-3 pt-4 border-t border-gray-100">
                    <button
                      onClick={handleScheduleInterview}
                      disabled={isUpdating || isScheduling}
                      className={`flex-1 py-3 px-4 ${colors.btn} text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      {isScheduling ? "Scheduling..." : "Schedule Interview"}
                    </button>
                    <button
                      onClick={() => handleStatusChange("screening")}
                      disabled={isUpdating}
                      className="px-4 py-3 bg-gray-100 text-gray-600 border border-gray-200 rounded-xl font-semibold text-sm hover:bg-gray-200 transition-all disabled:opacity-50"
                    >
                      Back to Screening
                    </button>
                    <button
                      onClick={handleWaitingList}
                      disabled={isUpdating}
                      className="px-4 py-3 bg-amber-50 text-amber-600 border border-amber-200 rounded-xl font-semibold text-sm hover:bg-amber-100 transition-all disabled:opacity-50"
                    >
                      Waiting List
                    </button>
                    <button
                      onClick={() => handleStatusChange("rejected")}
                      disabled={isUpdating}
                      className="px-4 py-3 bg-red-50 text-red-600 border border-red-200 rounded-xl font-semibold text-sm hover:bg-red-100 transition-all disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                  )}
                </div>
              </div>
            )}

            {/* INTERVIEW STAGE */}
            {isInterview && (
              <div className={`rounded-2xl border ${colors.border} ${colors.bg} overflow-hidden`}>
                <div className="px-6 py-4 border-b border-white/50 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${colors.icon} flex items-center justify-center`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">Interview Stage</h2>
                    <p className="text-sm text-gray-600">Conduct interview and provide feedback</p>
                  </div>
                </div>

                <div className="p-6 bg-white space-y-6">
                  {/* Interview Details Card */}
                  {interviewSchedule && (
                    <div className="p-4 bg-cyan-50 rounded-xl border border-cyan-200">
                      <h3 className="text-sm font-semibold text-cyan-800 mb-3 flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        Scheduled Interview
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <p className="text-xs text-cyan-600 mb-1">Type</p>
                          <p className="text-sm font-medium text-gray-800 capitalize">{interviewSchedule.interview_type}</p>
                        </div>
                        <div>
                          <p className="text-xs text-cyan-600 mb-1">Date</p>
                          <p className="text-sm font-medium text-gray-800">{fmtDate(interviewSchedule.interview_date)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-cyan-600 mb-1">Time</p>
                          <p className="text-sm font-medium text-gray-800">{interviewSchedule.interview_time}</p>
                        </div>
                        <div className="col-span-2 md:col-span-1">
                          <p className="text-xs text-cyan-600 mb-1">Location</p>
                          <p className="text-sm font-medium text-gray-800 truncate">{interviewSchedule.location || "Not specified"}</p>
                        </div>
                      </div>
                      {interviewSchedule.notes && (
                        <div className="mt-3 pt-3 border-t border-cyan-200">
                          <p className="text-xs text-cyan-600 mb-1">Notes</p>
                          <p className="text-sm text-gray-700">{interviewSchedule.notes}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interview Feedback Form */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                      <svg className="w-4 h-4 text-cyan-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                      </svg>
                      Interview Feedback
                    </h3>

                    {/* Rating */}
                    <div className="mb-4">
                      <label className="text-xs text-gray-500 mb-2 block">Rating (1-5 stars)</label>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            onClick={() => setFeedbackData({ ...feedbackData, rating: star })}
                            className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${
                              feedbackData.rating >= star
                                ? "bg-yellow-100 text-yellow-600"
                                : "bg-gray-100 text-gray-400 hover:bg-gray-200"
                            }`}
                          >
                            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                            </svg>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Feedback Notes */}
                    <div className="mb-4">
                      <label className="text-xs text-gray-500 mb-2 block">Feedback Notes</label>
                      <textarea
                        value={feedbackData.feedback_notes}
                        onChange={(e) => setFeedbackData({ ...feedbackData, feedback_notes: e.target.value })}
                        rows={4}
                        placeholder="Enter your interview observations, strengths, weaknesses, overall impression..."
                        className="w-full p-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none resize-none"
                      />
                    </div>

                    {/* Action Buttons */}
                    {canUpdate && (
                    <div className="flex flex-wrap gap-3 pt-4 border-t border-gray-100">
                      <button
                        onClick={() => handleInterviewFeedback("passed")}
                        disabled={isSubmittingFeedback}
                        className="flex-1 min-w-[140px] py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {isSubmittingFeedback ? "Saving..." : "Pass - Make Offer"}
                      </button>
                      <button
                        onClick={() => handleInterviewFeedback("failed")}
                        disabled={isSubmittingFeedback}
                        className="flex-1 min-w-[140px] py-3 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        {isSubmittingFeedback ? "Saving..." : "Fail - Reject"}
                      </button>
                      <button
                        onClick={handleWaitingList}
                        disabled={isSubmittingFeedback || isUpdating}
                        className="flex-1 min-w-[140px] py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Waiting List
                      </button>
                      {/* <button
                        onClick={() => handleInterviewFeedback("no_show")}
                        disabled={isSubmittingFeedback}
                        className="flex-1 min-w-[140px] py-3 px-4 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {isSubmittingFeedback ? "Saving..." : "No Show"}
                      </button> */}
                      {/* <button
                        onClick={() => handleInterviewFeedback("pending")}
                        disabled={isSubmittingFeedback}
                        className="py-3 px-4 bg-gray-100 text-gray-600 border border-gray-200 rounded-xl font-semibold text-sm hover:bg-gray-200 transition-all disabled:opacity-50"
                      >
                        {isSubmittingFeedback ? "Saving..." : "Save Feedback"}
                      </button> */}
                    </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* OFFER STAGE */}
            {isOffer && (
              <div className={`rounded-2xl border ${colors.border} ${colors.bg} overflow-hidden`}>
                <div className="px-6 py-4 border-b border-white/50 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${colors.icon} flex items-center justify-center`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">Offer Management</h2>
                    <p className="text-sm text-gray-600">
                      {existingOffer ? `Offer Status: ${existingOffer.status?.replace(/_/g, " ")}` : "Create and send offer to candidate"}
                    </p>
                  </div>
                  {existingOffer && offerMode === "view" && (
                    <div className="ml-auto flex gap-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                        existingOffer.status === "accepted" ? "bg-emerald-100 text-emerald-700" :
                        existingOffer.status === "declined" ? "bg-red-100 text-red-700" :
                        existingOffer.status === "negotiated" ? "bg-amber-100 text-amber-700" :
                        existingOffer.status === "sent" ? "bg-blue-100 text-blue-700" :
                        existingOffer.status === "expired" ? "bg-gray-100 text-gray-700" :
                        "bg-teal-100 text-teal-700"
                      }`}>
                        {existingOffer.status?.replace(/_/g, " ")}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-6 bg-white space-y-6">

                  {/* ===== OFFER VIEW MODE ===== */}
                  {offerMode === "view" && existingOffer && (
                    <>
                      {/* Offer Details Card */}
                      <div className="p-5 bg-teal-50 rounded-xl border border-teal-200">
                        <h3 className="text-sm font-semibold text-teal-800 mb-4 flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          Offer Details
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Position</p>
                            <p className="text-sm font-medium text-gray-800">{data.job_posting?.requisition?.position_title || data.job_posting?.title || "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Department</p>
                            <p className="text-sm font-medium text-gray-800 capitalize">{data.job_posting?.requisition?.department?.replace(/_/g, " ") || "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Employment Type</p>
                            <p className="text-sm font-medium text-gray-800 capitalize">{data.job_posting?.requisition?.employment_type?.replace(/_/g, " ") || "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Salary</p>
                            <p className="text-sm font-bold text-gray-800">
                              {Number(existingOffer.salary_amount).toLocaleString()} {existingOffer.salary_currency}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Start Date</p>
                            <p className="text-sm font-medium text-gray-800">{formatDate(existingOffer.start_date)}</p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Daily Hours</p>
                            <p className="text-sm font-medium text-gray-800">{existingOffer.daily_hours ? `${existingOffer.daily_hours} hours/day` : "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Probation period</p>
                            <p className="text-sm font-medium text-gray-800">{existingOffer.probation_months ? `${existingOffer.probation_months} months, review on ${formatDate(existingOffer.probation_end_date)}` : "No probation"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-teal-600 mb-1">Contract and salary review</p>
                            <p className="text-sm font-medium text-gray-800">{existingOffer.review_every_months === 12 ? "Once a year" : existingOffer.review_every_months === 6 ? "Every 6 months" : "No scheduled review"}</p>
                          </div>
                        </div>

                        {/* Job Responsibilities */}
                        {existingOffer.job_responsibilities && (
                          <div className="mt-4 pt-4 border-t border-teal-200">
                            <p className="text-xs text-teal-600 mb-1">Job Responsibilities</p>
                            <p className="text-sm text-gray-700 whitespace-pre-line">{existingOffer.job_responsibilities}</p>
                          </div>
                        )}

                        {/* Additional Terms */}
                        {existingOffer.additional_terms && (
                          <div className="mt-4 pt-4 border-t border-teal-200">
                            <p className="text-xs text-teal-600 mb-1">Additional Terms</p>
                            <p className="text-sm text-gray-700">{existingOffer.additional_terms}</p>
                          </div>
                        )}

                        {/* Responsibility File */}
                        {existingOffer.responsibility_file_url ? (
                          <div className="mt-4 pt-4 border-t border-teal-200">
                            <p className="text-xs text-teal-600 mb-2">Responsibility File</p>
                            <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-teal-100">
                              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                              </div>
                              <span className="text-sm text-gray-700 flex-1 truncate">{existingOffer.responsibility_file_url.split("/").pop()}</span>
                              <a
                                href={getResponsibilityFileUrl(existingOffer.responsibility_file_url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1.5 bg-teal-600 text-white rounded-lg text-xs font-medium hover:bg-teal-700 transition-all flex items-center gap-1"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                                View
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-4 pt-4 border-t border-teal-200">
                            <p className="text-xs text-teal-600 mb-2">Responsibility File</p>
                            <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-teal-200 rounded-lg cursor-pointer hover:border-teal-400 hover:bg-white transition-all">
                              <svg className="w-4 h-4 text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                              </svg>
                              <span className="text-xs text-teal-500">Upload responsibility file</span>
                              <input type="file" className="hidden" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={handleUploadResponsibilityFile} />
                            </label>
                          </div>
                        )}

                        {/* Candidate Notes (if responded) */}
                        {existingOffer.candidate_notes && (
                          <div className="mt-4 pt-4 border-t border-teal-200">
                            <p className="text-xs text-teal-600 mb-1">Candidate Notes</p>
                            <p className="text-sm text-gray-700 italic">{existingOffer.candidate_notes}</p>
                          </div>
                        )}

                        {/* Sent info */}
                        {existingOffer.sent_at && (
                          <div className="mt-4 pt-4 border-t border-teal-200">
                            <p className="text-xs text-gray-500">
                              Email sent: {formatDateTime(existingOffer.sent_at)}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      {canUpdate && (
                      <div className="flex flex-wrap gap-3 pt-4 border-t border-gray-100">
                        {/* Send/Resend email - only for draft or sent */}
                        {(existingOffer.status === "draft" || existingOffer.status === "sent") && (
                          <button
                            onClick={handleSendOfferEmail}
                            disabled={isSubmittingOffer}
                            className="flex-1 min-w-[140px] py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {isSubmittingOffer ? "Sending..." : existingOffer.sent_at ? "Resend Email" : "Send Offer Email"}
                          </button>
                        )}

                        {/* Edit offer - for draft, sent, or negotiated */}
                        {["draft", "sent", "negotiated"].includes(existingOffer.status) && (
                          <button
                            onClick={() => setOfferMode("form")}
                            className="flex-1 min-w-[140px] py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                            {existingOffer.status === "negotiated" ? "Revise Offer" : "Edit Offer"}
                          </button>
                        )}

                        {/* Confirm hiring.
                          *
                          * Also shown when the offer is already `accepted` but the
                          * application never reached `hired`. That combination used to
                          * be a dead end: the button was gated on draft/sent only, so
                          * the moment an offer was marked accepted without the hire
                          * going through, the last step vanished and nothing on the
                          * page could finish the recruitment. The endpoint is
                          * idempotent, so re-confirming is safe. */}
                        {(["draft", "sent"].includes(existingOffer.status) ||
                          (existingOffer.status === "accepted" && !isHired)) && (
                          <button
                            onClick={() => handleOfferResponse("accepted")}
                            disabled={isSubmittingOffer}
                            className="flex-1 min-w-[200px] py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 shadow-lg hover:shadow-xl"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            {isSubmittingOffer
                              ? "Processing..."
                              : existingOffer.status === "accepted"
                                ? "Complete Hiring"
                                : "Accept & Confirm Hiring"}
                          </button>
                        )}
                      </div>
                      )}
                    </>
                  )}

                  {/* ===== OFFER FORM MODE ===== */}
                  {offerMode === "form" && (
                    <>
                      {existingOffer?.status === "negotiated" && (
                        <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
                          <div className="flex items-center gap-2 mb-2">
                            <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                            </svg>
                            <p className="text-sm font-semibold text-amber-800">Candidate Requested Negotiation</p>
                          </div>
                          {existingOffer.candidate_notes && (
                            <p className="text-sm text-amber-700 italic">"{existingOffer.candidate_notes}"</p>
                          )}
                        </div>
                      )}

                      {/* Job Info from Requisition (read-only) */}
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Position</p>
                            <p className="text-sm font-medium text-gray-800">{data.job_posting?.requisition?.position_title || data.job_posting?.title || "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Department</p>
                            <p className="text-sm font-medium text-gray-800 capitalize">{data.job_posting?.requisition?.department?.replace(/_/g, " ") || "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Employment Type</p>
                            <p className="text-sm font-medium text-gray-800 capitalize">{data.job_posting?.requisition?.employment_type?.replace(/_/g, " ") || "—"}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Salary */}
                        <div>
                          <label className="text-xs text-gray-500 mb-1.5 block">Proposed Salary *</label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              value={offerData.salary_amount}
                              onChange={(e) => setOfferData({ ...offerData, salary_amount: e.target.value })}
                              placeholder="e.g. 25000"
                              className="flex-1 p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                            />
                            <select
                              value={offerData.salary_currency}
                              onChange={(e) => setOfferData({ ...offerData, salary_currency: e.target.value })}
                              className="w-28 p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                            >
                              <option value="AFN">AFN</option>
                              <option value="USDT">USDT</option>
                            </select>
                          </div>
                        </div>

                        {/* Start Date */}
                        <div>
                          <label className="text-xs text-gray-500 mb-1.5 block">Start Date *</label>
                          <DateField
                            value={offerData.start_date}
                            onChange={(e) => setOfferData({ ...offerData, start_date: e.target.value })}
                            className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none" />
                        </div>

                        <div>
                          <label className="text-xs text-gray-500 mb-1.5 block">Probation period</label>
                          <select
                            value={offerData.probation_months}
                            onChange={(e) => setOfferData({ ...offerData, probation_months: e.target.value })}
                            className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                          >
                            <option value="">No probation</option>
                            <option value="1">1 month</option>
                            <option value="3">3 months</option>
                            <option value="6">6 months</option>
                          </select>
                          <p className="text-[11px] text-gray-400 mt-1">HR is reminded on the day this period ends.</p>
                        </div>

                        <div>
                          <label className="text-xs text-gray-500 mb-1.5 block">Contract and salary review</label>
                          <select
                            value={offerData.review_every_months}
                            onChange={(e) => setOfferData({ ...offerData, review_every_months: e.target.value })}
                            className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                          >
                            <option value="">No scheduled review</option>
                            <option value="6">Every 6 months</option>
                            <option value="12">Once a year</option>
                          </select>
                          <p className="text-[11px] text-gray-400 mt-1">HR is reminded on each review date.</p>
                        </div>

                        {/* Daily Hours */}
                        <div>
                          <label className="text-xs text-gray-500 mb-1.5 block">Daily Hours</label>
                          <input
                            type="number"
                            value={offerData.daily_hours}
                            onChange={(e) => setOfferData({ ...offerData, daily_hours: e.target.value })}
                            placeholder="e.g. 5"
                            min="1"
                            max="24"
                            step="0.5"
                            className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                          />
                        </div>

                        {/* Job Responsibilities */}
                        <div className="md:col-span-2">
                          <label className="text-xs text-gray-500 mb-1.5 block">Job Responsibilities</label>
                          <textarea
                            value={offerData.job_responsibilities}
                            onChange={(e) => setOfferData({ ...offerData, job_responsibilities: e.target.value })}
                            rows={4}
                            placeholder="List the key responsibilities and duties for this role..."
                            className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
                          />
                        </div>

                        {/* Additional Terms */}
                        <div className="md:col-span-2">
                          <label className="text-xs text-gray-500 mb-1.5 block">Additional Terms / Notes</label>
                          <textarea
                            value={offerData.additional_terms}
                            onChange={(e) => setOfferData({ ...offerData, additional_terms: e.target.value })}
                            rows={3}
                            placeholder="Probation period, working hours, reporting structure, special conditions..."
                            className="w-full p-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none resize-none"
                          />
                        </div>
                      </div>

                      {/* Responsibility File Upload */}
                      <div>
                        <label className="text-xs text-gray-500 mb-1.5 block">Responsibility File</label>
                        <p className="text-xs text-gray-400 mb-2">Upload a document describing the candidate's responsibilities in your organization</p>

                        {/* Case 1: Existing offer with uploaded file */}
                        {existingOffer?.responsibility_file_url ? (
                          <div className="flex items-center gap-3 p-3 bg-teal-50 rounded-xl border border-teal-200">
                            <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{existingOffer.responsibility_file_url.split("/").pop()}</p>
                              <p className="text-xs text-gray-500">Responsibility file uploaded</p>
                            </div>
                            <a
                              href={getResponsibilityFileUrl(existingOffer.responsibility_file_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 text-teal-600 hover:bg-teal-100 rounded-lg transition-all"
                              title="View File"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            </a>
                            {canDelete && (
                            <button
                              onClick={handleDeleteResponsibilityFile}
                              disabled={isSubmittingOffer}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-all disabled:opacity-50"
                              title="Delete File"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                            )}
                            <label className="p-2 text-teal-600 hover:bg-teal-100 rounded-lg transition-all cursor-pointer" title="Replace File">
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                              </svg>
                              <input type="file" className="hidden" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={handleUploadResponsibilityFile} />
                            </label>
                          </div>

                        ) : pendingResponsibilityFile ? (
                          /* Case 2: New offer - file selected but not yet uploaded */
                          <div className="flex items-center gap-3 p-3 bg-teal-50 rounded-xl border border-teal-200">
                            <div className="w-10 h-10 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{pendingResponsibilityFile.name}</p>
                              <p className="text-xs text-teal-500">Will be uploaded when offer is created</p>
                            </div>
                            <button
                              onClick={() => setPendingResponsibilityFile(null)}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                              title="Remove"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>

                        ) : (
                          /* Case 3: No file yet - show upload area */
                          <label className="flex items-center justify-center gap-2 p-4 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-teal-400 hover:bg-teal-50/50 transition-all">
                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                            </svg>
                            <span className="text-sm text-gray-500">Click to upload responsibility file</span>
                            <span className="text-xs text-gray-400">(PDF, DOC, DOCX, JPG, PNG - max 10MB)</span>
                            <input
                              type="file"
                              className="hidden"
                              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                              onChange={(e) => {
                                if (existingOffer) {
                                  handleUploadResponsibilityFile(e);
                                } else {
                                  setPendingResponsibilityFile(e.target.files[0]);
                                  e.target.value = "";
                                }
                              }}
                            />
                          </label>
                        )}
                      </div>

                      {/* Form Action Buttons */}
                      {canUpdate && (
                      <div className="flex flex-wrap gap-3 pt-4 border-t border-gray-100">
                        {existingOffer ? (
                          <>
                            <button
                              onClick={() => handleUpdateOffer(true)}
                              disabled={isSubmittingOffer}
                              className="flex-1 min-w-[160px] py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                              </svg>
                              {isSubmittingOffer ? "Saving..." : "Update & Send Email"}
                            </button>
                            <button
                              onClick={() => handleUpdateOffer(false)}
                              disabled={isSubmittingOffer}
                              className="py-3 px-4 bg-gray-100 text-gray-700 border border-gray-200 rounded-xl font-semibold text-sm hover:bg-gray-200 transition-all disabled:opacity-50"
                            >
                              {isSubmittingOffer ? "Saving..." : "Save Draft"}
                            </button>
                            <button
                              onClick={() => setOfferMode("view")}
                              className="py-3 px-4 bg-gray-50 text-gray-500 border border-gray-200 rounded-xl font-semibold text-sm hover:bg-gray-100 transition-all"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => handleCreateOffer(true)}
                              disabled={isSubmittingOffer}
                              className="flex-1 min-w-[160px] py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                              </svg>
                              {isSubmittingOffer ? "Creating..." : "Create & Send Offer"}
                            </button>
                            {/* <button
                              onClick={() => handleCreateOffer(false)}
                              disabled={isSubmittingOffer}
                              className="py-3 px-4 bg-gray-100 text-gray-700 border border-gray-200 rounded-xl font-semibold text-sm hover:bg-gray-200 transition-all disabled:opacity-50"
                            >
                              {isSubmittingOffer ? "Creating..." : "Save as Draft"}
                            </button> */}
                          </>
                        )}
                      </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* HIRED STAGE */}
            {isHired && (
              <div className="space-y-6">
                {/* Success Card */}
                <div className="rounded-2xl overflow-hidden border border-emerald-200">
                  <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-500 px-6 py-10 text-center">
                    <div className="w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center mx-auto mb-5">
                      <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">Successfully Hired!</h2>
                    <p className="text-white/90 text-sm mb-4">{data.full_name} has been officially welcomed to the team</p>
                    <span className="inline-block px-5 py-2 bg-white/20 backdrop-blur-sm rounded-full text-white text-sm font-semibold">
                      {data.job_posting?.requisition?.position_title?.replace(/_/g, " ") || data.job_posting?.title || "—"}
                    </span>
                  </div>
                </div>

                {/* Onboarding welcome message — sent once at hire, re-sendable
                    here. Carries the orientation link and the quiz link. */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-gray-800">Welcome message</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Orientation link and onboarding quiz, in the language(s) you choose.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowWelcomeCompose(true)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 transition-colors inline-flex items-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                    Compose &amp; send
                  </button>
                </div>

                {/* Hiring Details */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6">
                  {/* Candidate Card */}
                  <div className="flex items-center gap-4 p-5 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-xl border border-emerald-200">
                    <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-lg shadow-lg">
                      {data.full_name?.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-gray-800">{data.full_name}</h3>
                      <p className="text-sm text-emerald-700 font-medium">
                        {data.job_posting?.requisition?.position_title?.replace(/_/g, " ") || data.job_posting?.title || "—"}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{data.email}</p>
                    </div>
                    <span className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-full text-xs font-bold uppercase tracking-wide">
                      Hired
                    </span>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {existingOffer && (
                      <>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Salary</p>
                          <p className="text-sm font-bold text-gray-800">
                            {Number(existingOffer.salary_amount).toLocaleString()} {existingOffer.salary_currency}
                          </p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Start Date</p>
                          <p className="text-sm font-bold text-gray-800">{formatDate(existingOffer.start_date)}</p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Daily Hours</p>
                          <p className="text-sm font-bold text-gray-800">{existingOffer.daily_hours ? `${existingOffer.daily_hours} hrs/day` : "—"}</p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Probation period</p>
                          <p className="text-sm font-bold text-gray-800">{existingOffer.probation_months ? `${existingOffer.probation_months} months, review on ${formatDate(existingOffer.probation_end_date)}` : "No probation"}</p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Contract and salary review</p>
                          <p className="text-sm font-bold text-gray-800">{existingOffer.review_every_months === 12 ? "Once a year" : existingOffer.review_every_months === 6 ? "Every 6 months" : "No scheduled review"}</p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Department</p>
                          <p className="text-sm font-medium text-gray-800 capitalize">
                            {data.job_posting?.requisition?.department?.replace(/_/g, " ") || "—"}
                          </p>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Employment Type</p>
                          <p className="text-sm font-medium text-gray-800 capitalize">
                            {data.job_posting?.requisition?.employment_type?.replace(/_/g, " ") || "—"}
                          </p>
                        </div>
                      </>
                    )}
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Hired Date</p>
                      <p className="text-sm font-bold text-gray-800">{formatDate(existingOffer?.responded_at || data.updated_at)}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Application ID</p>
                      <p className="text-sm font-medium text-gray-800">#{String(data.id).padStart(4, "0")}</p>
                    </div>
                  </div>

                  {/* Job Responsibilities */}
                  {existingOffer?.job_responsibilities && (
                    <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                      <p className="text-xs text-blue-700 uppercase font-semibold mb-2">Job Responsibilities</p>
                      <p className="text-sm text-gray-700 whitespace-pre-line">{existingOffer.job_responsibilities}</p>
                    </div>
                  )}

                  {/* Additional Terms */}
                  {existingOffer?.additional_terms && (
                    <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
                      <p className="text-xs text-amber-700 uppercase font-semibold mb-2">Additional Terms</p>
                      <p className="text-sm text-gray-700">{existingOffer.additional_terms}</p>
                    </div>
                  )}

                  {/* Email Notice */}
                  <div className="flex items-center gap-3 p-4 bg-emerald-50 rounded-xl border border-emerald-200">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                      <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-emerald-800">Welcome email sent to candidate</p>
                      <p className="text-xs text-emerald-600">A congratulations email has been sent to {data.email}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* WAITING LIST STAGE */}
            {isWaitingList && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 overflow-hidden">
                <div className="px-6 py-4 border-b border-amber-100 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">Priority Waiting List</h2>
                    <p className="text-xs text-amber-600">Candidate is on the waiting list for future opportunities</p>
                  </div>
                </div>
                <div className="p-6">
                  <div className="bg-white rounded-xl p-4 border border-amber-100 mb-4">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                        <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-700 mb-1">What this means</p>
                        <ul className="text-sm text-gray-600 space-y-1">
                          <li>• Application remains active in the system</li>
                          <li>• Candidate will be contacted when a suitable position opens</li>
                          <li>• A notification email has been sent to the applicant</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                  {canUpdate && (
                  <div className="flex gap-3 pt-4 border-t border-amber-100">
                    <button
                      onClick={() => handleStatusChange("screening")}
                      disabled={isUpdating}
                      className="flex-1 py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      {isUpdating ? "Processing..." : "Reactivate Application"}
                    </button>
                    <button
                      onClick={() => handleStatusChange("rejected")}
                      disabled={isUpdating}
                      className="px-4 py-3 bg-red-50 text-red-600 border border-red-200 rounded-xl font-semibold text-sm hover:bg-red-100 transition-all disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                  )}
                </div>
              </div>
            )}

            {/* Other Stages */}
            {!isReceived && !isScreening && !isShortlisted && !isInterview && !isOffer && !isHired && !isWaitingList && !isRejected && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h2 className="text-lg font-bold text-gray-800 mb-2">{data.status?.replace(/_/g, " ")} Stage</h2>
                <p className="text-sm text-gray-500">Application is in {data.status?.replace(/_/g, " ")} stage</p>
              </div>
            )}

            {/* ── REVIEWER SCREENING FEEDBACK ──────────────────────────────
              * Independent per-reviewer feedback. Shown at every stage, so a
              * second opinion can be recorded whenever it is formed. */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-800">Reviewer Screening Feedback</h2>
                    <p className="text-xs text-gray-500">Each reviewer records their own independent assessment</p>
                  </div>
                </div>
                {reviewsMeta?.total > 0 && (
                  <span className="px-3 py-1 bg-teal-100 text-teal-700 rounded-full text-xs font-semibold flex-shrink-0">
                    {reviewsMeta.total} review{reviewsMeta.total === 1 ? "" : "s"}
                  </span>
                )}
              </div>

              {/* Aggregate across all reviewers */}
              {reviewsMeta?.total > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-4 bg-gray-50/60 border-b border-gray-100">
                  <div>
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Average</p>
                    <p className="text-lg font-bold text-amber-500">{reviewsMeta.average_rating || 0} <span className="text-xs text-gray-400">/ 5</span></p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Recommend</p>
                    <p className="text-lg font-bold text-emerald-600">{reviewsMeta.recommended || 0}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Not Recommend</p>
                    <p className="text-lg font-bold text-red-500">{reviewsMeta.not_recommended || 0}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Flagged to HR</p>
                    <p className="text-lg font-bold text-orange-500">{reviewsMeta.flagged_to_hr || 0}</p>
                  </div>
                </div>
              )}

              {/* This reviewer's own feedback */}
              {(canCreate || canUpdate) && (
                <div className="p-6 space-y-5 border-b border-gray-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center text-teal-700 font-bold text-[10px] flex-shrink-0">
                      {(user?.name || "?").split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                    </div>
                    <p className="text-xs text-gray-500">
                      Reviewing as <span className="font-semibold text-gray-800">{user?.name || "current user"}</span>
                      {reviewsMeta?.my_review_id ? " — editing your existing review" : ""}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-600 mb-2">Rating <span className="text-red-400">*</span></p>
                    <div className="flex items-center gap-3">
                      <StarRating value={reviewForm.rating} onChange={(n) => setReviewForm((p) => ({ ...p, rating: n }))} />
                      <span className="text-xs text-gray-400">{reviewForm.rating ? `${reviewForm.rating} / 5` : "Not rated yet"}</span>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-600 mb-2">Recommendation <span className="text-red-400">*</span></p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={() => setReviewForm((p) => ({ ...p, recommendation: "up" }))}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
                          reviewForm.recommendation === "up"
                            ? "bg-emerald-50 border-emerald-300 text-emerald-700 ring-2 ring-emerald-100"
                            : "bg-white border-gray-200 text-gray-600 hover:border-emerald-300"
                        }`}
                      >
                        <span className="text-base">👍</span> Recommend
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewForm((p) => ({ ...p, recommendation: "down" }))}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
                          reviewForm.recommendation === "down"
                            ? "bg-red-50 border-red-300 text-red-700 ring-2 ring-red-100"
                            : "bg-white border-gray-200 text-gray-600 hover:border-red-300"
                        }`}
                      >
                        <span className="text-base">👎</span> Not Recommend
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-600 mb-2">Comment</p>
                    <textarea
                      value={reviewForm.comment}
                      onChange={(e) => setReviewForm((p) => ({ ...p, comment: e.target.value }))}
                      rows={4}
                      maxLength={5000}
                      placeholder="Your assessment of this candidate — strengths, concerns, anything the panel should know…"
                      className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white outline-none transition-colors placeholder-gray-400"
                    />
                  </div>

                  <label className="flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all bg-white border-gray-200 hover:border-orange-300">
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={reviewForm.flagged_to_hr}
                      onChange={(e) => setReviewForm((p) => ({ ...p, flagged_to_hr: e.target.checked }))}
                    />
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${reviewForm.flagged_to_hr ? "bg-orange-500 border-orange-500" : "border-gray-300"}`}>
                      {reviewForm.flagged_to_hr && (
                        <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    <span className={`text-sm ${reviewForm.flagged_to_hr ? "text-orange-700 font-medium" : "text-gray-700"}`}>
                      Flag this applicant for HR attention
                    </span>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveReview}
                      disabled={isSavingReview}
                      className="flex-1 py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      {isSavingReview ? "Saving..." : reviewsMeta?.my_review_id ? "Update My Review" : "Submit My Review"}
                    </button>
                    {reviewsMeta?.my_review_id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(reviewsMeta.my_review_id)}
                        className="px-4 py-3 bg-red-50 text-red-600 border border-red-200 rounded-xl font-semibold text-sm hover:bg-red-100 transition-all"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Every reviewer's feedback, newest first */}
              <div className="p-6">
                {reviews.length > 0 ? (
                  <div className="space-y-3">
                    {reviews.map((rev) => {
                      const isMine = rev.reviewer_id === user?.id;
                      const reviewerName = rev.reviewer?.name || "Unknown reviewer";
                      return (
                        <div key={rev.id} className={`p-4 rounded-xl border ${isMine ? "bg-teal-50/40 border-teal-200" : "bg-gray-50 border-gray-200"}`}>
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-600 font-bold text-[10px] flex-shrink-0">
                                {reviewerName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-gray-800 truncate">
                                  {reviewerName}
                                  {isMine && <span className="ml-2 px-1.5 py-0.5 bg-teal-100 text-teal-700 rounded text-[9px] font-bold uppercase">You</span>}
                                </p>
                                <p className="text-[10px] text-gray-400">{formatDateTime(rev.created_at)}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <StarRating value={rev.rating || 0} size="w-4 h-4" />
                              {rev.recommendation === "up" && (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-semibold">👍 Recommend</span>
                              )}
                              {rev.recommendation === "down" && (
                                <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-[10px] font-semibold">👎 Not Recommend</span>
                              )}
                              {rev.flagged_to_hr && (
                                <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-[10px] font-semibold">⚑ Flagged to HR</span>
                              )}
                            </div>
                          </div>
                          {rev.comment && (
                            <p className="text-sm text-gray-700 leading-relaxed mt-3 whitespace-pre-line">{rev.comment}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <p className="text-sm text-gray-500">No reviewer feedback yet</p>
                    <p className="text-xs text-gray-400 mt-1">Be the first to record an assessment for this applicant.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">

            {/* Match Analysis */}
            {(() => {
              const posting = data.job_posting || data.jobPosting;
              const reqs = posting?.requirements || [];
              const reqExp = posting?.requisition?.experience_years;
              const metReqs = data.met_requirements || [];
              if (reqs.length === 0 && !reqExp) return null;

              const totalItems = reqs.length + (reqExp ? 1 : 0);
              const expMet = reqExp ? (data.total_experience_years || 0) >= reqExp : false;
              const metCount = metReqs.length + (expMet ? 1 : 0);
              const matchPct = totalItems > 0 ? Math.round((metCount / totalItems) * 100) : 0;
              const pctColor = matchPct >= 80 ? "text-emerald-600" : matchPct >= 50 ? "text-amber-600" : "text-red-600";
              const barColor = matchPct >= 80 ? "bg-emerald-500" : matchPct >= 50 ? "bg-amber-500" : "bg-red-400";

              return (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-700">Match Analysis</h3>
                    <span className={`text-lg font-black ${pctColor}`}>{matchPct}%</span>
                  </div>

                  {/* Progress ring */}
                  <div className="flex items-center gap-4 mb-4">
                    <div className="relative w-14 h-14">
                      <svg className="transform -rotate-90" width={56} height={56}>
                        <circle cx={28} cy={28} r={23} stroke="currentColor" strokeWidth={5} fill="transparent" className="text-gray-100" />
                        <circle cx={28} cy={28} r={23} stroke="currentColor" strokeWidth={5} fill="transparent"
                          strokeDasharray={23 * 2 * Math.PI} strokeDashoffset={23 * 2 * Math.PI - (matchPct / 100) * 23 * 2 * Math.PI}
                          className={pctColor} strokeLinecap="round" />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[10px] font-black text-gray-800">{metCount}/{totalItems}</span>
                      </div>
                    </div>
                    <div>
                      <p className={`text-xs font-bold ${pctColor}`}>{matchPct >= 80 ? "Strong Match" : matchPct >= 50 ? "Partial Match" : "Low Match"}</p>
                      <p className="text-[10px] text-gray-400">{metCount} of {totalItems} requirements met</p>
                    </div>
                  </div>

                  {/* Requirement items */}
                  <div className="space-y-1.5">
                    {reqExp > 0 && (
                      <div className="flex items-center gap-2 text-xs">
                        <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${expMet ? "bg-emerald-500" : "bg-gray-200"}`}>
                          {expMet && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                        </div>
                        <span className={expMet ? "text-emerald-700" : "text-gray-500"}>{reqExp}+ years experience</span>
                        <span className="text-[9px] text-gray-400 ml-auto">({data.total_experience_years || 0}yr)</span>
                      </div>
                    )}
                    {reqs.map((req, i) => {
                      const met = metReqs.includes(req);
                      return (
                        <div key={i} className="flex items-center gap-2 text-xs">
                          <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${met ? "bg-emerald-500" : "bg-gray-200"}`}>
                            {met && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                          </div>
                          <span className={met ? "text-emerald-700" : "text-gray-500"}>{req}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Candidate Info */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Candidate Info</h3>
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-gray-500 mb-1">Full Name</p>
                  <p className="text-sm font-medium text-gray-800">{data.full_name}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Contact</p>
                  <p className="text-sm font-medium text-gray-800">{data.contact_number || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Email</p>
                  <p className="text-sm font-medium text-gray-800">{data.email || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Address</p>
                  <p className="text-sm text-gray-700">{data.current_address || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Origin</p>
                  <p className="text-sm text-gray-700">{data.place_of_origin || "—"}</p>
                </div>
              </div>
            </div>

             {/* Candidate Pools */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-gray-700">Candidate Pools</h3>
                <button onClick={() => { setShowPoolModal(true); fetchAvailablePools(); }}
                  className="p-1 text-teal-600 hover:bg-teal-50 rounded-lg transition-colors" title="Add to Pool">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              </div>
              {candidatePools.length > 0 ? (
                <div className="space-y-2">
                  {candidatePools.map((pool) => (
                    <div key={pool.member_id} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg group">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-md bg-teal-100 flex items-center justify-center flex-shrink-0">
                          <svg className="w-3 h-3 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-gray-800 truncate">{pool.name}</p>
                          <p className="text-[10px] text-gray-400 capitalize">{pool.category}</p>
                        </div>
                      </div>
                      <button onClick={() => handleRemoveFromPool(pool.member_id)}
                        className="p-1 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all" title="Remove">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 text-center py-2">Not in any pool</p>
              )}
            </div>

            {/* Add to Pool Modal */}
            {showPoolModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
                  <div className="px-5 py-4 bg-teal-50 border-b border-teal-100">
                    <h3 className="text-sm font-bold text-gray-800">Add to Candidate Pool</h3>
                  </div>
                  <div className="p-5 space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Select Pool</label>
                      <select value={selectedPoolId} onChange={(e) => setSelectedPoolId(e.target.value)}
                        className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white outline-none">
                        <option value="">Choose a pool...</option>
                        {availablePools
                          .filter((p) => !candidatePools.some((cp) => cp.id === p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>{p.name} ({p.category})</option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Notes (Optional)</label>
                      <textarea value={poolNotes} onChange={(e) => setPoolNotes(e.target.value)} rows={2}
                        placeholder="Why add this candidate to the pool?"
                        className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
                    </div>
                  </div>
                  <div className="px-5 py-4 bg-gray-50 flex justify-end gap-2 border-t border-gray-100">
                    <button onClick={() => { setShowPoolModal(false); setSelectedPoolId(""); setPoolNotes(""); }}
                      className="px-4 py-2 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50">Cancel</button>
                    <button onClick={handleAddToPool} disabled={!selectedPoolId}
                      className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-xl hover:bg-teal-700 disabled:opacity-50">Add to Pool</button>
                  </div>
                </div>
              </div>
            )}
            
            {/* Education */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Education</h3>
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-gray-500 mb-1">Level</p>
                  <p className="text-sm font-medium text-gray-800 capitalize">{data.education_level?.replace(/_/g, " ") || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Field of Study</p>
                  <p className="text-sm text-gray-700">{data.field_of_study || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Institution</p>
                  <p className="text-sm text-gray-700">{data.institution_name || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Experience</p>
                  <p className="text-sm font-medium text-gray-800">{data.total_experience_years || 0} years</p>
                </div>
              </div>
            </div>

            {/* Email Status */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-gray-700">Email Status</h3>
                <button onClick={fetchEmailLogs} className="text-xs text-teal-600 hover:text-teal-700 transition-all" title="Refresh">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                </button>
              </div>
              {emailLogs.length > 0 ? (
                <div className="space-y-2.5">
                  {emailLogs.map((log) => (
                    <div key={log.id} className="p-2.5 bg-gray-50 rounded-xl border border-gray-100">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <p className="text-xs font-medium text-gray-800 leading-tight flex-1 truncate" title={log.subject}>
                          {log.subject || log.mailable_class?.split("\\").pop()}
                        </p>
                        <span className={`flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          log.status === "sent" ? "bg-emerald-100 text-emerald-700" :
                          log.status === "failed" ? "bg-red-100 text-red-700" :
                          "bg-amber-100 text-amber-700"
                        }`}>
                          {log.status === "sent" ? "Sent" : log.status === "failed" ? "Failed" : "Queued"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {log.status === "sent" && (
                          <svg className="w-3 h-3 text-emerald-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                        {log.status === "failed" && (
                          <svg className="w-3 h-3 text-red-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )}
                        {log.status === "queued" && (
                          <svg className="w-3 h-3 text-amber-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        )}
                        <p className="text-[10px] text-gray-500">
                          {log.status === "sent" && log.sent_at ? formatDateTime(log.sent_at) :
                           log.status === "failed" && log.failed_at ? formatDateTime(log.failed_at) :
                           formatDateTime(log.created_at)}
                        </p>
                      </div>
                      {log.status === "failed" && log.error_message && (
                        <p className="text-[10px] text-red-500 mt-1 truncate" title={log.error_message}>{log.error_message}</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4">
                  <svg className="w-8 h-8 text-gray-300 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <p className="text-xs text-gray-400">No emails sent yet</p>
                </div>
              )}
            </div>

             {/* Documents Quick Access */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-gray-700">Documents</h3>
                <span className="px-2 py-0.5 bg-teal-100 text-teal-700 rounded-full text-xs font-medium">
                  {documents?.length || 0}
                </span>
              </div>
              {documents && documents.length > 0 ? (
                <div className="space-y-2">
                  {documents.slice(0, 3).map((doc) => {
                    const docType = DOCUMENT_TYPES[doc.document_type] || { label: doc.document_type, color: "gray" };
                    const docColors = COLOR_STYLES[docType.color];
                    return (
                      <button
                        key={doc.id}
                        onClick={() => openDocument(doc)}
                        className="w-full p-2 bg-gray-50 hover:bg-gray-100 rounded-lg flex items-center gap-2 transition-all text-left"
                      >
                        <div className={`w-8 h-8 rounded-lg ${docColors.icon} flex items-center justify-center flex-shrink-0`}>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={docType.icon || "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"} />
                          </svg>
                        </div>
                        <span className="text-sm text-gray-700 truncate flex-1">{docType.label}</span>
                        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      </button>
                    );
                  })}
                  {documents.length > 3 && (
                    <button
                      onClick={() => setActiveTab("documents")}
                      className="w-full py-2 text-sm text-teal-600 hover:bg-teal-50 rounded-lg transition-all"
                    >
                      View all {documents.length} documents →
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-center py-4">
                  <p className="text-sm text-gray-500">No documents uploaded</p>
                </div>
              )}
            </div>

            {/* Timeline */}
            <div className="bg-gradient-to-br from-teal-500 to-teal-600 rounded-2xl shadow-sm p-5 text-white">
              <h3 className="text-sm font-semibold mb-4">Timeline</h3>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-xs text-teal-100">Applied</span>
                  <span className="text-xs font-medium">{formatDate(data.created_at)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-teal-100">Last Updated</span>
                  <span className="text-xs font-medium">{formatDate(data.updated_at)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-teal-100">Application ID</span>
                  <span className="text-xs font-medium">#{String(data.id).padStart(4, "0")}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL INFO TAB */}
      {activeTab === "full-info" && (
        <div className="space-y-6">
          {/* Personal Information */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Personal Information</h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Full Name</p>
                  <p className="text-sm font-medium text-gray-800">{data.full_name}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Contact Number</p>
                  <p className="text-sm font-medium text-gray-800">{data.contact_number || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Email</p>
                  <p className="text-sm font-medium text-gray-800">{data.email || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Date of Birth</p>
                  <p className="text-sm font-medium text-gray-800">{formatDate(data.date_of_birth)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Place of Origin</p>
                  <p className="text-sm text-gray-700">{data.place_of_origin || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Current Address</p>
                  <p className="text-sm text-gray-700">{data.current_address || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Tazkira Number</p>
                  <p className="text-sm font-medium text-gray-800" data-no-i18n>{data.national_id || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Gender</p>
                  <p className="text-sm text-gray-700">{data.gender === "male" ? "Male" : data.gender === "female" ? "Female" : "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Native Language</p>
                  <p className="text-sm text-gray-700" dir="auto" data-no-i18n>{data.native_language || "—"}</p>
                </div>
              </div>
              <div className="mt-6">
                <p className="text-xs text-gray-500 uppercase font-semibold mb-2">Introduction</p>
                <div className="p-4 bg-gray-50 rounded-xl">
                  <p className="text-sm text-gray-700 leading-relaxed">{data.introduction || "No introduction provided"}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Social Media */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Social Media</h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: "Facebook", value: data.facebook, icon: "M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z" },
                  { label: "Instagram", value: data.instagram, icon: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" },
                  { label: "Twitter/X", value: data.twitter_x, icon: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" },
                  { label: "YouTube", value: data.youtube, icon: "M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" },
                ].map((item) => {
                  const href = socialUrl(item.label, item.value);
                  // Same tile either way; only a usable value becomes a link,
                  // so "Not provided" is never clickable.
                  const inner = (
                    <>
                      <div className={`w-8 h-8 rounded-lg bg-white flex items-center justify-center flex-shrink-0 ${
                        href ? "group-hover:bg-blue-50" : ""}`}>
                        <svg className={`w-4 h-4 ${href ? "text-gray-600 group-hover:text-blue-600" : "text-gray-400"}`}
                          fill="currentColor" viewBox="0 0 24 24">
                          <path d={item.icon} />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">{item.label}</p>
                        <p className={`text-sm font-medium truncate ${
                          href ? "text-blue-600 group-hover:text-blue-700 group-hover:underline" : "text-gray-400"}`}>
                          {item.value || "Not provided"}
                        </p>
                      </div>
                      {href && (
                        <svg className="w-3.5 h-3.5 text-gray-400 group-hover:text-blue-600 flex-shrink-0"
                          fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                      )}
                    </>
                  );

                  return href ? (
                    <a
                      key={item.label}
                      href={href}
                      target="_blank"
                      // noopener: without it the opened page can reach back
                      // through window.opener and navigate this tab. These are
                      // URLs typed by an applicant, so they are untrusted.
                      rel="noopener noreferrer"
                      title={`Open ${item.label} — ${href}`}
                      className="group flex items-center gap-3 p-3 bg-gray-50 rounded-xl hover:bg-blue-50/60 transition-colors"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div key={item.label} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                      {inner}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Motivation & Skills */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Motivation & Skills</h2>
            </div>
            <div className="p-6 space-y-6">
              <div>
                <p className="text-xs text-gray-500 uppercase font-semibold mb-2">Motivation for This Role</p>
                <div className="p-4 bg-gray-50 rounded-xl">
                  <p className="text-sm text-gray-700 leading-relaxed">{data.motivation || "No motivation provided"}</p>
                </div>
              </div>
              {data.unique_skill && data.unique_skill.length > 0 && (
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-2">Unique Skills</p>
                  <div className="flex flex-wrap gap-2">
                    {data.unique_skill.map((skill, idx) => (
                      <span key={idx} className="px-3 py-1 bg-teal-100 text-teal-700 rounded-full text-sm">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Application Answers — everything else the applicant wrote */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Application Answers</h2>
            </div>
            <div className="p-6 space-y-6">
              {[
                  { title: "About Wifaq", items: [{ q: "Your key talents and skills", v: data.key_skills }, { q: "How did you hear about Wifaq?", v: howHeardText(data.how_heard) }, { q: "What do you know about the Wifaq Educational and Academic Network?", v: data.about_wifaq }, { q: "Do you know anyone at Wifaq?", v: data.known_person }] },
                  { title: "Values & attitude", items: [{ q: "A student is persistently disruptive in class and shows little interest in learning. What do you do?", v: scenarioText(data.scenario_answer) }, { q: "How do you define responsibility?", v: data.responsibility_definition }, { q: "Describe a time you went beyond your basic duty", v: data.beyond_duty_example }] },
                  { title: "Life principles & self-discipline", items: [{ q: "Who or what inspires you most in life?", v: data.inspiration }, { q: "What are your core principles and values?", v: data.life_principles }, { q: "How do you manage your time and daily work?", v: data.time_management }] },
                  { title: "Vision & awareness", items: [{ q: "What are the two major problems in the world today that you think need to be solved?", v: data.world_problems }, { q: "What is one major problem in Afghanistan that must be solved?", v: data.afghanistan_problem }, { q: "What are the two things you think you can do to bring positive change to the world?", v: data.positive_change }] },
                  { title: null, items: [{ q: "Additional Comments", v: data.notes }] },
                ].map((g, gi) => (
                <div key={gi}>
                  {g.title && <h3 className="text-sm font-bold text-indigo-700 mb-3">{g.title}</h3>}
                  <div className="space-y-3">
                    {g.items.map((it) => (
                      <div key={it.q}>
                        <p className="text-xs text-gray-500 font-semibold mb-1">{it.q}</p>
                        <div className="p-3 bg-gray-50 rounded-xl">
                          {it.v
                            ? <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line break-words" dir="auto">{it.v}</p>
                            : <p className="text-sm text-gray-400 italic">Not answered</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Education */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Education</h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Education Level</p>
                  <p className="text-sm font-medium text-gray-800 capitalize">{data.education_level?.replace(/_/g, " ") || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Field of Study</p>
                  <p className="text-sm text-gray-700">{data.field_of_study || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Institution Name</p>
                  <p className="text-sm text-gray-700">{data.institution_name || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase font-semibold mb-1">Total Experience</p>
                  <p className="text-sm font-medium text-gray-800">{data.total_experience_years || 0} years</p>
                </div>
              </div>
            </div>
          </div>

          {/* Work Experience */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-100 text-cyan-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Work Experience</h2>
            </div>
            <div className="p-6">
              {data.work_experiences && data.work_experiences.length > 0 ? (
                <div className="space-y-4">
                  {data.work_experiences.map((exp, idx) => (
                    <div key={idx} className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-800">{exp.job_title}</p>
                          <p className="text-sm text-gray-600">{exp.company_name}</p>
                        </div>
                        <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded">{exp.duration}</span>
                      </div>
                      <p className="text-sm text-gray-700">{exp.responsibilities}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500 text-center py-4">No work experience provided</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DOCUMENTS TAB */}
      {activeTab === "documents" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-gray-800">Uploaded Documents</h2>
            </div>
            <span className="px-3 py-1 bg-teal-100 text-teal-700 rounded-full text-sm font-medium">
              {documents?.length || 0} documents
            </span>
          </div>
          <div className="p-6">
            {documents && documents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {documents.map((doc) => {
                  const docType = DOCUMENT_TYPES[doc.document_type] || { label: doc.document_type, icon: "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z", color: "gray" };
                  const docColors = COLOR_STYLES[docType.color];
                  return (
                    <div key={doc.id} className={`p-4 rounded-xl border ${docColors.border} ${docColors.bg} hover:shadow-md transition-all`}>
                      <div className="flex items-start gap-3">
                        <div className={`w-12 h-12 rounded-xl ${docColors.icon} flex items-center justify-center flex-shrink-0`}>
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={docType.icon} />
                          </svg>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-800">{docType.label}</p>
                          <p className="text-xs text-gray-500 mt-1">Uploaded: {formatDateTime(doc.uploaded_at)}</p>
                          <button
                            onClick={() => openDocument(doc)}
                            className={`mt-3 w-full py-2 px-3 ${docColors.btn} text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-all`}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                            View Document
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-700 mb-1">No Documents</h3>
                <p className="text-sm text-gray-500">No documents have been uploaded for this application</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {(() => {
                  const docType = DOCUMENT_TYPES[viewingDoc.document_type] || { label: viewingDoc.document_type, color: "gray" };
                  const docColors = COLOR_STYLES[docType.color];
                  return (
                    <div className={`w-10 h-10 rounded-lg ${docColors.icon} flex items-center justify-center`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={docType.icon || "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"} />
                      </svg>
                    </div>
                  );
                })()}
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">
                    {(() => {
                      const docType = DOCUMENT_TYPES[viewingDoc.document_type];
                      return docType?.label || viewingDoc.document_type;
                    })()}
                  </h3>
                  <p className="text-sm text-gray-500">Uploaded: {formatDateTime(viewingDoc.uploaded_at)}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={getDocumentUrl(viewingDoc.file_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-medium hover:bg-teal-700 transition-all flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                  Open in New Tab
                </a>
                <button
                  onClick={closeDocument}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Modal Body - Document Preview */}
            <div className="flex-1 overflow-auto bg-gray-100 p-4 flex items-center justify-center">
              {viewingDoc.file_url?.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={getDocumentUrl(viewingDoc.file_url)}
                  className="w-full h-full min-h-[500px] rounded-lg bg-white"
                  title="Document Preview"
                />
              ) : viewingDoc.file_url?.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                <img
                  src={getDocumentUrl(viewingDoc.file_url)}
                  alt="Document"
                  className="max-w-full max-h-[70vh] rounded-lg shadow-lg"
                />
              ) : viewingDoc.document_type === "voice_introduction" || viewingDoc.file_url?.match(/\.(webm|ogg|m4a|mp3|wav|aac)$/i) ? (
                <div className="w-full max-w-xl text-center p-8 bg-white rounded-xl shadow-sm">
                  <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-10 h-10 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0M12 18v3m-3 0h6" /></svg>
                  </div>
                  <p className="text-gray-700 font-medium mb-4">Voice Introduction</p>
                  <audio controls src={getDocumentUrl(viewingDoc.file_url)} className="w-full" />
                </div>
              ) : (
                <div className="text-center p-8">
                  <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <p className="text-gray-600 mb-4">This file type cannot be previewed directly</p>
                  <a
                    href={getDocumentUrl(viewingDoc.file_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-all"
                  >
                    Download/View File
                  </a>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
              <p className="text-sm text-gray-500">
                File: {viewingDoc.file_url?.split('/').pop()}
              </p>
              <button
                onClick={closeDocument}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-300 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {inviteOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form onSubmit={sendInvite} className="bg-white rounded-xl shadow-xl w-full max-w-lg">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-800">
                {APPLICANT_EMAIL_TEMPLATES.find((t) => t.key === inviteForm.template)?.button || "Email applicant"}
              </h3>
              <p className="text-xs text-gray-500 mt-1">To {data.full_name}{data.email ? ` · ${data.email}` : ""}</p>
            </div>
            <div className="px-5 py-4 space-y-3 max-h-[60vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Subject</label>
                <input type="text" required maxLength={200} value={inviteForm.subject}
                  onChange={(e) => setInviteForm((f) => ({ ...f, subject: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Message</label>
                <textarea rows={7} required maxLength={10000} value={inviteForm.message}
                  onChange={(e) => setInviteForm((f) => ({ ...f, message: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Date &amp; time <span className="text-red-500">*</span></label>
                  <input type="datetime-local" required value={inviteForm.event_at}
                    onChange={(e) => setInviteForm((f) => ({ ...f, event_at: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Location</label>
                  <input type="text" maxLength={255} value={inviteForm.location}
                    onChange={(e) => setInviteForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Wifaq main campus, Hall 2"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500" />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex justify-end gap-2 rounded-b-xl">
              <button type="button" onClick={() => setInviteOpen(false)} disabled={sendingInvite}
                className="px-4 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-200 rounded-lg">
                Cancel
              </button>
              <button type="submit" disabled={sendingInvite}
                className="px-4 py-1.5 text-xs font-medium text-white bg-teal-600 rounded-lg disabled:opacity-50">
                {sendingInvite ? "Sending..." : "Send email"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showWelcomeCompose && (
        <OnboardingWelcomeModal
          applicationId={id}
          initialName={data.full_name}
          onClose={() => setShowWelcomeCompose(false)}
        />
      )}
    </div>
  );
}
