/**
 * Ready-made emails to applicants. Placeholders are filled per person on the
 * server: {name} {position} {date} {time} {location}. `confirm` adds a private
 * link so the applicant can accept or decline.
 */
export const APPLICANT_EMAIL_TEMPLATES = [
  {
    key: "written_test",
    label: "Written test invitation",
    button: "Notify for written test",
    confirm: true,
    subject: "Invitation to the written test — {position}",
    message:
      "Thank you for applying for the {position} position at Wifaq Educational and Academic Network.\n\nWe are pleased to invite you to a written test:\n\nDate: {date}\nTime: {time}\nLocation: {location}\n\nPlease arrive 15 minutes early and bring your ID card (Tazkira) and a pen.",
  },
  {
    key: "demo_class",
    label: "Demo class invitation",
    button: "Invite for Demo Class",
    confirm: true,
    subject: "Invitation to a demo class — {position}",
    message:
      "Thank you for applying for the {position} position at Wifaq Educational and Academic Network.\n\nWe would like to invite you to teach a demo class:\n\nDate: {date}\nTime: {time}\nLocation: {location}\n\nPlease arrive 15 minutes early, bring your ID card (Tazkira), and prepare a short lesson you can teach for the panel.",
  },
  {
    key: "interview",
    label: "Interview invitation",
    confirm: true,
    subject: "Interview invitation — {position}",
    message:
      "Thank you for your interest in the {position} position.\n\nWe would like to invite you to an interview:\n\nDate: {date}\nTime: {time}\nLocation: {location}\n\nPlease bring your ID card (Tazkira) and copies of your certificates.",
  },
  {
    key: "under_review",
    label: "Application received / under review",
    confirm: false,
    subject: "Your application for {position}",
    message:
      "Thank you for applying for the {position} position at Wifaq Educational and Academic Network.\n\nWe have received your application and it is under review. We will contact you about the next step.",
  },
  {
    key: "not_selected",
    label: "Not selected",
    confirm: false,
    subject: "Your application for {position}",
    message:
      "Thank you for your interest in the {position} position and for the time you gave to your application.\n\nAfter careful review, we will not be moving forward with your application at this time. We encourage you to apply for future openings.",
  },
];

export const blankApplicantEmail = () => ({
  template: "",
  subject: "",
  message: "",
  ask_confirmation: false,
  event_at: "",
  location: "",
});

export function applicantEmailFromTemplate(key, previous = blankApplicantEmail()) {
  const template = APPLICANT_EMAIL_TEMPLATES.find((item) => item.key === key);
  if (!template) return { ...previous, template: "" };
  return {
    ...previous,
    template: template.key,
    subject: template.subject,
    message: template.message,
    ask_confirmation: template.confirm,
  };
}
