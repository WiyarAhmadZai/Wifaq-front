import { useEffect, useState } from "react";
import { post } from "../../api/axios";

const SUPPORT_EMAIL = "info@wifaqschool.com";

export default function DeleteAccount() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [company, setCompany] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const previous = document.title;
    document.title = "Delete account — SwapAp";
    return () => {
      document.title = previous;
    };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await post("/public/account-deletion-requests", {
        full_name: fullName,
        email,
        reason,
        company,
      });
      setDone(true);
    } catch (e) {
      const fields = e.response?.data?.errors;
      const first = fields ? Object.values(fields).flat()[0] : null;
      setError(first || e.response?.data?.message || "The request could not be sent. Please try again, or email the school.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800" lang="en" data-no-i18n>
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <p className="text-sm font-semibold text-teal-700">Wifaq School</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">Delete your SwapAp account</h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            SwapAp accounts are created and managed by Wifaq administrators. The app does not delete an account by itself.
            You can ask the school to close yours. An administrator checks the request and decides it by hand.
            There is no automatic deletion timer. After the administrator verifies the request, the account is closed.
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8 text-[15px] leading-7">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-3">
          <h2 className="text-xl font-bold text-slate-900">How a request is handled</h2>
          <p>
            Sending this form does not delete the account. It sends your request to{" "}
            <a className="text-teal-800 underline underline-offset-2 hover:text-teal-950" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>{" "}
            and keeps a copy for the school administration. An administrator verifies that the request comes from the account holder, then either closes the account or rejects the request.
          </p>
          <p>You can also write to that address directly. Include the full name and the email address on the account.</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-3">
          <h2 className="text-xl font-bold text-slate-900">What is closed, and what is kept</h2>
          <p>If an administrator completes the request, the school account is closed in the school system:</p>
          <ul className="list-disc ps-5 space-y-1">
            <li>the account is marked deleted and can no longer be used to sign in to Wifaq Chat or the school system</li>
            <li>open sign-in sessions end</li>
            <li>this account’s push notification tokens are removed</li>
          </ul>
          <p>That decision does not wipe the rest of the school record. The school keeps:</p>
          <ul className="list-disc ps-5 space-y-1">
            <li>chat messages, reactions, and files already stored in a conversation, so the other people in that conversation still have the history. A message you deleted stays marked deleted. It is not erased immediately</li>
            <li>school records linked to the person, including student, family, staff, attendance, finance, and employment records, which the school keeps in order to run the school</li>
            <li>copies of messages that were already sent by email</li>
            <li>this request: the name, email address, optional reason, and the administrator’s decision</li>
          </ul>
          <p>
            Voice and video calls are not recorded. The short signals that set up a call are removed after two minutes.
            The school does not set an automatic expiry on the records it keeps.
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <h2 className="text-xl font-bold text-slate-900">Request deletion</h2>
          {done ? (
            <p className="mt-3 rounded-xl bg-teal-50 text-teal-900 px-4 py-3">
              Your request has been received. An administrator will review it. The account stays open until an administrator closes it.
            </p>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={submit}>
              <label className="block">
                <span className="text-sm font-semibold text-slate-900">Full name</span>
                <input
                  required
                  maxLength={150}
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-900">Registered email address</span>
                <input
                  required
                  type="email"
                  maxLength={255}
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-900">Reason <span className="font-normal text-slate-500">(optional)</span></span>
                <textarea
                  maxLength={2000}
                  rows={4}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </label>
              <input
                className="hidden"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
              />
              {error && <p className="text-sm text-red-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                {submitting ? "Sending…" : "Send request"}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
