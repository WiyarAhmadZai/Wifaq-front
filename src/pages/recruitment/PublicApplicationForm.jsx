import { useState, useEffect, useRef } from "react";
import { get, post, peekCache } from "../../api/axios";
import Swal from "sweetalert2";
import { DateField } from "../../components/hr/HrUI";
import Select2 from "../../components/hr/Select2";

/* ── i18n ─────────────────────────────────────────────────────────────────
 * Three languages: English (en), Pashto (ps), Dari (fa). Pashto & Dari are
 * RTL and rendered with the Vazirmatn font (loaded in index.html).
 * t(key, vars) → translated string with {placeholder} interpolation.
 */
const RTL_FONT = "Vazirmatn, 'Noto Naskh Arabic', Tahoma, Arial, sans-serif";
// The recruitment-process explainer the old Google Form linked to — shown above
// the form so applicants read it before they start. Empty hides the notice.
const RECRUITMENT_INFO_URL = "";
const LANGS = [
  { code: "en", label: "English" },
  { code: "ps", label: "پښتو" },
  { code: "fa", label: "دری" },
];

const L = {
  en: {
    now_hiring: "Now Hiring", hero_title: "Join the Wifaq Family",
    recruit_info: "For more information about the recruitment process at Wifaq, read this before you apply.", recruit_info_link: "Read about the recruitment process",
    hero_desc: "We're building a team that inspires the next generation. Complete the form below and our recruitment team will be in touch with the next steps.",
    step_of: "Step {x} of {y}:",
    step1: "Position", step1d: "Choose the role you're applying for",
    step2: "Job Details", step2d: "Everything about the role you picked",
    step3: "About You", step3d: "Personal information & introduction",
    step4: "Social", step4d: "Social media profiles (optional)",
    step5: "Motivation", step5d: "Why this role and what you bring",
    step6: "Education", step6d: "Your educational background",
    step7: "Experience", step7d: "Work history & responsibilities",
    step8: "Documents", step8d: "Upload your CV and credentials",
    step9: "Talents", step9d: "Your key skills and languages",
    step10: "About Wifaq", step10d: "How you know us",
    step11: "Values", step11d: "How you think and work",
    step12: "Vision & Awareness", step12d: "How you see the world",
    world_problems: "What are the two major problems in the world today that you think need to be solved?", ph_world_problems: "Name two and briefly explain each",
    afghanistan_problem: "What is one major problem in Afghanistan that must be solved?", ph_afghanistan_problem: "The single issue you believe matters most",
    positive_change: "What are the two things you think you can do to bring positive change to the world?", ph_positive_change: "Two concrete actions you can personally take",
    key_skills: "Your key talents and skills", ph_key_skills: "Practical, artistic, drawing, storytelling, communication, management, IT, languages, or anything else useful in education",
    how_heard: "How did you hear about Wifaq?", hh_social: "Social media", hh_friend: "Friend or acquaintance",
    hh_ad: "Job advertisement", hh_site: "Wifaq website", hh_other: "Other", select_one: "Select one...",
    about_wifaq: "What do you know about the Wifaq Educational and Academic Network?", ph_about_wifaq: "Anything you know about Wifaq, its activities or its approach",
    known_person: "Do you know anyone at Wifaq?", ph_known_person: "If yes, give the name and the relationship. If not, write \u201cNo\u201d.",
    scenario_q: "A student is persistently disruptive in class and shows little interest in learning. What do you do?",
    sc_a: "Take firm disciplinary action to keep order in the class",
    sc_b: "Try to understand the root cause of the student\u2019s behaviour",
    sc_c: "Involve the parents or guardians to address the issue",
    sc_d: "Change my teaching approach to connect better with the student",
    responsibility_def: "How do you define responsibility?", ph_responsibility: "2\u20133 sentences",
    beyond_duty: "Describe a time you went beyond your basic duty", ph_beyond_duty: "About 50 words",
    optional_block: "Life principles & self-discipline",
    optional_hint: "This part is optional, but answering helps us know you better.",
    inspiration: "Who or what inspires you most in life?", ph_inspiration: "A person, a book, an event \u2014 anything",
    life_principles: "What are your core principles and values?", ph_life_principles: "The beliefs and principles that guide your daily life",
    time_management: "How do you manage your time and daily work?", ph_time_management: "Self-discipline, daily habits, and how you manage your time",
    jd_overview: "Job Overview", jd_description: "Job Description", jd_requirements: "Requirements & Qualifications",
    jd_department: "Department", jd_employment: "Employment Type", jd_location: "Location",
    jd_institution: "Institution", jd_branch: "Branch",
    jd_positions: "Open Positions", jd_experience: "Experience Required", jd_deadline: "Application Deadline",
    jd_reporting: "Reports To", jd_posted: "Posted On", jd_position_title: "Position Title",
    jd_no_desc: "No detailed description was provided for this position.",
    jd_no_req: "No specific requirements were listed for this position.",
    jd_note: "Read through the details below. When you're ready, continue to start your application.",
    jd_change: "Choose a different position", jd_apply: "Apply for this Position",
    jd_closed: "The application deadline for this position has passed.",
    jd_none: "Please go back and select a position first.",
    jd_min_yrs: "{n}+ years", jd_n_positions: "{n} position(s)", jd_not_specified: "Not specified",
    full_name: "Full Name", contact_number: "Contact Number", email: "Email",
    national_id: "Tazkira Number", ph_national_id: "Optional — helps us find your earlier application",
    dob: "Date of Birth", current_address: "Current Address", place_of_origin: "Place of Origin",
    gender: "Gender", male: "Male", female: "Female", native_language: "Native Language", ph_language: "e.g. Pashto, Dari, English",
    introduction: "Introduce Yourself",
    introduction_hint: "Write about yourself, your family and social background, and your path of growth. How did you grow up, and what experiences have shaped you?",
    social_note: "These fields are optional. Share what you're comfortable with.",
    why_role: "Why do you want this role?",
    why_role_hint: "What draws you to this position, and to Wifaq in particular?",
    unique_skills: "What distinctive skill or quality do you bring to the Wifaq team?",
    unique_skills_hint: "Anything that sets you apart — a craft, a way of working, an ability others rely on you for.",
    add_skill: "Add Skill", skill_n: "Skill {n}",
    education_level: "Education Level", field_of_study: "Field of Study", institution: "Institution Name",
    total_exp: "Total Experience (Years)", experience_n: "Experience {n}",
    company: "Company Name", job_title: "Job Title", duration: "Duration (e.g. 2020 - 2022)",
    responsibilities: "Key responsibilities", add_experience: "+ Add Work Experience",
    job_requirements: "Job Requirements", req_note: "Check the requirements you meet for this position.",
    max_file: "Max 10MB — PDF, JPG, PNG", upload: "Upload", change: "Change",
    review: "Review Summary", years: "{n} years",
    s_job: "Job Posting", s_applicant: "Applicant", s_email: "Email", s_contact: "Contact", s_education: "Education", s_experience: "Experience",
    back: "Back", continue: "Continue", submit: "Submit Application", submitting: "Submitting…",
    open_positions: "{n} Open Positions", open_position: "{n} Open Position", choose_role: "Choose the role that matches your skills.",
    search_positions: "Search positions…", no_match: 'No positions match "{q}"', clear_search: "Clear search",
    filter_location: "Location", filter_institution: "Institution", filter_branch: "Branch",
    all_locations: "All locations", all_institutions: "All institutions", all_branches: "All branches",
    clear_filters: "Clear filters", no_filter_match: "No positions match the selected filters",
    showing_of: "Showing {n} of {total}",
    no_positions: "No open positions at the moment", check_back: "Please check back soon — we post new opportunities regularly.",
    closed: "Closed", closes_today: "Closes today", days_left: "{n} days left", day_left: "1 day left", closes_on: "Closes {d}",
    no_deadline: "Open — no deadline",
    n_open: "{n} open", n_yrs: "{n}+ yrs",
    received_title: "Application Received", thank_you: "Thank you for applying to Wifaq.",
    received_body: "We've received your application and our recruitment team will review it shortly. If your profile is a match, we'll reach out to you by email or phone to schedule the next steps.",
    reference_id: "Reference ID", submit_another: "Submit Another Application",
    portal: "Careers · Application Portal", secure: "Secure & private", loading: "Loading career opportunities…",
    rights: "© {y} Wifaq. All rights reserved.", confidential: "Your information is handled in confidence and used only for recruitment.",
    select_edu: "Select Education Level", edu_g12: "Grade 12 / Baccalaureate", edu_dip: "Diploma / Post-baccalaureate",
    edu_ba: "Bachelor's Degree", edu_ma: "Master's Degree", edu_phd: "Doctorate", edu_other: "Other",
    doc_cv: "CV / Resume", doc_edu: "Educational Documents", doc_id: "ID / Tazkira / Passport", doc_work: "Work Samples",
    ph_name: "e.g. Ahmad Rahimi", ph_phone: "e.g. +93 770 123 456", ph_email: "e.g. ahmad@example.com",
    ph_address: "Full address", ph_origin: "City / Province", ph_intro: "Where you grew up, your family and community, the turning points that shaped you…",
    ph_profile: "Profile URL", ph_username: "@username", ph_channel: "Channel URL",
    ph_motivation: "Share your motivation, what excites you about the role, and what makes you a great fit…",
    ph_field: "e.g. Computer Science", ph_institution: "University / School name",
    e_job: "Please select a job posting", e_name: "Full name is required", e_phone: "Contact number is required",
    e_email: "Email is required", e_dob: "Date of birth is required", e_address: "Current address is required",
    e_origin: "Place of origin is required", e_intro: "Please introduce yourself", e_motivation: "Motivation is required",
    e_edu: "Education level is required", e_field: "Field of study is required", e_institution: "Institution name is required",
    e_required: "{x} is required", e_email_invalid: "Please enter a valid email address (e.g. name@example.com)", e_dob_future: "Date of birth must be before today", e_too_long: "{x} is too long (maximum {n} characters)", e_exp_incomplete: "Experience {n}: fill in company, job title and duration, or remove this entry", e_exp_years: "Years of experience must be 0 or more", draft_restored: "Your unfinished application was restored. Files and the voice recording need to be added again.", file_too_large: "File too large", max_size: "Maximum file size is 10MB.",
    submit_failed: "Submission failed", went_wrong: "Something went wrong. Please try again.",
    motivation_title: "Motivation & Self-Introduction",
    additional_comments: "Additional Comments", ph_comments: "Anything else you'd like us to know…",
    step_voice: "Your Voice", step_voiced: "Answer out loud, in your own words",
    voice_q: "Say in your own voice and words: what are the skills and character traits that make the best candidate for this job?",
    voice_hint: "Speak naturally — there is no script and no right answer. Two to three minutes is plenty.",
    voice_why: "This recording lets us get a direct sense of how you think and express yourself, in your own voice and without AI.",
    voice_record: "Record your answer", voice_stop: "Stop recording", voice_recording: "Recording\u2026",
    voice_re_record: "Record again", voice_playback: "Your recording", voice_listening: "Listening \u2014 speak clearly\u2026",
    voice_mic_denied: "We could not reach your microphone. Allow microphone access and try again.",
    voice_too_long: "Recording is limited to {n} seconds.", voice_required: "Please record a short voice answer.",
    voice_sec: "{n}s", voice_uploading: "Uploading your recording\u2026",
  },
  ps: {
    now_hiring: "اوس استخدام", hero_title: "د وفاق کورنۍ سره یوځای شئ",
    recruit_info: "په وفاق کې د استخدام د پروسې په اړه د لا زیاتو معلوماتو لپاره، مخکې له دې چې غوښتنلیک ډک کړئ دا ولولئ.", recruit_info_link: "د استخدام پروسه ولولئ",
    hero_desc: "موږ داسې ټیم جوړوو چې راتلونکی نسل الهام بخښي. لاندې فورمه ډکه کړئ او زموږ د استخدام ټیم به درسره اړیکه ونیسي.",
    step_of: "{x} له {y} مرحله:",
    step1: "بست", step1d: "هغه بست وټاکئ چې غوښتنه یې کوئ",
    step2: "د بست تفصیل", step2d: "د ټاکل شوي بست بشپړ معلومات",
    step3: "ستاسو په اړه", step3d: "شخصي معلومات او پیژندنه",
    step4: "ټولنیزې رسنۍ", step4d: "د ټولنیزو رسنیو پروفایلونه (اختیاري)",
    step5: "انګیزه", step5d: "ولې دا بست او څه وړاندې کوئ",
    step6: "زده‌کړې", step6d: "ستاسو تحصیلي شالید",
    step7: "تجربه", step7d: "د کار سابقه او مسؤلیتونه",
    step8: "اسناد", step8d: "خپل سي‌وي او اسناد پورته کړئ",
    step9: "وړتیاوې", step9d: "ستاسو کلیدي مهارتونه او ژبې",
    step10: "د وفاق په اړه", step10d: "تاسو څنګه موږ پیژنئ",
    step11: "ارزښتونه", step11d: "تاسو څنګه فکر او کار کوئ",
    step12: "لید او پوهاوی", step12d: "تاسو نړۍ څنګه وینئ",
    world_problems: "نن د نړۍ کومې دوه لویې ستونزې دي چې تاسو فکر کوئ حل ته اړتیا لري؟", ph_world_problems: "دوه یې ونوموئ او هر یوه لنډه تشریح ورکړئ",
    afghanistan_problem: "د افغانستان کومه یوه لویه ستونزه ده چې باید حل شي؟", ph_afghanistan_problem: "هغه مهمه مسئله چې تاسو ورته تر ټولو ډېر ارزښت ورکوئ",
    positive_change: "کوم دوه کارونه دي چې تاسو یې کولای شئ په نړۍ کې مثبت بدلون راولي؟", ph_positive_change: "دوه عملي کارونه چې په خپله یې ترسولای شئ",
    key_skills: "خپل کلیدي استعدادونه او مهارتونه ولیکئ", ph_key_skills: "عملي، هنري، رسامي، کیسه ویل، اړیکې، مدیریت، آی‌ټي، ژبې، یا هر څه چې په تعلیم او تربیه کې ګټور وي",
    how_heard: "د وفاق په اړه مو څنګه خبر شو؟", hh_social: "ټولنیزې رسنۍ", hh_friend: "ملګری یا آشنا",
    hh_ad: "د دندې اعلان", hh_site: "د وفاق ویب‌پاڼه", hh_other: "بل", select_one: "یو یې وټاکئ...",
    about_wifaq: "د وفاق تعلیمي او اکادمیک شبکې په اړه څه پوهیږئ؟", ph_about_wifaq: "هر څه چې د وفاق، فعالیتونو یا کړنلارې په اړه پوهیږئ",
    known_person: "آیا په وفاق کې څوک پیژنئ؟", ph_known_person: "که هو، نوم او اړیکه ولیکئ. که نه، «نه» ولیکئ.",
    scenario_q: "یو زده‌کوونکی په دوامداره توګه په ټولګي کې ګډوډي کوي او زده‌کړې ته لږ لیوالتیا ښیي. تاسو څه کوئ؟",
    sc_a: "د ټولګي د نظم ساتلو لپاره کلک انضباطي اقدامات",
    sc_b: "د زده‌کوونکي د چلند د اصلي لامل د پوهیدو هڅه",
    sc_c: "د مسئلې د حل لپاره والدینو یا سرپرستانو ښکېلول",
    sc_d: "د زده‌کوونکي سره د ښې اړیکې لپاره د تدریس د طریقې بدلول",
    responsibility_def: "مسؤلیت‌پذیري څنګه تعریفوئ؟", ph_responsibility: "۲-۳ جملې",
    beyond_duty: "یوه بېلګه ولیکئ چې له اصلي دندې هاخوا مو کار کړی وي", ph_beyond_duty: "شاوخوا ۵۰ کلمې",
    optional_block: "د ژوند اصول او شخصي انضباط",
    optional_hint: "دا برخه اختیاري ده، خو ځواب ورکول یې موږ سره مرسته کوي چې تاسو ښه وپیژنو.",
    inspiration: "څوک یا څه شی تاسو ته په ژوند کې ډېر الهام درکوي؟", ph_inspiration: "یو کس، کتاب، پېښه، یا بل هر څه",
    life_principles: "ستاسو د ژوند بنسټیز اصول او ارزښتونه څه دي؟", ph_life_principles: "هغه باورونه او اصول چې ستاسو ورځني ژوند لارښوونه کوي",
    time_management: "خپل وخت او ورځني کارونه څنګه مدیریت کوئ؟", ph_time_management: "شخصي انضباط، ورځني عادتونه، او د وخت مدیریت طریقې",
    jd_overview: "د بست لنډیز", jd_description: "د بست تشریح", jd_requirements: "شرایط او وړتیاوې",
    jd_department: "څانګه", jd_employment: "د دندې ډول", jd_location: "ځای",
    jd_institution: "مؤسسه", jd_branch: "شعبه",
    jd_positions: "خلاص بستونه", jd_experience: "اړینه تجربه", jd_deadline: "د غوښتنلیک وروستۍ نېټه",
    jd_reporting: "راپور ورکول", jd_posted: "د خپرېدو نېټه", jd_position_title: "د بست عنوان",
    jd_no_desc: "د دې بست لپاره تفصیلي تشریح نه ده ورکړل شوې.",
    jd_no_req: "د دې بست لپاره ځانګړي شرایط نه دي لیست شوي.",
    jd_note: "لاندې معلومات ولولئ. کله چې چمتو شوئ، خپل غوښتنلیک پیل کړئ.",
    jd_change: "بل بست غوره کول", jd_apply: "دې بست ته غوښتنه کول",
    jd_closed: "د دې بست لپاره د غوښتنلیک وروستۍ نېټه تېره شوې ده.",
    jd_none: "مهرباني وکړئ بیرته لاړ شئ او لومړی یو بست وټاکئ.",
    jd_min_yrs: "{n}+ کاله", jd_n_positions: "{n} بستونه", jd_not_specified: "نه دی ټاکل شوی",
    full_name: "بشپړ نوم", contact_number: "د اړیکې شمېره", email: "ایمیل",
    national_id: "د تذکرې شمېره", ph_national_id: "اختیاري — ستاسو پخوانی غوښتنلیک پیدا کوي",
    dob: "د زیږېدنې نېټه", current_address: "اوسنۍ پته", place_of_origin: "اصلي ځای",
    gender: "جنسیت", male: "نارینه", female: "ښځینه", native_language: "مورنۍ ژبه", ph_language: "لکه پښتو، دري، انګلیسي",
    introduction: "خپله پیژندنه",
    introduction_hint: "د ځان، د کورنۍ او ټولنیز شالید، او د خپلې ودې د مسیر په اړه ولیکئ. څنګه لوی شوئ او کومو تجربو تاسو جوړ کړئ؟",
    social_note: "دا برخې اختیاري دي. هغه څه چې راحت یاست شریک یې کړئ.",
    why_role: "ولې دا بست غواړئ؟",
    why_role_hint: "څه شی تاسو دې بست ته راکاږي، او په ځانګړې توګه وفاق ته؟",
    unique_skills: "کوم ځانګړی مهارت یا کیفیت د وفاق ټیم ته راوړئ؟",
    unique_skills_hint: "هر څه چې تاسو بېل کوي — یو هنر، د کار یوه طریقه، یا هغه وړتیا چې نور پرې تکیه کوي.",
    add_skill: "مهارت ورزیاتول", skill_n: "مهارت {n}",
    education_level: "د زده‌کړې کچه", field_of_study: "د زده‌کړې څانګه", institution: "د مؤسسې نوم",
    total_exp: "ټوله تجربه (کلونه)", experience_n: "تجربه {n}",
    company: "د شرکت نوم", job_title: "د دندې عنوان", duration: "موده (لکه ۲۰۲۰ - ۲۰۲۲)",
    responsibilities: "اصلي مسؤلیتونه", add_experience: "+ د کار تجربه ورزیاتول",
    job_requirements: "د بست شرایط", req_note: "هغه شرایط چې پوره کوئ نښه یې کړئ.",
    max_file: "تر ۱۰ MB — PDF, JPG, PNG", upload: "پورته کول", change: "بدلول",
    review: "د بیاکتنې لنډیز", years: "{n} کلونه",
    s_job: "بست", s_applicant: "غوښتونکی", s_email: "ایمیل", s_contact: "اړیکه", s_education: "زده‌کړې", s_experience: "تجربه",
    back: "بیرته", continue: "دوام", submit: "غوښتنلیک لېږل", submitting: "د لېږلو په حال کې…",
    open_positions: "{n} خلاص بستونه", open_position: "{n} خلاص بست", choose_role: "هغه بست وټاکئ چې ستاسو مهارتونو سره سمون لري.",
    search_positions: "د بستونو لټون…", no_match: '"{q}" سره هیڅ بست سمون نه لري', clear_search: "لټون پاکول",
    filter_location: "ځای", filter_institution: "مؤسسه", filter_branch: "شعبه",
    all_locations: "ټول ځایونه", all_institutions: "ټولې مؤسسې", all_branches: "ټولې شعبې",
    clear_filters: "فلټرونه پاکول", no_filter_match: "هیڅ بست د غوره شویو فلټرونو سره سمون نه لري",
    showing_of: "{total} څخه {n} ښودل شوي",
    no_positions: "اوس مهال هیڅ خلاص بست نشته", check_back: "مهرباني وکړئ ژر بیا وګورئ — موږ په منظمه توګه نوي فرصتونه خپروو.",
    closed: "تړل شوی", closes_today: "نن تړل کیږي", days_left: "{n} ورځې پاتې", day_left: "۱ ورځ پاتې", closes_on: "په {d} تړل کیږي",
    no_deadline: "پرانیستی — وروستۍ نېټه نه لري",
    n_open: "{n} خلاص", n_yrs: "{n}+ کاله",
    received_title: "غوښتنلیک ترلاسه شو", thank_you: "وفاق ته ستاسو د غوښتنې مننه.",
    received_body: "موږ ستاسو غوښتنلیک ترلاسه کړ او زموږ د استخدام ټیم به یې ژر وڅیړي. که ستاسو پروفایل مناسب وي، د بریښنالیک یا تلیفون له لارې به درسره اړیکه ونیسو.",
    reference_id: "د مرجع شمېره", submit_another: "بل غوښتنلیک لېږل",
    portal: "دندې · د غوښتنلیک پورټال", secure: "خوندي او محرم", loading: "د دندو فرصتونه بارېږي…",
    rights: "© {y} وفاق. ټول حقونه خوندي دي.", confidential: "ستاسو معلومات محرم ساتل کیږي او یوازې د استخدام لپاره کارول کیږي.",
    select_edu: "د زده‌کړې کچه وټاکئ", edu_g12: "۱۲ ټولګی / بکلوریا", edu_dip: "ډیپلوم / د بکلوریا وروسته",
    edu_ba: "لیسانس", edu_ma: "ماسټري", edu_phd: "دکتورا", edu_other: "نور",
    doc_cv: "سي‌وي / ژوندلیک", doc_edu: "تحصیلي اسناد", doc_id: "تذکره یا پاسپورټ", doc_work: "د کار بېلګې",
    ph_name: "لکه احمد رحیمي", ph_phone: "لکه +93 770 123 456", ph_email: "لکه ahmad@example.com",
    ph_address: "بشپړه پته", ph_origin: "ښار / ولایت", ph_intro: "چېرې لوی شوئ، ستاسو کورنۍ او ټولنه، او هغه بدلونونه چې تاسو یې جوړ کړئ…",
    ph_profile: "د پروفایل لینک", ph_username: "@کارن‌نوم", ph_channel: "د چینل لینک",
    ph_motivation: "خپله انګیزه، هغه څه چې تاسو هڅوي او ولې تاسو مناسب یاست شریک یې کړئ…",
    ph_field: "لکه کمپیوټر ساینس", ph_institution: "د پوهنتون / ښوونځي نوم",
    e_job: "مهرباني وکړئ یو بست وټاکئ", e_name: "بشپړ نوم اړین دی", e_phone: "د اړیکې شمېره اړینه ده",
    e_email: "ایمیل اړین دی", e_dob: "د زیږېدنې نېټه اړینه ده", e_address: "اوسنۍ پته اړینه ده",
    e_origin: "اصلي ځای اړین دی", e_intro: "مهرباني وکړئ ځان وپیژنئ", e_motivation: "انګیزه اړینه ده",
    e_edu: "د زده‌کړې کچه اړینه ده", e_field: "د زده‌کړې څانګه اړینه ده", e_institution: "د مؤسسې نوم اړین دی",
    e_required: "{x} اړین دی", e_email_invalid: "سم ایمیل ولیکئ (لکه name@example.com)", e_dob_future: "د زیږېدنې نېټه باید له نن ورځې مخکې وي", e_too_long: "{x} ډېر اوږد دی (تر {n} تورو پورې)", e_exp_incomplete: "تجربه {n}: د ادارې نوم، دنده او موده ولیکئ، یا دا برخه لرې کړئ", e_exp_years: "د تجربې کلونه باید ۰ یا زیات وي", draft_restored: "ستاسو نیمګړی فورم بېرته راغی. فایلونه او غږیز ځواب بیا اضافه کړئ.", file_too_large: "فایل ډېر لوی دی", max_size: "تر ۱۰ MB پورې فایل.",
    submit_failed: "لېږل ناکام شول", went_wrong: "یوه ستونزه رامنځته شوه. بیا هڅه وکړئ.",
    motivation_title: "انګیزه او پیژندنه",
    additional_comments: "اضافي نظرونه", ph_comments: "بل څه چې غواړئ موږ پرې وپوهېږو…",
    step_voice: "ستاسو غږ", step_voiced: "په خپله خبره، لوړ آواز ځواب درکړئ",
    voice_q: "کومه نوعه شخصي ځانګړتیاوې او مسلکی مهارتونه د دې وظیفې لپاره تر ټولو ښه کاندید ته اړین دي؟ (په خپل غږ او خپله خبره ووایاست)",
    voice_hint: "په طبیعي ډول خبرې وکړئ — هیڅ متن یا سم ځواب نشته. دوه تر درې دقیقې بسنه کوي.",
    voice_why: "دا غږیز ریکارډ زموږ سره مرسته کوي چې ستاسو د فکر او څرګندولو شیوه په خپل غږ او پرته له AI په مستقیم ډول درک کړو.",
    voice_record: "خپل ځواب ریکارډ کړئ", voice_stop: "ریکارډ درول", voice_recording: "ریکارډ کیږي…",
    voice_re_record: "بیا ریکارډ کول", voice_playback: "ستاسو ریکارډ", voice_listening: "اوریدل کیږي — روښانه خبرې وکړئ…",
    voice_mic_denied: "زموږ ستاسو مایکروفون ته لاسرسی ونه موند. د مایکروفون اجازه ورکړئ او بیا هڅه وکړئ.",
    voice_too_long: "ریکارډ تر {n} ثانیو پورې محدود دی.", voice_required: "مهرباني وکړئ لنډ غږیز ځواب ریکارډ کړئ.",
    voice_sec: "{n} ثانیې", voice_uploading: "ستاسو ریکارډ پورته کیږي…",
  },
  fa: {
    now_hiring: "در حال استخدام", hero_title: "به خانواده وفاق بپیوندید",
    recruit_info: "برای معلومات بیشتر در مورد پروسه استخدام در وفاق، پیش از پر کردن فورم این را بخوانید.", recruit_info_link: "پروسه استخدام را بخوانید",
    hero_desc: "ما تیمی می‌سازیم که نسل بعدی را الهام می‌بخشد. فرم زیر را تکمیل کنید و تیم استخدام با شما در تماس خواهد شد.",
    step_of: "مرحله {x} از {y}:",
    step1: "بست", step1d: "بستی را که می‌خواهید انتخاب کنید",
    step2: "جزئیات بست", step2d: "معلومات کامل بست انتخاب‌شده",
    step3: "درباره شما", step3d: "معلومات شخصی و معرفی",
    step4: "شبکه‌های اجتماعی", step4d: "پروفایل‌های شبکه‌های اجتماعی (اختیاری)",
    step5: "انگیزه", step5d: "چرا این بست و چه چیزی ارائه می‌دهید",
    step6: "تحصیلات", step6d: "پیشینه تحصیلی شما",
    step7: "تجربه", step7d: "سابقه کاری و مسئولیت‌ها",
    step8: "اسناد", step8d: "بارگذاری سی‌وی (خلص سوانح) و مدارک",
    step9: "استعدادها", step9d: "مهارت‌های کلیدی و زبان‌های شما",
    step10: "آشنایی با وفاق", step10d: "چگونه ما را می‌شناسید",
    step11: "ارزش‌ها", step11d: "چگونه فکر و کار می‌کنید",
    step12: "بینش و آگاهی", step12d: "شما جهان را چگونه می‌بینید",
    world_problems: "به نظر شما دو مشکل بزرگ دنیای امروز کدامند که باید حل شوند؟", ph_world_problems: "دو مورد را نام ببرید و هر کدام را به‌اختصار توضیح دهید",
    afghanistan_problem: "یک مشکل بزرگ افغانستان که باید حل شود، چیست؟", ph_afghanistan_problem: "مهم‌ترین مسأله‌ای که به آن بیشترین ارزش را قائل هستید",
    positive_change: "دو کاری که فکر می‌کنید می‌توانید برای ایجاد تغییر مثبت در جهان انجام دهید، کدامند؟", ph_positive_change: "دو کار عملی که خودتان می‌توانید انجام دهید",
    key_skills: "استعدادها و مهارت‌های کلیدی خود را بنویسید", ph_key_skills: "مهارت‌های عملی، هنری، رسامی، قصه‌گویی، ارتباطات، مدیریت، آی‌تی، زبان‌ها، یا هر چیز دیگری که در بخش تعلیم و تربیه مفید باشد",
    how_heard: "از وفاق چگونه خبر شدید؟", hh_social: "رسانه‌های اجتماعی", hh_friend: "دوست یا آشنا",
    hh_ad: "اعلان وظیفه", hh_site: "ویبسایت وفاق", hh_other: "دیگر", select_one: "یکی را انتخاب کنید...",
    about_wifaq: "در مورد شبکه تعلیمی و اکادمیک وفاق چه می‌دانید؟", ph_about_wifaq: "هر چیزی که در مورد وفاق، فعالیت‌ها، یا رویکرد آن می‌دانید بنویسید",
    known_person: "آیا کسی را در وفاق می‌شناسید؟", ph_known_person: "اگر بلی، نام و نوع رابطه را بنویسید. اگر نه، «نخیر» بنویسید",
    scenario_q: "یک شاگرد به طور مداوم در صنف اخلال ایجاد می‌کند و علاقه کمی به یادگیری نشان می‌دهد. شما چه می‌کنید؟",
    sc_a: "اقدامات انضباطی سختگیرانه برای حفظ نظم صنف",
    sc_b: "تلاش برای درک علت اصلی رفتار شاگرد",
    sc_c: "دخیل ساختن والدین یا سرپرستان برای رسیدگی به مسئله",
    sc_d: "تغییر روش تدریس برای ارتباط بهتر با شاگرد",
    responsibility_def: "مسؤلیت‌پذیری را چگونه تعریف می‌کنید؟", ph_responsibility: "۲-۳ جمله",
    beyond_duty: "یک نمونه از وقتی که فراتر از وظیفه اساسی عمل کردید بنویسید", ph_beyond_duty: "حدود ۵۰ کلمه",
    optional_block: "اصول زندگی و انضباط شخصی",
    optional_hint: "این بخش اختیاری است، اما پاسخ به آن به ما کمک می‌کند شما را بهتر بشناسیم.",
    inspiration: "چه کسی یا چه چیزی بیشترین الهام را در زندگی به شما می‌دهد؟", ph_inspiration: "می‌تواند شخص، کتاب، رویداد، یا هر چیز دیگری باشد",
    life_principles: "اصول و ارزش‌های اساسی زندگی شما چیست؟", ph_life_principles: "باورها و اصولی که زندگی روزمره شما را هدایت می‌کنند",
    time_management: "وقت و کارهای روزانه خود را چگونه مدیریت می‌کنید؟", ph_time_management: "در مورد انضباط شخصی، عادت‌های روزانه، و روش‌های مدیریت زمان خود بنویسید",
    jd_overview: "خلاصه بست", jd_description: "شرح وظایف بست", jd_requirements: "شرایط و شایستگی‌ها",
    jd_department: "بخش", jd_employment: "نوع استخدام", jd_location: "موقعیت",
    jd_institution: "مؤسسه", jd_branch: "شعبه",
    jd_positions: "بست‌های باز", jd_experience: "تجربه مورد نیاز", jd_deadline: "آخرین مهلت درخواست",
    jd_reporting: "گزارش‌دهی به", jd_posted: "تاریخ نشر", jd_position_title: "عنوان بست",
    jd_no_desc: "برای این بست شرح تفصیلی ارائه نشده است.",
    jd_no_req: "برای این بست شرایط مشخصی فهرست نشده است.",
    jd_note: "معلومات زیر را مطالعه کنید. هر وقت آماده بودید، درخواست خود را آغاز کنید.",
    jd_change: "انتخاب بست دیگر", jd_apply: "درخواست برای این بست",
    jd_closed: "مهلت درخواست برای این بست به پایان رسیده است.",
    jd_none: "لطفاً بازگردید و ابتدا یک بست را انتخاب کنید.",
    jd_min_yrs: "{n}+ سال", jd_n_positions: "{n} بست", jd_not_specified: "مشخص نشده",
    full_name: "نام کامل", contact_number: "شماره تماس", email: "ایمیل",
    national_id: "شماره تذکره", ph_national_id: "اختیاری — درخواست قبلی شما را پیدا می‌کند",
    dob: "تاریخ تولد", current_address: "آدرس فعلی", place_of_origin: "محل اصلی",
    gender: "جنسیت", male: "مرد", female: "زن", native_language: "زبان مادری", ph_language: "مثلاً پشتو، دری، انگلیسی",
    introduction: "معرفی خود",
    introduction_hint: "در مورد خود، پس‌منظر خانوادگی و اجتماعی، و مسیر رشد خود بنویسید. چگونه بزرگ شدید و چه تجربیاتی شما را شکل داده است؟",
    social_note: "این فیلدها اختیاری هستند. آنچه راحت هستید به اشتراک بگذارید.",
    why_role: "چرا این بست را می‌خواهید؟",
    why_role_hint: "چه چیزی شما را به این بست، و به‌ویژه به وفاق، جذب می‌کند؟",
    unique_skills: "چه مهارت یا کیفیت متمایز به تیم وفاق می‌آورید؟",
    unique_skills_hint: "هر آنچه شما را متمایز می‌سازد — یک هنر، یک شیوه کار، یا توانایی‌ای که دیگران روی آن حساب می‌کنند.",
    add_skill: "افزودن مهارت", skill_n: "مهارت {n}",
    education_level: "سطح تحصیلات", field_of_study: "رشته تحصیلی", institution: "نام موسسه",
    total_exp: "مجموع تجربه (سال)", experience_n: "تجربه {n}",
    company: "نام شرکت", job_title: "عنوان شغل", duration: "مدت (مثلاً ۲۰۲۰ - ۲۰۲۲)",
    responsibilities: "مسئولیت‌های اصلی", add_experience: "+ افزودن تجربه کاری",
    job_requirements: "شرایط بست", req_note: "شرایطی را که برآورده می‌کنید علامت بزنید.",
    max_file: "حداکثر ۱۰ مگابایت — PDF, JPG, PNG", upload: "بارگذاری", change: "تغییر",
    review: "خلاصه بازبینی", years: "{n} سال",
    s_job: "بست", s_applicant: "متقاضی", s_email: "ایمیل", s_contact: "تماس", s_education: "تحصیلات", s_experience: "تجربه",
    back: "بازگشت", continue: "ادامه", submit: "ارسال درخواست", submitting: "در حال ارسال…",
    open_positions: "{n} بست باز", open_position: "{n} بست باز", choose_role: "بستی را که با مهارت‌های شما مطابقت دارد انتخاب کنید.",
    search_positions: "جستجوی بست‌ها…", no_match: 'هیچ بستی با "{q}" مطابقت ندارد', clear_search: "پاک کردن جستجو",
    filter_location: "موقعیت", filter_institution: "مؤسسه", filter_branch: "شعبه",
    all_locations: "همه موقعیت‌ها", all_institutions: "همه مؤسس‌ها", all_branches: "همه شعبه‌ها",
    clear_filters: "پاک کردن فیلترها", no_filter_match: "هیچ بستی با فیلترهای انتخاب‌شده مطابقت ندارد",
    showing_of: "نمایش {n} از {total}",
    no_positions: "در حال حاضر بست بازی وجود ندارد", check_back: "لطفاً به‌زودی دوباره سر بزنید — ما به‌طور منظم فرصت‌های جدید منتشر می‌کنیم.",
    closed: "بسته شد", closes_today: "امروز بسته می‌شود", days_left: "{n} روز باقی‌مانده", day_left: "۱ روز باقی‌مانده", closes_on: "بسته شدن در {d}",
    no_deadline: "باز — بدون مهلت",
    n_open: "{n} باز", n_yrs: "{n}+ سال",
    received_title: "درخواست دریافت شد", thank_you: "از درخواست شما به وفاق سپاسگزاریم.",
    received_body: "ما درخواست شما را دریافت کردیم و تیم استخدام ما به‌زودی آن را بررسی خواهد کرد. اگر پروفایل شما مناسب باشد، از طریق ایمیل یا تلفن برای مراحل بعدی با شما تماس خواهیم گرفت.",
    reference_id: "شماره مرجع", submit_another: "ارسال درخواست دیگر",
    portal: "فرصت‌های شغلی · پورتال درخواست", secure: "امن و محرمانه", loading: "در حال بارگذاری فرصت‌های شغلی…",
    rights: "© {y} وفاق. تمام حقوق محفوظ است.", confidential: "اطلاعات شما محرمانه نگهداری شده و فقط برای استخدام استفاده می‌شود.",
    select_edu: "سطح تحصیلات را انتخاب کنید", edu_g12: "صنف ۱۲ / بکلوریا", edu_dip: "دیپلوم / فوق بکلوریا",
    edu_ba: "لیسانس", edu_ma: "ماستری", edu_phd: "دکتورا", edu_other: "سایر",
    doc_cv: "سی‌وی / خلص سوانح", doc_edu: "اسناد تحصیلی", doc_id: "تذکره یا پاسپورت", doc_work: "نمونه‌های کاری",
    ph_name: "مثلاً احمد رحیمی", ph_phone: "مثلاً +93 770 123 456", ph_email: "مثلاً ahmad@example.com",
    ph_address: "آدرس کامل", ph_origin: "شهر / ولایت", ph_intro: "کجا بزرگ شدید، خانواده و جامعه شما، و نقاط عطفی که شما را ساخته است…",
    ph_profile: "لینک پروفایل", ph_username: "@نام‌کاربری", ph_channel: "لینک چینل",
    ph_motivation: "انگیزه خود، آنچه شما را هیجان‌زده می‌کند و اینکه چرا مناسب هستید را بنویسید…",
    ph_field: "مثلاً علوم کامپیوتر", ph_institution: "نام دانشگاه / مکتب",
    e_job: "لطفاً یک بست را انتخاب کنید", e_name: "نام کامل الزامی است", e_phone: "شماره تماس الزامی است",
    e_email: "ایمیل الزامی است", e_dob: "تاریخ تولد الزامی است", e_address: "آدرس فعلی الزامی است",
    e_origin: "محل اصلی الزامی است", e_intro: "لطفاً خود را معرفی کنید", e_motivation: "انگیزه الزامی است",
    e_edu: "سطح تحصیلات الزامی است", e_field: "رشته تحصیلی الزامی است", e_institution: "نام موسسه الزامی است",
    e_required: "{x} الزامی است", e_email_invalid: "ایمیل معتبر وارد کنید (مثلاً name@example.com)", e_dob_future: "تاریخ تولد باید قبل از امروز باشد", e_too_long: "{x} بیش از حد طولانی است (حداکثر {n} حرف)", e_exp_incomplete: "تجربه {n}: نام اداره، وظیفه و مدت را بنویسید، یا این بخش را حذف کنید", e_exp_years: "سال‌های تجربه باید ۰ یا بیشتر باشد", draft_restored: "فورم نیمه‌کاره شما بازگردانده شد. فایل‌ها و پاسخ صوتی را دوباره اضافه کنید.", file_too_large: "فایل بیش از حد بزرگ است", max_size: "حداکثر اندازه فایل ۱۰ مگابایت.",
    submit_failed: "ارسال ناموفق بود", went_wrong: "مشکلی پیش آمد. لطفاً دوباره تلاش کنید.",
    motivation_title: "انگیزه و معرفی",
    additional_comments: "نظرات اضافی", ph_comments: "هر چیز دیگری که می‌خواهید بدانیم…",
    step_voice: "صدای شما", step_voiced: "با کلمات خودتان، بلند پاسخ دهید",
    voice_q: "به چه نوع ویژگی‌های شخصی و مهارت‌های مسلکی برای بهترین کاندید برای این وظیفه در نظر شما نیاز است؟ (با صدای خودتان بیان کنید)",
    voice_hint: "به‌طور طبیعی صحبت کنید — هیچ متن یا پاسخ درست وجود ندارد. دو تا سه دقیقه کافی است.",
    voice_why: "این ضبط صوتی به ما اجازه می‌دهد طرز فکر و بیان شما را به‌طور مستقیم، با صدای خودتان و بدون هوش مصنوعی درک کنیم.",
    voice_record: "پاسخ خود را ضبط کنید", voice_stop: "توقف ضبط", voice_recording: "در حال ضبط…",
    voice_re_record: "ضبط دوباره", voice_playback: "ضبط شما", voice_listening: "در حال گوش دادن — واضح صحبت کنید…",
    voice_mic_denied: "ما نتوانستیم به میکروفون شما دسترسی پیدا کنیم. دسترسی میکروفون را اجازه دهید و دوباره تلاش کنید.",
    voice_too_long: "ضبط تا {n} ثانیه محدود است.", voice_required: "لطفاً یک پاسخ صوتی کوتاه ضبط کنید.",
    voice_sec: "{n} ثانیه", voice_uploading: "ضبط شما بارگذاری می‌شود…",
  },
};

const STEP_ICONS = [
  "M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
  "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 7h6m-6 4h4",
  "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  "M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z",
  "M12 14l9-5-9-5-9 5 9 5z",
  "M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
  "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
  "M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0M12 18v3m-3 0h6",
];

/* Spec caps the form at three job entries. Existing records are never
 * truncated — this only stops the "add" button past the third row. */
const MAX_EXPERIENCES = 3;

const COMMENT_ICON = "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z";

/* The wizard's section order lives here and nowhere else. Each entry carries a
 * stable `key` that validation, the ?job= deep link and the 422 error mapping
 * look up by name, so reordering this array reorders the form — no other edit
 * needed. Labels reuse the existing step* translation keys, which travel with
 * their section rather than with its position number. */
const SECTIONS = [
  { key: "personal",   icon: STEP_ICONS[2], labelKey: "step3",         descKey: "step3d" },
  { key: "role",       icon: STEP_ICONS[0], labelKey: "step1",         descKey: "step1d" },
  { key: "job",        icon: STEP_ICONS[1], labelKey: "step2",         descKey: "step2d" },
  // All three narrative questions — introduction, motivation and distinct
  // skills — live in this one section so the applicant writes them together.
  // shortKey keeps the progress bar readable: the card header can afford the
  // full title, an eighth of the bar's width cannot.
  { key: "motivation", icon: STEP_ICONS[4], labelKey: "motivation_title", descKey: "step5d", shortKey: "step5" },
  { key: "education",  icon: STEP_ICONS[5], labelKey: "step6",         descKey: "step6d" },
  { key: "work",       icon: STEP_ICONS[6], labelKey: "step7",         descKey: "step7d" },
  // Sections 7-9 of the careers questionnaire. They sit after work history and
  // before documents, which is where the applicant is already writing prose.
  { key: "talents",    icon: STEP_ICONS[4], labelKey: "step9",         descKey: "step9d" },
  { key: "wifaq",      icon: STEP_ICONS[0], labelKey: "step10",        descKey: "step10d" },
  { key: "values",     icon: STEP_ICONS[2], labelKey: "step11",        descKey: "step11d" },
  // Vision & awareness — the applicant's read on the world, not just the job.
  { key: "vision",     icon: STEP_ICONS[4], labelKey: "step12",        descKey: "step12d" },
  // The spoken answer sits last among the questions, right before the uploads:
  // the applicant has already written how they think, now they say it aloud.
  { key: "voice",      icon: STEP_ICONS[8], labelKey: "step_voice",    descKey: "step_voiced" },
  { key: "documents",  icon: STEP_ICONS[7], labelKey: "step8",         descKey: "step8d" },
  { key: "social",     icon: STEP_ICONS[3], labelKey: "step4",         descKey: "step4d" },
];

/* The classroom-scenario choices, kept beside the section that renders them. */
const SCENARIO_OPTS = [
  { value: "a", key: "sc_a" }, { value: "b", key: "sc_b" },
  { value: "c", key: "sc_c" }, { value: "d", key: "sc_d" },
];

const HOW_HEARD_OPTS = [
  { value: "", key: "select_one" },
  { value: "social_media", key: "hh_social" }, { value: "friend", key: "hh_friend" },
  { value: "job_ad", key: "hh_ad" }, { value: "website", key: "hh_site" },
  { value: "other", key: "hh_other" },
];

/* Server max lengths (StoreApplicationRequest), checked before leaving a step. */
const MAX_LEN = {
  full_name: 255, contact_number: 50, email: 255, national_id: 50, place_of_origin: 255, native_language: 60,
  field_of_study: 255, institution_name: 255, key_skills: 5000, about_wifaq: 5000, known_person: 2000,
  responsibility_definition: 5000, beyond_duty_example: 5000, inspiration: 5000, life_principles: 5000,
  time_management: 5000, world_problems: 5000, afghanistan_problem: 5000, positive_change: 5000,
  facebook: 255, instagram: 255, twitter_x: 255, youtube: 255,
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* Unfinished application, kept in this browser only (30 days). */
const DRAFT_KEY = "careersApplicationDraft:v1";
const DRAFT_TTL = 30 * 24 * 60 * 60 * 1000;
const readDraft = () => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if (!d || Date.now() - (d.at || 0) > DRAFT_TTL) return null;
    // Only worth restoring once something was actually typed.
    const typed = d.formData && Object.entries(d.formData).some(([k, v]) => k !== "job_posting_id" && k !== "total_experience_years" && (Array.isArray(v) ? v.some((x) => String(x).trim()) : String(v ?? "").trim()));
    return typed ? d : null;
  } catch { return null; }
};
const writeDraft = (d) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, at: Date.now() })); } catch { /* storage full or blocked */ } };
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* blocked */ } };

/* 1-based step number for a section key. */
const stepOf = (key) => SECTIONS.findIndex((s) => s.key === key) + 1;

const EDU_OPTS = [
  { value: "", key: "select_edu" },
  { value: "grade_12_baccalaureate", key: "edu_g12" },
  { value: "diploma_post_baccalaureate", key: "edu_dip" },
  { value: "bachelors_degree", key: "edu_ba" },
  { value: "masters_degree", key: "edu_ma" },
  { value: "doctorate", key: "edu_phd" },
  { value: "other", key: "edu_other" },
];

const DOC_TYPES = [
  { key: "cv_resume", labelKey: "doc_cv", required: true },
  { key: "educational_document", labelKey: "doc_edu", required: true },
  { key: "identity_document", labelKey: "doc_id", required: true },
  { key: "work_samples", labelKey: "doc_work", required: false },
];

const inp = "w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white outline-none transition-colors placeholder-gray-400";
const inpError = "w-full px-3.5 py-2.5 border border-red-400 rounded-xl text-sm focus:ring-2 focus:ring-red-300 focus:border-red-400 bg-red-50 outline-none transition-colors";

const Label = ({ children, required }) => (
  <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
    {children}{required && <span className="text-red-400 ml-0.5">*</span>}
  </label>
);

/**
 * The question behind the label.
 *
 * The Google Form these questions came from carried a paragraph of context
 * under each one, and that context is what made applicants answer properly —
 * "Brief Introduction" gets a sentence, "tell us how you grew up and what
 * shaped you" gets a story. Porting the labels without the descriptions is
 * what made the form read dry.
 */
const Hint = ({ children }) => (
  <p className="text-[12px] leading-relaxed text-gray-500 mb-2 -mt-0.5">{children}</p>
);

const StepCard = ({ icon, label, desc, children }) => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
    <div className="px-5 py-4 bg-gradient-to-r from-teal-50 to-cyan-50 border-b border-teal-100 flex items-center gap-3">
      <div className="w-10 h-10 bg-gradient-to-br from-teal-600 to-cyan-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} /></svg>
      </div>
      <div>
        <p className="text-sm font-bold text-gray-800">{label}</p>
        <p className="text-xs text-teal-700">{desc}</p>
      </div>
    </div>
    <div className="p-5 space-y-5">{children}</div>
  </div>
);

export default function PublicApplicationForm() {
  const [lang, setLang] = useState(() => localStorage.getItem("careersLang") || "en");
  const t = (k, vars) => {
    let s = (L[lang] && L[lang][k]) ?? L.en[k] ?? k;
    if (vars) Object.entries(vars).forEach(([kk, vv]) => { s = s.split(`{${kk}}`).join(vv); });
    return s;
  };
  const dir = lang === "en" ? "ltr" : "rtl";
  const font = lang === "en" ? undefined : RTL_FONT;
  const changeLang = (c) => { setLang(c); localStorage.setItem("careersLang", c); };

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [referenceId, setReferenceId] = useState(null);
  const [jobPostings, setJobPostings] = useState([]);
  const [errors, setErrors] = useState({});
  /* Which field to reveal once the erroring section has mounted. Setting the
   * step and focusing in the same tick cannot work — the input does not exist
   * until the new section renders — so the focus is deferred to an effect. */
  const [focusField, setFocusField] = useState(null);

  const [formData, setFormData] = useState({
    job_posting_id: "", full_name: "", contact_number: "", email: "", national_id: "", date_of_birth: "",
    gender: "", native_language: "",
    current_address: "", place_of_origin: "", introduction: "", facebook: "", instagram: "",
    twitter_x: "", youtube: "", motivation: "", education_level: "", field_of_study: "",
    institution_name: "", total_experience_years: 0, unique_skill: [""], notes: "",
    key_skills: "", how_heard: "", about_wifaq: "", known_person: "",
    scenario_answer: "", responsibility_definition: "", beyond_duty_example: "",
    inspiration: "", life_principles: "", time_management: "",
    world_problems: "", afghanistan_problem: "", positive_change: "",
  });
  const [workExperiences, setWorkExperiences] = useState([{ company_name: "", job_title: "", duration: "", responsibilities: "" }]);
  const [metRequirements, setMetRequirements] = useState([]);
  const [documents, setDocuments] = useState({ work_samples: null, identity_document: null, educational_document: null, cv_resume: null });
  // The spoken answer, kept as a File until submission, then uploaded as a
  // voice_introduction document alongside CV/ID/certificates.
  const [voiceRecording, setVoiceRecording] = useState(null);

  const STEPS = SECTIONS.map((s, i) => ({ num: i + 1, key: s.key, icon: s.icon, label: t(s.labelKey), short: t(s.shortKey || s.labelKey), desc: t(s.descKey) }));
  const cur = STEPS.find((s) => s.num === step) || STEPS[0];
  const selectedJob = jobPostings.find((jp) => jp.id === parseInt(formData.job_posting_id)) || null;

  /* The answers are kept in this browser as the applicant types, so a reload,
   * a dropped connection or a failed submit never costs them the whole form.
   * Files and the voice recording cannot be stored this way and are re-added. */
  const draftReady = useRef(false);
  useEffect(() => {
    fetchJobPostings();
    const params = new URLSearchParams(window.location.search);
    const preselected = params.get("job");
    const draft = readDraft();
    if (draft) {
      if (draft.formData) setFormData((prev) => ({ ...prev, ...draft.formData }));
      if (Array.isArray(draft.workExperiences) && draft.workExperiences.length) setWorkExperiences(draft.workExperiences);
      if (Array.isArray(draft.metRequirements)) setMetRequirements(draft.metRequirements);
      if (draft.step > 1 && !preselected) setStep(Math.min(draft.step, SECTIONS.length));
      Swal.fire({ toast: true, position: "top", icon: "info", title: t("draft_restored"), showConfirmButton: false, timer: 6000 });
    }
    // A shared ?job= link lands straight on that posting's detail view.
    if (preselected) { setFormData((prev) => ({ ...prev, job_posting_id: preselected })); if (!draft) setStep(stepOf("job")); }
    draftReady.current = true;
  }, []);

  useEffect(() => {
    if (!draftReady.current || submitted) return;
    writeDraft({ formData, workExperiences, metRequirements, step });
  }, [formData, workExperiences, metRequirements, step, submitted]);

  const fetchJobPostings = async () => {
    setLoading(true);
    const __cached = peekCache("/public/recruitment/job-postings");
    if (__cached) {
      const __data = __cached?.data || [];
      setJobPostings(Array.isArray(__data) ? __data : []);
      setLoading(false);
    }
    try {
      const response = await get("/public/recruitment/job-postings");
      const data = response.data?.data || [];
      setJobPostings(Array.isArray(data) ? data : []);
    } catch (error) { console.error("Failed to fetch job postings", error); }
    finally { setLoading(false); }
  };

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === "number" ? (value === "" ? 0 : parseInt(value)) : value }));
    clearError(name);
  };

  /* Drop a field's error the moment the applicant starts fixing it, so the red
   * state never lingers on an input they have already corrected. Also clears
   * the dotted server keys (work_experiences.0.company_name) that share the
   * same base name. */
  const clearError = (name) => {
    setErrors((prev) => {
      if (!prev || !Object.keys(prev).length) return prev;
      const next = { ...prev };
      let touched = false;
      Object.keys(next).forEach((k) => {
        if (k === name || k.split(".")[0] === name) { delete next[k]; touched = true; }
      });
      return touched ? next : prev;
    });
  };

  /* Laravel reports nested failures under dotted keys. Mirroring each one onto
   * its base name lets the block that renders the field light up red, which is
   * what was missing: the applicant was sent to the right section but nothing
   * on screen was marked. */
  const expandServerErrors = (errs) => {
    const out = { ...errs };
    Object.keys(errs).forEach((k) => {
      const base = k.split(".")[0];
      if (base !== k && !out[base]) out[base] = errs[k];
    });
    return out;
  };

  /* Bring the first offending input into view and focus it. */
  const revealError = (errs) => {
    const first = Object.keys(errs || {})[0];
    if (first) setFocusField(first);
  };
  const handleSkillChange = (index, value) => { const n = [...formData.unique_skill]; n[index] = value; setFormData((p) => ({ ...p, unique_skill: n })); };
  const addSkill = () => setFormData((p) => ({ ...p, unique_skill: [...p.unique_skill, ""] }));
  const removeSkill = (index) => {
    if (formData.unique_skill.length === 1) { setFormData((p) => ({ ...p, unique_skill: [""] })); return; }
    setFormData((p) => ({ ...p, unique_skill: p.unique_skill.filter((_, i) => i !== index) }));
  };
  const handleWorkExperienceChange = (index, field, value) => {
    const n = [...workExperiences]; n[index][field] = value; setWorkExperiences(n);
    clearError("work_experiences");
  };
  const addWorkExperience = () => setWorkExperiences((p) => [...p, { company_name: "", job_title: "", duration: "", responsibilities: "" }]);
  const removeWorkExperience = (index) => {
    if (workExperiences.length === 1) { setWorkExperiences([{ company_name: "", job_title: "", duration: "", responsibilities: "" }]); return; }
    setWorkExperiences((p) => p.filter((_, i) => i !== index));
  };
  const handleFileChange = (e, docKey) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) { Swal.fire(t("file_too_large"), t("max_size"), "error"); return; }
      setDocuments((p) => ({ ...p, [docKey]: file }));
    }
  };

  /* Entry 1 counts as filled when it carries the same three fields the API
   * marks required_with on work_experiences. Responsibilities stays optional,
   * matching StoreApplicationRequest. */
  const experienceStarted = (x) => ["company_name", "job_title", "duration", "responsibilities"].some((f) => x?.[f]?.trim());
  const experienceComplete = (x) => !!(x?.company_name?.trim() && x?.job_title?.trim() && x?.duration?.trim());
  const firstExperienceComplete = () => {
    const first = workExperiences[0];
    return !!(first?.company_name?.trim() && first?.job_title?.trim() && first?.duration?.trim());
  };

  /* Same rules as before — only the section they are keyed to changed, so each
   * rule still fires on the screen that actually holds its field. */
  /* Every rule the server (StoreApplicationRequest) enforces, checked on the
   * step that holds the field. Before, the steps only checked "not empty", so
   * a bad email, a future birth date, an over-long answer or a half-filled job
   * entry passed every step and was only rejected at the final submit, which
   * threw the applicant back to step 1 after 13 steps of work. */
  const sectionErrors = (k) => {
    const e = {};
    const blank = (v) => !String(v ?? "").trim();
    const need = (field, msg) => { if (blank(formData[field])) e[field] = msg; };
    const tooLong = (field, label) => {
      const n = MAX_LEN[field];
      if (n && !e[field] && String(formData[field] ?? "").trim().length > n) e[field] = t("e_too_long", { x: label, n });
    };
    if ((k === "role" || k === "job") && !formData.job_posting_id) e.job_posting_id = t("e_job");
    if (k === "personal") {
      need("full_name", t("e_name"));
      need("contact_number", t("e_phone"));
      need("email", t("e_email"));
      if (!e.email && !EMAIL_RE.test(String(formData.email).trim())) e.email = t("e_email_invalid");
      need("date_of_birth", t("e_dob"));
      if (!e.date_of_birth && String(formData.date_of_birth) >= new Date().toISOString().slice(0, 10)) e.date_of_birth = t("e_dob_future");
      need("current_address", t("e_address"));
      need("place_of_origin", t("e_origin"));
      need("native_language", t("e_required", { x: t("native_language") }));
      tooLong("full_name", t("full_name")); tooLong("contact_number", t("contact_number"));
      tooLong("email", t("email")); tooLong("national_id", t("national_id"));
      tooLong("place_of_origin", t("place_of_origin")); tooLong("native_language", t("native_language"));
    }
    if (k === "motivation") {
      need("introduction", t("e_intro"));
      need("motivation", t("e_motivation"));
      const longSkill = formData.unique_skill.find((x) => x.trim().length > 255);
      if (longSkill) e.unique_skill = t("e_too_long", { x: `${longSkill.slice(0, 30)}…`, n: 255 });
    }
    if (k === "education") {
      need("education_level", t("e_edu"));
      need("field_of_study", t("e_field"));
      need("institution_name", t("e_institution"));
      tooLong("field_of_study", t("field_of_study")); tooLong("institution_name", t("institution"));
    }
    if (k === "work") {
      const years = Number(formData.total_experience_years);
      if (!Number.isInteger(years) || years < 0) e.total_experience_years = t("e_exp_years");
      // A first job entry is expected only from applicants who state some
      // experience — 0 years means there is nothing to describe.
      if (years > 0 && !firstExperienceComplete()) e.work_experiences = t("e_required", { x: t("experience_n", { n: 1 }) });
      // Any entry that was started must be finished — the server rejects a
      // half-filled one (company / title / duration are required together).
      if (!e.work_experiences) {
        const bad = workExperiences.findIndex((x) => experienceStarted(x) && !experienceComplete(x));
        if (bad >= 0) e.work_experiences = t("e_exp_incomplete", { n: bad + 1 });
      }
      if (!e.work_experiences) {
        const long = workExperiences.findIndex((x) => ["company_name", "job_title", "duration"].some((f) => x[f].trim().length > 255));
        if (long >= 0) e.work_experiences = t("e_too_long", { x: t("experience_n", { n: long + 1 }), n: 255 });
      }
    }
    if (k === "talents") { need("key_skills", t("e_required", { x: t("key_skills") })); tooLong("key_skills", t("key_skills")); }
    if (k === "wifaq") {
      need("how_heard", t("e_required", { x: t("how_heard") }));
      need("about_wifaq", t("e_required", { x: t("about_wifaq") }));
      need("known_person", t("e_required", { x: t("known_person") }));
      tooLong("about_wifaq", t("about_wifaq")); tooLong("known_person", t("known_person"));
    }
    if (k === "values") {
      need("scenario_answer", t("e_required", { x: t("scenario_q") }));
      need("responsibility_definition", t("e_required", { x: t("responsibility_def") }));
      need("beyond_duty_example", t("e_required", { x: t("beyond_duty") }));
      tooLong("responsibility_definition", t("responsibility_def")); tooLong("beyond_duty_example", t("beyond_duty"));
      tooLong("inspiration", t("inspiration")); tooLong("life_principles", t("life_principles")); tooLong("time_management", t("time_management"));
    }
    if (k === "vision") {
      need("world_problems", t("e_required", { x: t("world_problems") }));
      need("afghanistan_problem", t("e_required", { x: t("afghanistan_problem") }));
      need("positive_change", t("e_required", { x: t("positive_change") }));
      tooLong("world_problems", t("world_problems")); tooLong("afghanistan_problem", t("afghanistan_problem")); tooLong("positive_change", t("positive_change"));
    }
    // The voice answer is the point of this step — no recording, no advance.
    if (k === "voice" && !voiceRecording) e.voice_recording = t("voice_required");
    if (k === "documents") DOC_TYPES.forEach((d) => { if (d.required && !documents[d.key]) e[d.key] = t("e_required", { x: t(d.labelKey) }); });
    if (k === "social") ["facebook", "instagram", "twitter_x", "youtube"].forEach((f) => tooLong(f, f));
    return e;
  };

  const validateStep = () => {
    const e = sectionErrors(cur.key);
    setErrors(e);
    // Failing in place is no better than failing silently — show them which one.
    if (Object.keys(e).length) revealError(e);
    return Object.keys(e).length === 0;
  };

  /* Before submitting, re-check every step. If an earlier one is wrong, land
   * on THAT step with the field marked red — nothing typed is lost. */
  const validateAll = () => {
    for (const s of SECTIONS) {
      const e = sectionErrors(s.key);
      if (Object.keys(e).length) {
        setStep(stepOf(s.key)); setErrors(e); revealError(e);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return false;
      }
    }
    return true;
  };

  const canNext = () => Object.keys(sectionErrors(cur.key)).length === 0;
  /* Runs after the erroring section is on screen. Scrolls the field to the
   * middle of the viewport and focuses it; `preventScroll` stops the browser
   * from fighting the smooth scroll we just started. */
  useEffect(() => {
    if (!focusField) return;
    const id = requestAnimationFrame(() => {
      const base = focusField.split(".")[0];
      const el =
        document.querySelector(`[name="${CSS.escape(focusField)}"]`) ||
        document.querySelector(`[name="${CSS.escape(base)}"]`) ||
        document.querySelector(`[data-field="${CSS.escape(base)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(() => { try { el.focus({ preventScroll: true }); } catch { /* not focusable */ } }, 320);
      }
      setFocusField(null);
    });
    return () => cancelAnimationFrame(id);
  }, [focusField, step]);

  const handleNext = () => { if (validateStep()) { setStep((s) => Math.min(s + 1, STEPS.length)); window.scrollTo({ top: 0, behavior: "smooth" }); } };
  /* Jump back from the progress bar. Backwards only — a later step has not been
   * validated yet, so skipping ahead would bypass the required fields. */
  const goToStep = (n) => { if (n < step) { setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); } };

  const handleSubmit = async () => {
    if (!validateAll()) return;
    setSaving(true); setErrors({});
    try {
      const dataToSend = {
        ...formData,
        unique_skill: formData.unique_skill.filter((s) => s.trim() !== ""),
        met_requirements: metRequirements,
        work_experiences: workExperiences.filter(experienceStarted),
        status: "received", source: "public_link",
      };
      const response = await post("/public/recruitment/applications", dataToSend);
      const applicationId = response.data?.data?.id;
      // Issued by the server for this application only — the public upload
      // endpoint rejects documents without it.
      const uploadToken = response.data?.upload_token;
      const docEntries = Object.entries(documents).filter(([, file]) => file !== null);
      if (docEntries.length > 0 && applicationId) {
        for (const [docType, file] of docEntries) {
          const fd = new FormData();
          fd.append("document_type", docType); fd.append("file", file); fd.append("application_id", applicationId);
          if (uploadToken) fd.append("upload_token", uploadToken);
          try { await post("/public/recruitment/application-documents", fd, { headers: { "Content-Type": "multipart/form-data" } }); }
          catch (e) { console.error(`Failed to upload ${docType}`, e); }
        }
      }
      // The spoken answer rides along as a voice_introduction document. It is
      // uploaded after the record exists, so the server can authorise it with
      // the same one-time token the file uploads use.
      if (voiceRecording && applicationId) {
        const vfd = new FormData();
        vfd.append("document_type", "voice_introduction"); vfd.append("file", voiceRecording, voiceRecording.name);
        vfd.append("application_id", applicationId);
        if (uploadToken) vfd.append("upload_token", uploadToken);
        try { await post("/public/recruitment/application-documents", vfd, { headers: { "Content-Type": "multipart/form-data" } }); }
        catch (e) { console.error("Failed to upload voice recording", e); }
      }
      clearDraft();
      setReferenceId(applicationId); setSubmitted(true); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const status = error.response?.status;
      if (status === 422 && error.response?.data?.errors) {
        const errs = expandServerErrors(error.response.data.errors);
        setErrors(errs);
        // Field → section key, so a 422 lands the applicant on the section that
        // actually holds the offending input regardless of the display order.
        const fieldSection = {
          job_posting_id: "role",
          full_name: "personal", contact_number: "personal", email: "personal",
          date_of_birth: "personal", current_address: "personal", place_of_origin: "personal",
          introduction: "motivation", motivation: "motivation",
          education_level: "education", field_of_study: "education",
          institution_name: "education", total_experience_years: "work",
          work_experiences: "work", unique_skill: "motivation",
          facebook: "social", instagram: "social", twitter_x: "social", youtube: "social", notes: "social",
          key_skills: "talents", native_language: "personal",
          how_heard: "wifaq", about_wifaq: "wifaq", known_person: "wifaq",
          scenario_answer: "values", responsibility_definition: "values",
          beyond_duty_example: "values", inspiration: "values",
          life_principles: "values", time_management: "values",
          world_problems: "vision", afghanistan_problem: "vision", positive_change: "vision",
          cv_resume: "documents", educational_document: "documents",
          identity_document: "documents", work_samples: "documents",
          national_id: "personal", gender: "personal",
        };
        const firstField = Object.keys(errs)[0] || "";
        const section = fieldSection[firstField.split(".")[0]];
        if (section) setStep(stepOf(section));
        // Mark AND show it — jumping to the section alone left the applicant
        // hunting for which input was wrong.
        revealError(errs);
      } else { Swal.fire(t("submit_failed"), error.response?.data?.message || t("went_wrong"), "error"); }
    } finally { setSaving(false); }
  };

  const wrap = (children) => (
    <div dir={dir} style={{ fontFamily: font }} className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50 to-cyan-50">{children}</div>
  );

  if (loading) {
    return wrap(
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-100 border-t-teal-600" />
          <span className="text-gray-500 text-sm">{t("loading")}</span>
        </div>
      </div>
    );
  }

  if (submitted) {
    return wrap(
      <>
        <PublicHeader t={t} lang={lang} changeLang={changeLang} />
        <div className="max-w-2xl mx-auto px-4 py-16">
          <div className="bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden">
            <div className="bg-gradient-to-br from-teal-600 to-cyan-600 px-8 py-12 text-center">
              <div className="w-20 h-20 bg-white rounded-full mx-auto flex items-center justify-center shadow-lg">
                <svg className="w-10 h-10 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
              </div>
              <h1 className="text-2xl font-bold text-white mt-6">{t("received_title")}</h1>
              <p className="text-teal-50 text-sm mt-2">{t("thank_you")}</p>
            </div>
            <div className="p-8 space-y-5">
              <p className="text-gray-700 text-sm leading-relaxed">{t("received_body")}</p>
              {referenceId && (
                <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wider">{t("reference_id")}</p>
                    <p className="text-lg font-bold text-teal-800">#{referenceId}</p>
                  </div>
                  <svg className="w-8 h-8 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                </div>
              )}
              <div className="pt-2 flex">
                <button onClick={() => window.location.reload()} className="flex-1 px-5 py-3 text-sm font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors">{t("submit_another")}</button>
              </div>
            </div>
          </div>
        </div>
        <PublicFooter t={t} />
      </>
    );
  }

  return wrap(
    <>
      <PublicHeader t={t} lang={lang} changeLang={changeLang} />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-100 text-teal-700 rounded-full text-xs font-semibold">
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 2a8 8 0 100 16 8 8 0 000-16zm1 11H9V7h2v6z" /></svg>
            {t("now_hiring")}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 mt-4">{t("hero_title")}</h1>
          <p className="text-gray-600 mt-2 text-sm max-w-xl mx-auto">{t("hero_desc")}</p>
        </div>

        {/* Before anything is filled in: what the recruitment process looks like.
          * New tab, so following the link never loses a half-filled form. */}
        {RECRUITMENT_INFO_URL && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
            <svg className="w-5 h-5 text-amber-600 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <p className="text-sm text-amber-900 flex-1">{t("recruit_info")}</p>
            <a href={RECRUITMENT_INFO_URL} target="_blank" rel="noopener noreferrer"
              className="shrink-0 text-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-xl transition-colors">
              {t("recruit_info_link")} ↗
            </a>
          </div>
        )}

        {/* Progress bar — equal-width grid columns rather than flex items, so a
          * long label can never widen its own column, squeeze its neighbours'
          * connectors or drag its circle out of line with the rest. */}
        <div className="mb-6 bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-4 sm:px-5">
          <div className="relative">
            {/* One continuous track behind the circles, inset by half a column
              * each side so it spans exactly first centre → last centre. */}
            <div
              className="absolute h-0.5 bg-gray-200 rounded-full overflow-hidden"
              style={{ top: "calc(1rem - 1px)", insetInlineStart: `${50 / STEPS.length}%`, insetInlineEnd: `${50 / STEPS.length}%` }}
            >
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-cyan-500 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }}
              />
            </div>

            <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>
              {STEPS.map((s) => {
                const done = s.num < step;
                const current = s.num === step;
                return (
                  <li key={s.num} className="flex flex-col items-center min-w-0">
                    {/* Completed steps are re-editable; upcoming ones are not
                      * reachable here because they have not been validated. */}
                    <button
                      type="button"
                      disabled={!done}
                      onClick={() => goToStep(s.num)}
                      aria-current={current ? "step" : undefined}
                      aria-label={s.label}
                      title={done ? s.label : undefined}
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        current
                          ? "bg-gradient-to-br from-teal-600 to-cyan-600 text-white ring-4 ring-teal-100 shadow-md"
                          : done
                            ? "bg-teal-100 text-teal-700 hover:bg-teal-200 hover:scale-105 cursor-pointer"
                            : "bg-gray-100 text-gray-400 cursor-default"
                      }`}
                    >
                      {done ? <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg> : s.num}
                    </button>
                    {/* min-h reserves two lines so every label block is the same
                      * height whether it wraps or not. */}
                    <span
                      className={`hidden sm:block mt-2 px-0.5 text-[10px] leading-[1.2] text-center break-words hyphens-auto min-h-[1.75rem] transition-colors ${
                        current ? "text-teal-700 font-semibold" : done ? "text-teal-600 font-medium" : "text-gray-400 font-medium"
                      }`}
                    >
                      {s.short}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="text-center text-[11px] text-gray-500 mt-3 sm:hidden">{t("step_of", { x: step, y: STEPS.length })} <span className="font-semibold text-teal-700">{cur.label}</span></p>
        </div>

        {/* Only one section renders at a time, so the on-screen order is the
          * order of SECTIONS above — not the order these blocks appear in. */}
        <form onSubmit={(e) => { e.preventDefault(); step === STEPS.length ? handleSubmit() : handleNext(); }}>
          {cur.key === "role" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <JobPicker t={t} jobPostings={jobPostings} selectedId={formData.job_posting_id}
                onSelect={(id) => {
                  setFormData((p) => ({ ...p, job_posting_id: id }));
                  if (errors.job_posting_id) setErrors((p) => ({ ...p, job_posting_id: null }));
                  // Clicking a card opens its full detail view straight away.
                  setStep(stepOf("job"));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                error={errors.job_posting_id} />
            </StepCard>
          )}

          {cur.key === "job" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <JobDetails t={t} dir={dir} job={selectedJob} onChangeJob={() => { setStep(stepOf("role")); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            </StepCard>
          )}

          {cur.key === "personal" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2"><Label required>{t("full_name")}</Label><input type="text" name="full_name" value={formData.full_name} onChange={handleChange} placeholder={t("ph_name")} className={errors.full_name ? inpError : inp} />{errors.full_name && <p className="text-red-500 text-xs mt-1">{errors.full_name}</p>}</div>
                <div><Label required>{t("contact_number")}</Label><input type="text" name="contact_number" value={formData.contact_number} onChange={handleChange} placeholder={t("ph_phone")} dir="ltr" className={errors.contact_number ? inpError : inp} />{errors.contact_number && <p className="text-red-500 text-xs mt-1">{errors.contact_number}</p>}</div>
                <div><Label required>{t("email")}</Label><input type="email" name="email" value={formData.email} onChange={handleChange} placeholder={t("ph_email")} dir="ltr" className={errors.email ? inpError : inp} />{errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}</div>
                <div><Label required>{t("dob")}</Label><DateField name="date_of_birth" value={formData.date_of_birth} onChange={handleChange} className={errors.date_of_birth ? inpError : inp} />{errors.date_of_birth && <p className="text-red-500 text-xs mt-1">{errors.date_of_birth}</p>}</div>
                {/* Optional, so nobody who does not have it to hand is blocked
                    from applying — but it is the one key that reliably matches
                    someone to an earlier application or to a WEN staff record. */}
                <div><Label>{t("national_id")}</Label><input type="text" name="national_id" value={formData.national_id} onChange={handleChange} placeholder={t("ph_national_id")} dir="ltr" className={errors.national_id ? inpError : inp} />{errors.national_id && <p className="text-red-500 text-xs mt-1">{errors.national_id}</p>}</div>
                {/* Optional, so no existing applicant is blocked and nobody is
                    forced to disclose. Recruitment filters on both. */}
                <div><Label>{t("gender")}</Label>
                  <select name="gender" value={formData.gender} onChange={handleChange} className={inp}>
                    <option value="">—</option>
                    <option value="male">{t("male")}</option>
                    <option value="female">{t("female")}</option>
                  </select>
                </div>
                <div><Label required>{t("native_language")}</Label>
                  <input type="text" name="native_language" value={formData.native_language} onChange={handleChange}
                    placeholder={t("ph_language")} className={errors.native_language ? inpError : inp} />
                  {errors.native_language && <p className="text-red-500 text-xs mt-1">{errors.native_language}</p>}
                </div>
                <div className="sm:col-span-2"><Label required>{t("current_address")}</Label><input type="text" name="current_address" value={formData.current_address} onChange={handleChange} placeholder={t("ph_address")} className={errors.current_address ? inpError : inp} />{errors.current_address && <p className="text-red-500 text-xs mt-1">{errors.current_address}</p>}</div>
                <div className="sm:col-span-2"><Label required>{t("place_of_origin")}</Label><input type="text" name="place_of_origin" value={formData.place_of_origin} onChange={handleChange} placeholder={t("ph_origin")} className={errors.place_of_origin ? inpError : inp} />{errors.place_of_origin && <p className="text-red-500 text-xs mt-1">{errors.place_of_origin}</p>}</div>
              </div>
            </StepCard>
          )}

          {/* One optional closing section holding two labelled groups: the
            * social profiles and the free-text comments. Every field here is
            * optional, which the note below states once for both. */}
          {cur.key === "social" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <p className="text-xs text-gray-500 -mt-2">{t("social_note")}</p>

              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 bg-teal-50 border-b border-teal-100 flex items-center gap-2">
                  <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={STEP_ICONS[3]} /></svg>
                  <p className="text-xs font-bold text-gray-800">{t("step4")}</p>
                </div>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div><Label>Facebook</Label><input type="text" name="facebook" value={formData.facebook} onChange={handleChange} placeholder={t("ph_profile")} dir="ltr" className={errors.facebook ? inpError : inp} />{errors.facebook && <p className="text-red-500 text-xs mt-1">{errors.facebook}</p>}</div>
                  <div><Label>Instagram</Label><input type="text" name="instagram" value={formData.instagram} onChange={handleChange} placeholder={t("ph_username")} dir="ltr" className={errors.instagram ? inpError : inp} />{errors.instagram && <p className="text-red-500 text-xs mt-1">{errors.instagram}</p>}</div>
                  <div><Label>Twitter / X</Label><input type="text" name="twitter_x" value={formData.twitter_x} onChange={handleChange} placeholder={t("ph_username")} dir="ltr" className={errors.twitter_x ? inpError : inp} />{errors.twitter_x && <p className="text-red-500 text-xs mt-1">{errors.twitter_x}</p>}</div>
                  <div><Label>YouTube</Label><input type="text" name="youtube" value={formData.youtube} onChange={handleChange} placeholder={t("ph_channel")} dir="ltr" className={errors.youtube ? inpError : inp} />{errors.youtube && <p className="text-red-500 text-xs mt-1">{errors.youtube}</p>}</div>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 bg-teal-50 border-b border-teal-100 flex items-center gap-2">
                  <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={COMMENT_ICON} /></svg>
                  <p className="text-xs font-bold text-gray-800">{t("additional_comments")}</p>
                </div>
                <div className="p-4">
                  <textarea name="notes" value={formData.notes} onChange={handleChange} rows={4} placeholder={t("ph_comments")} className={inp} />
                </div>
              </div>
            </StepCard>
          )}

          {cur.key === "motivation" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <div>
                <Label required>{t("introduction")}</Label>
                <Hint>{t("introduction_hint")}</Hint>
                <textarea name="introduction" value={formData.introduction} onChange={handleChange} rows={6} placeholder={t("ph_intro")} className={errors.introduction ? inpError : inp} />
                {errors.introduction && <p className="text-red-500 text-xs mt-1">{errors.introduction}</p>}
              </div>
              <div>
                <Label required>{t("why_role")}</Label>
                <Hint>{t("why_role_hint")}</Hint>
                <textarea name="motivation" value={formData.motivation} onChange={handleChange} rows={6} placeholder={t("ph_motivation")} className={errors.motivation ? inpError : inp} />
                {errors.motivation && <p className="text-red-500 text-xs mt-1">{errors.motivation}</p>}
              </div>
              <div>
                <Label>{t("unique_skills")}</Label>
                <Hint>{t("unique_skills_hint")}</Hint>
                <div className="space-y-2">
                  {formData.unique_skill.map((skill, index) => (
                    <div key={index} className="flex gap-2">
                      <input type="text" value={skill} onChange={(e) => handleSkillChange(index, e.target.value)} placeholder={t("skill_n", { n: index + 1 })} className={`${inp} flex-1`} />
                      <button type="button" onClick={() => removeSkill(index)} className="px-3 py-2.5 text-red-500 hover:bg-red-50 rounded-xl transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                    </div>
                  ))}
                  {errors.unique_skill && <p className="text-red-500 text-xs" data-field="unique_skill">{errors.unique_skill}</p>}
                  <button type="button" onClick={addSkill} className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-teal-600 bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>{t("add_skill")}</button>
                </div>
              </div>
            </StepCard>
          )}

          {cur.key === "education" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><Label required>{t("education_level")}</Label><select name="education_level" value={formData.education_level} onChange={handleChange} className={errors.education_level ? inpError : inp}>{EDU_OPTS.map((o) => <option key={o.value} value={o.value}>{t(o.key)}</option>)}</select>{errors.education_level && <p className="text-red-500 text-xs mt-1">{errors.education_level}</p>}</div>
                <div><Label required>{t("field_of_study")}</Label><input type="text" name="field_of_study" value={formData.field_of_study} onChange={handleChange} placeholder={t("ph_field")} className={errors.field_of_study ? inpError : inp} />{errors.field_of_study && <p className="text-red-500 text-xs mt-1">{errors.field_of_study}</p>}</div>
                <div><Label required>{t("institution")}</Label><input type="text" name="institution_name" value={formData.institution_name} onChange={handleChange} placeholder={t("ph_institution")} className={errors.institution_name ? inpError : inp} />{errors.institution_name && <p className="text-red-500 text-xs mt-1">{errors.institution_name}</p>}</div>
              </div>
            </StepCard>
          )}

          {cur.key === "work" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              {/* Total years leads the section: it decides whether a first job
                * entry is expected at all (0 years = no entry required). */}
              <div><Label required>{t("total_exp")}</Label><input type="number" name="total_experience_years" value={formData.total_experience_years} onChange={handleChange} min={0} dir="ltr" className={`${errors.total_experience_years ? inpError : inp} sm:max-w-xs`} />{errors.total_experience_years && <p className="text-red-500 text-xs mt-1">{errors.total_experience_years}</p>}</div>
              <div className="space-y-4">
                {workExperiences.map((exp, index) => (
                  <div key={index} className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-500">{t("experience_n", { n: index + 1 })}</span>
                      <button type="button" onClick={() => removeWorkExperience(index)} className="text-red-500 hover:bg-red-50 p-1 rounded-lg transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input type="text" value={exp.company_name} onChange={(e) => handleWorkExperienceChange(index, "company_name", e.target.value)} placeholder={t("company")} className={inp} />
                      <input type="text" value={exp.job_title} onChange={(e) => handleWorkExperienceChange(index, "job_title", e.target.value)} placeholder={t("job_title")} className={inp} />
                      <input type="text" value={exp.duration} onChange={(e) => handleWorkExperienceChange(index, "duration", e.target.value)} placeholder={t("duration")} className={inp} />
                    </div>
                    <textarea value={exp.responsibilities} onChange={(e) => handleWorkExperienceChange(index, "responsibilities", e.target.value)} placeholder={t("responsibilities")} rows={2} className={inp} />
                  </div>
                ))}
                {errors.work_experiences && <p className="text-red-500 text-xs">{errors.work_experiences}</p>}
                {workExperiences.length < MAX_EXPERIENCES && (
                  <button type="button" onClick={addWorkExperience} className="w-full py-2.5 border-2 border-dashed border-gray-300 text-gray-500 rounded-xl hover:border-teal-400 hover:text-teal-600 transition-colors text-sm font-medium">{t("add_experience")}</button>
                )}

                {(() => {
                  const selected = selectedJob;
                  if (!selected || !selected.requirements || selected.requirements.length === 0) return null;
                  const toggleReq = (req) => setMetRequirements((prev) => prev.includes(req) ? prev.filter((r) => r !== req) : [...prev, req]);
                  return (
                    <div className="mt-2 bg-white rounded-xl border border-gray-200 overflow-hidden">
                      <div className="px-4 py-3 bg-teal-50 border-b border-teal-100 flex items-center gap-2">
                        <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
                        <p className="text-xs font-bold text-gray-800">{t("job_requirements")}</p>
                      </div>
                      <div className="p-4">
                        <p className="text-[10px] text-gray-500 mb-3">{t("req_note")}</p>
                        <div className="space-y-1.5">
                          {selected.requirements.map((req, i) => {
                            const checked = metRequirements.includes(req);
                            return (
                              <button key={i} type="button" onClick={() => toggleReq(req)} className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${checked ? "bg-teal-50 border-teal-200" : "bg-white border-gray-200 hover:border-teal-300"}`}>
                                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${checked ? "bg-teal-600 border-teal-600" : "border-gray-300"}`}>{checked && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}</div>
                                <span className={`text-xs ${checked ? "text-teal-700 font-medium" : "text-gray-700"}`}>{req}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </StepCard>
          )}

          {/* ── Section 7 · talents & key skills ─────────────────────── */}
          {cur.key === "talents" && (
            <div className="space-y-5">
              <div>
                <Label required>{t("key_skills")}</Label>
                <textarea name="key_skills" value={formData.key_skills} onChange={handleChange} rows={5}
                  placeholder={t("ph_key_skills")} className={errors.key_skills ? inpError : inp} />
                {errors.key_skills && <p className="text-red-500 text-xs mt-1">{errors.key_skills}</p>}
              </div>
            </div>
          )}

          {/* ── Section 8 · familiarity with Wifaq ───────────────────────── */}
          {cur.key === "wifaq" && (
            <div className="space-y-5">
              <div>
                <Label required>{t("how_heard")}</Label>
                <select name="how_heard" value={formData.how_heard} onChange={handleChange}
                  className={errors.how_heard ? inpError : inp}>
                  {HOW_HEARD_OPTS.map((o) => <option key={o.key} value={o.value}>{t(o.key)}</option>)}
                </select>
                {errors.how_heard && <p className="text-red-500 text-xs mt-1">{errors.how_heard}</p>}
              </div>
              <div>
                <Label required>{t("about_wifaq")}</Label>
                <textarea name="about_wifaq" value={formData.about_wifaq} onChange={handleChange} rows={4}
                  placeholder={t("ph_about_wifaq")} className={errors.about_wifaq ? inpError : inp} />
                {errors.about_wifaq && <p className="text-red-500 text-xs mt-1">{errors.about_wifaq}</p>}
              </div>
              <div>
                <Label required>{t("known_person")}</Label>
                <textarea name="known_person" value={formData.known_person} onChange={handleChange} rows={2}
                  placeholder={t("ph_known_person")} className={errors.known_person ? inpError : inp} />
                {errors.known_person && <p className="text-red-500 text-xs mt-1">{errors.known_person}</p>}
              </div>
            </div>
          )}

          {/* ── Section 9 · values & personality, plus the optional block ── */}
          {cur.key === "values" && (
            <div className="space-y-5">
              <div data-field="scenario_answer">
                <Label required>{t("scenario_q")}</Label>
                <div className={`space-y-2 mt-1 rounded-xl ${errors.scenario_answer ? "border border-red-400 bg-red-50 p-3" : ""}`}>
                  {SCENARIO_OPTS.map((o) => (
                    <label key={o.value}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                        formData.scenario_answer === o.value
                          ? "border-teal-500 bg-teal-50"
                          : "border-gray-200 bg-white hover:border-teal-300"}`}>
                      <input type="radio" name="scenario_answer" value={o.value}
                        checked={formData.scenario_answer === o.value} onChange={handleChange}
                        className="mt-0.5 accent-teal-600 shrink-0" />
                      <span className="text-sm text-gray-700">{t(o.key)}</span>
                    </label>
                  ))}
                </div>
                {errors.scenario_answer && <p className="text-red-500 text-xs mt-1">{errors.scenario_answer}</p>}
              </div>

              <div>
                <Label required>{t("responsibility_def")}</Label>
                <textarea name="responsibility_definition" value={formData.responsibility_definition}
                  onChange={handleChange} rows={3} placeholder={t("ph_responsibility")}
                  className={errors.responsibility_definition ? inpError : inp} />
                {errors.responsibility_definition && <p className="text-red-500 text-xs mt-1">{errors.responsibility_definition}</p>}
              </div>

              <div>
                <Label required>{t("beyond_duty")}</Label>
                <textarea name="beyond_duty_example" value={formData.beyond_duty_example}
                  onChange={handleChange} rows={4} placeholder={t("ph_beyond_duty")}
                  className={errors.beyond_duty_example ? inpError : inp} />
                {errors.beyond_duty_example && <p className="text-red-500 text-xs mt-1">{errors.beyond_duty_example}</p>}
              </div>

              {/* Optional by design — asked, but never a barrier to applying. */}
              <div className="pt-4 mt-2 border-t border-gray-200">
                <h3 className="text-sm font-bold text-gray-800">{t("optional_block")}</h3>
                <p className="text-xs text-gray-500 mt-0.5 mb-4">{t("optional_hint")}</p>
                <div className="space-y-5">
                  <div>
                    <Label>{t("inspiration")}</Label>
                    <textarea name="inspiration" value={formData.inspiration} onChange={handleChange}
                      rows={2} placeholder={t("ph_inspiration")} className={errors.inspiration ? inpError : inp} />{errors.inspiration && <p className="text-red-500 text-xs mt-1">{errors.inspiration}</p>}
                  </div>
                  <div>
                    <Label>{t("life_principles")}</Label>
                    <textarea name="life_principles" value={formData.life_principles} onChange={handleChange}
                      rows={3} placeholder={t("ph_life_principles")} className={errors.life_principles ? inpError : inp} />{errors.life_principles && <p className="text-red-500 text-xs mt-1">{errors.life_principles}</p>}
                  </div>
                  <div>
                    <Label>{t("time_management")}</Label>
                    <textarea name="time_management" value={formData.time_management} onChange={handleChange}
                      rows={3} placeholder={t("ph_time_management")} className={errors.time_management ? inpError : inp} />{errors.time_management && <p className="text-red-500 text-xs mt-1">{errors.time_management}</p>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Section 12 · vision & awareness ── */}
          {cur.key === "vision" && (
            <div className="space-y-5">
              <div>
                <Label required>{t("world_problems")}</Label>
                <textarea name="world_problems" value={formData.world_problems}
                  onChange={handleChange} rows={3} placeholder={t("ph_world_problems")}
                  className={errors.world_problems ? inpError : inp} />
                {errors.world_problems && <p className="text-red-500 text-xs mt-1">{errors.world_problems}</p>}
              </div>

              <div>
                <Label required>{t("afghanistan_problem")}</Label>
                <textarea name="afghanistan_problem" value={formData.afghanistan_problem}
                  onChange={handleChange} rows={3} placeholder={t("ph_afghanistan_problem")}
                  className={errors.afghanistan_problem ? inpError : inp} />
                {errors.afghanistan_problem && <p className="text-red-500 text-xs mt-1">{errors.afghanistan_problem}</p>}
              </div>

              <div>
                <Label required>{t("positive_change")}</Label>
                <textarea name="positive_change" value={formData.positive_change}
                  onChange={handleChange} rows={3} placeholder={t("ph_positive_change")}
                  className={errors.positive_change ? inpError : inp} />
                {errors.positive_change && <p className="text-red-500 text-xs mt-1">{errors.positive_change}</p>}
              </div>
            </div>
          )}

          {cur.key === "voice" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <div>
                <Label required>{t("voice_q")}</Label>
                <Hint>{t("voice_hint")}</Hint>
                {/* Why we ask: the tone of a live voice tells us something a
                  * written answer (or an AI one) cannot. */}
                <p className="text-[12px] leading-relaxed text-teal-800 bg-teal-50 border border-teal-100 rounded-xl px-3.5 py-2.5 mb-4">{t("voice_why")}</p>
                <VoiceRecorder t={t} dir={dir} value={voiceRecording} onChange={setVoiceRecording} error={errors.voice_recording} />
              </div>
            </StepCard>
          )}

          {cur.key === "documents" && (
            <StepCard icon={cur.icon} label={cur.label} desc={cur.desc}>
              <div className="space-y-3">
                {DOC_TYPES.map((doc) => (
                  <div key={doc.key} className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${documents[doc.key] ? "bg-teal-50/50 border-teal-200" : errors[doc.key] ? "bg-red-50 border-red-200" : "border-gray-200 hover:border-teal-200"}`}>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${documents[doc.key] ? "bg-teal-100 text-teal-600" : "bg-gray-100 text-gray-400"}`}>
                      {documents[doc.key] ? <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg> : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-gray-700">{t(doc.labelKey)} {doc.required && <span className="text-red-400">*</span>}</p>
                      {documents[doc.key] ? <p className="text-[10px] text-teal-600 font-medium truncate">{documents[doc.key].name}</p> : <p className="text-[10px] text-gray-400">{t("max_file")}</p>}
                      {errors[doc.key] && !documents[doc.key] && <p className="text-red-500 text-[10px] mt-0.5">{errors[doc.key]}</p>}
                    </div>
                    <label className="px-3 py-1.5 bg-teal-50 text-teal-700 rounded-lg text-[11px] font-semibold cursor-pointer hover:bg-teal-100 transition-all flex-shrink-0">{documents[doc.key] ? t("change") : t("upload")}<input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => handleFileChange(e, doc.key)} className="hidden" /></label>
                  </div>
                ))}
              </div>

              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5 mt-4">
                <p className="text-xs font-bold text-gray-700">{t("review")}</p>
                {[
                  { label: t("s_job"), value: selectedJob?.title || "—" },
                  { label: t("s_applicant"), value: formData.full_name || "—" },
                  { label: t("s_email"), value: formData.email || "—" },
                  { label: t("s_contact"), value: formData.contact_number || "—" },
                  { label: t("s_education"), value: t(EDU_OPTS.find((e) => e.value === formData.education_level)?.key || "edu_other") },
                  { label: t("s_experience"), value: t("years", { n: formData.total_experience_years || 0 }) },
                ].map((r) => (
                  <div key={r.label} className="flex items-center justify-between py-1.5 border-b border-gray-100 last:border-0">
                    <span className="text-xs text-gray-500">{r.label}</span>
                    <span className="text-xs font-semibold text-gray-800 text-right">{r.value}</span>
                  </div>
                ))}
              </div>
            </StepCard>
          )}

          <div className="flex items-center justify-between mt-6">
            <button type="button" onClick={() => step > 1 && setStep((s) => s - 1)} disabled={step === 1} className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <svg className={`w-4 h-4 ${dir === "rtl" ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
              {t("back")}
            </button>
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex gap-1">{STEPS.map((s) => <div key={s.num} className={`h-1.5 rounded-full transition-all ${s.num === step ? "w-6 bg-teal-600" : s.num < step ? "w-3 bg-teal-300" : "w-3 bg-gray-200"}`} />)}</div>
              {step < STEPS.length ? (
                <button type="button" onClick={handleNext} aria-disabled={!canNext()} className={`flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 rounded-xl hover:from-teal-700 hover:to-cyan-700 transition-all shadow-sm ${canNext() ? "" : "opacity-60"}`}>
                  {cur.key === "job" ? t("jd_apply") : t("continue")}
                  <svg className={`w-4 h-4 ${dir === "rtl" ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
                </button>
              ) : (
                <button type="button" onClick={handleSubmit} disabled={saving} className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 rounded-xl hover:from-teal-700 hover:to-cyan-700 transition-all disabled:opacity-50 shadow-sm">
                  {saving ? <><svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>{t("submitting")}</> : <><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>{t("submit")}</>}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
      <PublicFooter t={t} />
    </>
  );
}

/* Voice introduction recorder.
 *
 * Captures a spoken answer with the browser's MediaRecorder and hands the
 * resulting audio File back to the form, which uploads it as a
 * voice_introduction document on submit. Everything is local until then —
 * the clip is never sent while the applicant is still deciding to re-record.
 */
function VoiceRecorder({ t, dir, value, onChange, error }) {
  const MAX_SECONDS = 180;
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  // Object URL for the recorded take. Seeded from `value` so returning to this
  // step from an earlier one still shows the clip; mirrored into previewRef
  // (written in an effect, never read during render) so it can be revoked the
  // moment a new take replaces it or the step unmounts.
  const [previewUrl, setPreviewUrl] = useState(() => (value ? URL.createObjectURL(value) : null));
  const previewRef = useRef(null);

  const setPreview = (file) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  };

  const releaseStream = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((tr) => tr.stop()); streamRef.current = null; }
  };

  useEffect(() => { previewRef.current = previewUrl; }, [previewUrl]);
  // Free the mic stream and the preview blob when the step unmounts.
  useEffect(() => () => { releaseStream(); if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);

  const pickMime = () => {
    if (typeof MediaRecorder === "undefined") return "";
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || "";
  };
  const extFor = (mime) => (mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm");

  const stop = () => { if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop(); };

  // Hard cap: stop automatically rather than let a rambling answer balloon
  // the upload past the size the endpoint allows.
  useEffect(() => { if (recording && seconds >= MAX_SECONDS) stop(); }, [seconds, recording]);

  const start = async () => {
    onChange(null);
    setSeconds(0);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      Swal.fire(t("voice_record"), t("voice_mic_denied"), "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        const file = new File([blob], `voice-introduction.${extFor(type)}`, { type });
        releaseStream();
        setRecording(false);
        onChange(file);
        setPreview(file);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      releaseStream();
      setRecording(false);
      Swal.fire(t("voice_record"), t("voice_mic_denied"), "error");
    }
  };

  const clear = () => { onChange(null); setSeconds(0); setPreview(null); };

  return (
    <div dir={dir} data-field="voice_recording">
      {!recording && !value && (
        <button type="button" onClick={start}
          className={`w-full flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold rounded-xl transition-colors ${error ? "bg-red-50 text-red-600 border border-red-300 hover:bg-red-100" : "bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100"}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0M12 18v3m-3 0h6" /></svg>
          {t("voice_record")}
        </button>
      )}

      {recording && (
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 bg-red-50 border border-red-200 rounded-xl">
          <span className="flex items-center gap-2.5 text-sm font-medium text-red-600">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
            </span>
            {t("voice_listening")} <span className="tabular-nums" dir="ltr">{t("voice_sec", { n: seconds })}</span>
          </span>
          <button type="button" onClick={stop} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-xl transition-colors">{t("voice_stop")}</button>
        </div>
      )}

      {!recording && value && (
        <div className="space-y-3">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">{t("voice_playback")}</p>
          <audio controls src={previewUrl} className="w-full" />
          <button type="button" onClick={clear} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-teal-600 bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0M12 18v3m-3 0h6" /></svg>
            {t("voice_re_record")}
          </button>
        </div>
      )}

      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function LangSwitch({ lang, changeLang }) {
  return (
    <div className="flex items-center bg-gray-100 rounded-lg p-0.5" dir="ltr">
      {LANGS.map((l) => (
        <button key={l.code} onClick={() => changeLang(l.code)} className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${lang === l.code ? "bg-teal-600 text-white" : "text-gray-600 hover:text-gray-800"}`}>{l.label}</button>
      ))}
    </div>
  );
}

function JobPicker({ t, jobPostings, selectedId, onSelect, error }) {
  const [query, setQuery] = useState("");
  const [fLoc, setFLoc] = useState("");
  const [fInst, setFInst] = useState("");
  const [fBranch, setFBranch] = useState("");
  if (jobPostings.length === 0) {
    return (
      <div className="text-center py-10">
        <div className="w-16 h-16 mx-auto bg-gray-100 rounded-2xl flex items-center justify-center"><svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01" /></svg></div>
        <p className="text-sm font-semibold text-gray-700 mt-4">{t("no_positions")}</p>
        <p className="text-xs text-gray-500 mt-1">{t("check_back")}</p>
      </div>
    );
  }
  /* Facet choices are derived from the postings actually on offer, not a
   * hard-coded list — so a facility only appears as a filter once a live
   * vacancy carries it, and it disappears when the last such posting closes.
   * A facet with fewer than two distinct values is hidden: one option is not a
   * choice, so it would only add clutter. */
  const uniq = (key) => Array.from(new Set(
    jobPostings.map((jp) => (jp[key] == null ? "" : String(jp[key]).trim())).filter(Boolean)
  )).sort((a, b) => a.localeCompare(b));
  const locOptions = uniq("location");
  const instOptions = uniq("institution");
  const branchOptions = uniq("branch");

  const q = query.trim().toLowerCase();
  const filtered = jobPostings.filter((jp) => {
    if (fLoc && String(jp.location || "").trim() !== fLoc) return false;
    if (fInst && String(jp.institution || "").trim() !== fInst) return false;
    if (fBranch && String(jp.branch || "").trim() !== fBranch) return false;
    if (q && ![jp.code, jp.title, jp.location, jp.institution, jp.branch, jp.position_title, jp.department, jp.employment_type].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))) return false;
    return true;
  });

  const filtersActive = !!(fLoc || fInst || fBranch || q);
  const clearAll = () => { setFLoc(""); setFInst(""); setFBranch(""); setQuery(""); };
  const anyFacet = locOptions.length > 1 || instOptions.length > 1 || branchOptions.length > 1;
  // How many facets will actually render — drives the column count so a single
  // filter owns the whole row instead of sitting stranded in half the width.
  const facetCount = [locOptions, instOptions, branchOptions].filter((o) => o.length > 1).length;
  /* Each facet is a searchable Select2 filling the whole row. A lone filter
   * reads as a deliberate, full-width control instead of a tiny orphaned
   * dropdown, and once Ghazni adds more stations/institutions the box already
   * scrolls and filters rather than cramming a long native list. */
  const facet = (label, value, set, options, allLabel) => (
    <div>
      <label className="block text-[11px] font-semibold text-gray-500 mb-1">{label}</label>
      <Select2 size="md" value={value} onChange={set} options={options} placeholder={allLabel} />
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold text-gray-800">{t(jobPostings.length === 1 ? "open_position" : "open_positions", { n: jobPostings.length })}</p>
        <p className="text-xs text-gray-500">{filtersActive ? t("showing_of", { n: filtered.length, total: jobPostings.length }) : t("choose_role")}</p>
      </div>

      {(jobPostings.length > 3 || anyFacet) && (
        <div className="bg-white rounded-2xl ring-1 ring-gray-200 shadow-sm p-3 space-y-3">
          {jobPostings.length > 3 && (
            <div className="relative">
              <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search_positions")} className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-colors" />
            </div>
          )}
          {anyFacet && (
            <div className={`grid gap-3 ${facetCount >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : facetCount === 2 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
              {locOptions.length > 1 && facet(t("filter_location"), fLoc, setFLoc, locOptions, t("all_locations"))}
              {instOptions.length > 1 && facet(t("filter_institution"), fInst, setFInst, instOptions, t("all_institutions"))}
              {branchOptions.length > 1 && facet(t("filter_branch"), fBranch, setFBranch, branchOptions, t("all_branches"))}
            </div>
          )}
          {filtersActive && (
            <div className="flex justify-end pt-0.5">
              <button type="button" onClick={clearAll} className="inline-flex items-center gap-1 text-[11px] text-gray-500 font-medium hover:text-teal-600 transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                {t("clear_filters")}
              </button>
            </div>
          )}
        </div>
      )}


      {filtered.length === 0 ? (
        <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200">
          <p className="text-sm text-gray-500">{q ? t("no_match", { q: query }) : t("no_filter_match")}</p>
          <button type="button" onClick={clearAll} className="text-xs text-teal-600 font-medium mt-1 hover:underline">{filtersActive ? t("clear_filters") : t("clear_search")}</button>
        </div>
      ) : (

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{filtered.map((jp) => <JobCard key={jp.id} t={t} job={jp} selected={parseInt(selectedId) === jp.id} onClick={() => onSelect(jp.id)} />)}</div>
      )}
      {error && <p className="text-red-500 text-xs flex items-center gap-1"><svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>{error}</p>}
    </div>
  );
}

/* Deadline countdown shared by the job card and the job detail view. */
function deadlineInfo(job, t) {
  // No deadline is not "unknown" — it is a vacancy that stays open until the
  // school closes it by hand. Applicants were left guessing by a blank space
  // where every other posting shows a countdown.
  const openEnded = { label: t("no_deadline"), urgent: false, closed: false, date: t("no_deadline") };
  if (!job?.deadline_date) return openEnded;
  const d = new Date(job.deadline_date);
  if (isNaN(d.getTime())) return openEnded;
  const days = Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24));
  const date = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  if (days < 0) return { label: t("closed"), urgent: true, closed: true, date };
  if (days === 0) return { label: t("closes_today"), urgent: true, closed: false, date };
  if (days <= 7) return { label: days === 1 ? t("day_left") : t("days_left", { n: days }), urgent: true, closed: false, date };
  return { label: t("closes_on", { d: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) }), urgent: false, closed: false, date };
}

function JobCard({ t, job, selected, onClick }) {
  const dept = job.department?.replace(/_/g, " ");
  const empType = job.employment_type?.replace(/_/g, " ");
  const { label: deadlineLabel, urgent: deadlineUrgent } = deadlineInfo(job, t);
  return (
    <button type="button" onClick={onClick} className={`group relative text-left rounded-2xl border-2 bg-white overflow-hidden transition-all hover:shadow-md ${selected ? "border-teal-500 ring-4 ring-teal-100 shadow-md" : "border-gray-200 hover:border-teal-300"}`}>
      {selected && <div className="absolute top-3 right-3 w-7 h-7 bg-teal-600 rounded-full flex items-center justify-center shadow-md z-10"><svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg></div>}
      <div className={`h-1.5 ${selected ? "bg-gradient-to-r from-teal-500 to-cyan-500" : "bg-gray-100 group-hover:bg-teal-200"}`} />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${selected ? "bg-gradient-to-br from-teal-600 to-cyan-600 text-white" : "bg-teal-50 text-teal-600 group-hover:bg-teal-100"}`}><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg></div>
          <div className="flex-1 min-w-0">
            {job.code && <p className="text-[10px] font-semibold text-teal-600 tracking-wider mb-0.5" dir="ltr">{job.code}</p>}
            <p className="text-sm font-bold text-gray-900 leading-tight pr-8">{job.title}</p>
            {job.position_title && job.position_title !== job.title && <p className="text-xs text-gray-500 mt-0.5 truncate">{job.position_title}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          {dept && <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-teal-50 text-teal-700 rounded-md text-[10px] font-semibold capitalize">{dept}</span>}
          {empType && <span className="inline-flex items-center px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md text-[10px] font-semibold capitalize">{empType}</span>}
          {job.location && <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-50 text-gray-600 rounded-md text-[10px] font-semibold">{job.location}</span>}
          {job.institution && <span className="inline-flex items-center px-2 py-0.5 bg-amber-50 text-amber-700 rounded-md text-[10px] font-semibold">{job.institution}</span>}
          {job.branch && <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 text-sky-700 rounded-md text-[10px] font-semibold">{job.branch}</span>}
        </div>
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
          <div className="flex items-center gap-3 text-[11px] text-gray-500">
            {job.number_of_positions ? <span>{t("n_open", { n: job.number_of_positions })}</span> : null}
            {job.experience_years ? <span>{t("n_yrs", { n: job.experience_years })}</span> : null}
          </div>
          {deadlineLabel && <span className={`text-[11px] font-semibold ${deadlineUrgent ? "text-red-600" : "text-gray-500"}`}>{deadlineLabel}</span>}
        </div>
      </div>
    </button>
  );
}

const FACT_ICON = {
  department: "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4",
  employment: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
  location: "M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z",
  positions: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  experience: "M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
  reporting: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  deadline: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  posted: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
  title: "M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
};

/* Every fact stays on screen even when the posting left it blank, so the
 * overview reads as a complete spec sheet rather than a patchy list. */
function Fact({ t, icon, label, value, capitalize }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div className="flex items-start gap-2.5">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${empty ? "bg-gray-100 text-gray-400" : "bg-teal-50 text-teal-600"}`}>
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={icon} /></svg>
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
        {empty
          ? <p className="text-xs text-gray-400 italic">{t("jd_not_specified")}</p>
          : <p className={`text-xs font-semibold text-gray-800 break-words ${capitalize ? "capitalize" : ""}`}>{value}</p>}
      </div>
    </div>
  );
}

function SectionTitle({ icon, children }) {
  return (
    <div className="flex items-center gap-2 mb-2.5">
      <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} /></svg>
      <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">{children}</p>
    </div>
  );
}

/* Full read-only view of the picked job posting — shown between "Position" and
 * "About You" so the applicant knows exactly what they're applying to. */
function JobDetails({ t, dir, job, onChangeJob }) {
  if (!job) {
    return (
      <div className="text-center py-10">
        <div className="w-16 h-16 mx-auto bg-gray-100 rounded-2xl flex items-center justify-center">
          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={FACT_ICON.title} /></svg>
        </div>
        <p className="text-sm text-gray-600 mt-4">{t("jd_none")}</p>
        <button type="button" onClick={onChangeJob} className="mt-3 px-4 py-2 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors">{t("jd_change")}</button>
      </div>
    );
  }

  const dl = deadlineInfo(job, t);
  const dept = job.department?.replace(/_/g, " ");
  const empType = job.employment_type?.replace(/_/g, " ");
  const requirements = Array.isArray(job.requirements) ? job.requirements.filter((r) => String(r).trim() !== "") : [];
  // Both description sources, blanks dropped and identical text shown once.
  const descriptions = [...new Set([job.description, job.position_description].map((d) => (d || "").trim()).filter(Boolean))];
  const fmtDate = (v) => {
    if (!v) return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  };

  return (
    <div className="space-y-5">
      {/* Title banner */}
      <div className="rounded-2xl bg-gradient-to-br from-teal-600 to-cyan-600 px-5 py-5 text-white">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={FACT_ICON.title} /></svg>
          </div>
          <div className="min-w-0 flex-1">
            {job.code && <p className="text-[10px] font-semibold text-teal-50 tracking-wider mb-0.5" dir="ltr">{job.code}</p>}
            <h2 className="text-lg font-bold leading-snug">{job.title}</h2>
            {job.position_title && job.position_title !== job.title && <p className="text-teal-50 text-xs mt-0.5">{job.position_title}</p>}
            <div className="flex flex-wrap items-center gap-1.5 mt-3">
              {dept && <span className="px-2 py-0.5 bg-white/20 rounded-md text-[10px] font-semibold capitalize">{dept}</span>}
              {empType && <span className="px-2 py-0.5 bg-white/20 rounded-md text-[10px] font-semibold capitalize">{empType}</span>}
              {job.location && <span className="px-2 py-0.5 bg-white/20 rounded-md text-[10px] font-semibold">{job.location}</span>}
              {dl.label && <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${dl.urgent ? "bg-red-500 text-white" : "bg-white/20"}`}>{dl.label}</span>}
            </div>
          </div>
        </div>
      </div>

      {dl.closed && (
        <div className="flex items-start gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-xl">
          <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
          <p className="text-xs text-red-700 font-medium">{t("jd_closed")}</p>
        </div>
      )}

      {/* Overview facts */}
      <div className="rounded-2xl border border-gray-200 p-4">
        <SectionTitle icon="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z">{t("jd_overview")}</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Fact t={t} icon={FACT_ICON.title} label={t("jd_position_title")} value={job.position_title || job.position_title_native} />
          <Fact t={t} icon={FACT_ICON.department} label={t("jd_department")} value={dept} capitalize />
          <Fact t={t} icon={FACT_ICON.employment} label={t("jd_employment")} value={empType} capitalize />
          <Fact t={t} icon={FACT_ICON.location} label={t("jd_location")} value={job.location} />
          <Fact t={t} icon={FACT_ICON.department} label={t("jd_institution")} value={job.institution} />
          <Fact t={t} icon={FACT_ICON.reporting} label={t("jd_branch")} value={job.branch} />
          <Fact t={t} icon={FACT_ICON.positions} label={t("jd_positions")} value={job.number_of_positions ? t("jd_n_positions", { n: job.number_of_positions }) : null} />
          <Fact t={t} icon={FACT_ICON.experience} label={t("jd_experience")} value={job.experience_years ? t("jd_min_yrs", { n: job.experience_years }) : null} />
          <Fact t={t} icon={FACT_ICON.reporting} label={t("jd_reporting")} value={job.reporting_to} />
          <Fact t={t} icon={FACT_ICON.deadline} label={t("jd_deadline")} value={dl.date} />
          <Fact t={t} icon={FACT_ICON.posted} label={t("jd_posted")} value={fmtDate(job.posted_at)} />
        </div>
      </div>

      {/* Description — the posting's own text plus the position title's, since
        * either or both may be filled in by the recruitment team. */}
      <div className="rounded-2xl border border-gray-200 p-4">
        <SectionTitle icon="M4 6h16M4 12h16M4 18h7">{t("jd_description")}</SectionTitle>
        {descriptions.length > 0 ? (
          <div className="space-y-3">
            {descriptions.map((d, i) => (
              <p key={i} className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">{d}</p>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic">{t("jd_no_desc")}</p>
        )}
      </div>

      {/* Requirements */}
      <div className="rounded-2xl border border-gray-200 p-4">
        <SectionTitle icon="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z">{t("jd_requirements")}</SectionTitle>
        {requirements.length > 0 ? (
          <ul className="space-y-2">
            {requirements.map((req, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                </span>
                <span className="text-sm text-gray-700 leading-relaxed">{req}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-gray-400 italic">{t("jd_no_req")}</p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
        <p className="text-xs text-gray-500">{t("jd_note")}</p>
        <button type="button" onClick={onChangeJob} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors flex-shrink-0">
          <svg className={`w-3.5 h-3.5 ${dir === "rtl" ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          {t("jd_change")}
        </button>
      </div>
    </div>
  );
}

function PublicHeader({ t, lang, changeLang }) {
  return (
    <header className="bg-white border-b border-gray-100 shadow-sm sticky top-0 z-10">
      <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-teal-600 to-cyan-600 rounded-xl flex items-center justify-center shadow-sm"><svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" /></svg></div>
          <div><p className="text-sm font-bold text-gray-900">Wifaq Educational and Academic Network</p><p className="text-[11px] text-gray-500">{t("portal")}</p></div>
        </div>
        <LangSwitch lang={lang} changeLang={changeLang} />
      </div>
    </header>
  );
}

function PublicFooter({ t }) {
  return (
    <footer className="mt-12 border-t border-gray-100 bg-white">
      <div className="max-w-4xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-gray-500">{t("rights", { y: new Date().getFullYear() })}</p>
        <p className="text-[11px] text-gray-400">{t("confidential")}</p>
      </div>
    </footer>
  );
}
