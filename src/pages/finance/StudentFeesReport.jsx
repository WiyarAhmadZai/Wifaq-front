import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { getBranches, getStudentFeeReport } from "../../api/financial";

const money = (value) => Number(value || 0).toLocaleString(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const purposeLabels = {
  fee: "Tuition / fees",
  book: "Books",
  uniform: "Uniform",
  transport: "Transport",
  other: "Other",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function Stat({ label, value, tone = "slate" }) {
  const tones = {
    slate: "text-slate-900",
    green: "text-emerald-700",
    amber: "text-amber-700",
    teal: "text-teal-700",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 font-mono text-lg font-bold ${tones[tone]}`}>{money(value)} AFN</p>
    </div>
  );
}

export default function StudentFeesReport() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [transportPeriod, setTransportPeriod] = useState("year_to_date");
  const [transportMonth, setTransportMonth] = useState(now.getMonth() + 1);
  const [branchId, setBranchId] = useState("");
  const [branches, setBranches] = useState([]);
  const [report, setReport] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getBranches()
      .then((response) => setBranches(response.data?.data || response.data || []))
      .catch((error) => Swal.fire("Could not load branches", error.response?.data?.message || "Try again.", "error"));
  }, []);

  const load = useCallback(async (nextPage = 1) => {
    setLoading(true);
    try {
      const response = await getStudentFeeReport({
        year,
        transport_period: transportPeriod,
        transport_month: transportMonth,
        ...(branchId ? { branch_id: Number(branchId) } : {}),
        page: nextPage,
        per_page: 50,
      });
      setReport(response.data?.data || null);
      setPage(nextPage);
    } catch (error) {
      setReport(null);
      Swal.fire("Could not load student fee report", error.response?.data?.message || "Try again.", "error");
    } finally {
      setLoading(false);
    }
  }, [year, transportPeriod, transportMonth, branchId]);

  useEffect(() => { load(1); }, [load]);

  const summary = report?.summary || {};
  const invoices = report?.invoices;
  const currentPage = invoices?.current_page || 1;
  const lastPage = invoices?.last_page || 1;

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-5">
      <header className="rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 p-5 text-white">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-teal-100">Finance reports</p>
            <h1 className="mt-1 text-2xl font-black">Student fees & uniform</h1>
            <p className="mt-1 text-xs text-teal-100">Annual billed fees, outstanding balances and receipts by payment date.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2 text-slate-900">
            <label className="text-[10px] text-teal-50">
              Year
              <input
                type="number"
                min="2020"
                max="2100"
                value={year}
                onChange={(event) => setYear(Number(event.target.value) || year)}
                className="mt-1 block w-28 rounded-lg bg-white px-2.5 py-2 text-xs"
              />
            </label>
            <label className="text-[10px] text-teal-50">
              Branch
              <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="mt-1 block min-w-40 rounded-lg bg-white px-2.5 py-2 text-xs">
                <option value="">All branches</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
            <label className="text-[10px] text-teal-50">
              Transport receipts
              <select value={transportPeriod} onChange={(event) => setTransportPeriod(event.target.value)} className="mt-1 block rounded-lg bg-white px-2.5 py-2 text-xs">
                <option value="year_to_date">Year to date</option>
                <option value="year">Full year</option>
                <option value="month">By month</option>
              </select>
            </label>
            {transportPeriod === "month" && (
              <label className="text-[10px] text-teal-50">
                Month
                <select value={transportMonth} onChange={(event) => setTransportMonth(Number(event.target.value))} className="mt-1 block rounded-lg bg-white px-2.5 py-2 text-xs">
                  {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                </select>
              </label>
            )}
            <button type="button" onClick={() => load(1)} disabled={loading} className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-teal-900 disabled:opacity-60">
              {loading ? "Loading..." : "Show report"}
            </button>
          </div>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label={`Fees billed in ${year}`} value={summary.billed} />
        <Stat label={`Receipts received in ${year}`} value={summary.received} tone="green" />
        <Stat label="Outstanding on this year's invoices" value={summary.outstanding} tone="amber" />
        <Stat label={`Uniform billed in ${year}`} value={summary.uniform_billed} tone="teal" />
        <Stat label={`Uniform receipts recorded in ${year}`} value={summary.uniform_received} tone="green" />
        <Stat label={`Book receipts recorded in ${year}`} value={summary.book_received} tone="teal" />
        <Stat label="Paid against this year's invoices" value={summary.paid_against_year_invoices} />
        <Stat label={`Transport received · ${report?.transport_period?.label || "Year to date"}`} value={summary.transport_received} tone="teal" />
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="font-bold text-slate-800">Branch totals</h2>
          <p className="mt-1 text-[10px] text-slate-500">Transport receipts are filtered by payment date and recorded payment purpose.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3 text-right">Billed</th>
                <th className="px-4 py-3 text-right">Received in year</th>
                <th className="px-4 py-3 text-right">Transport received · {report?.transport_period?.label || "Year to date"}</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3 text-right">Uniform billed</th>
                <th className="px-4 py-3 text-right">Uniform received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(report?.branches || []).map((branch) => (
                <tr key={branch.id}>
                  <td className="px-4 py-3 font-semibold text-slate-700">{branch.name}</td>
                  <td className="px-4 py-3 text-right font-mono">{money(branch.billed)}</td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-700">{money(branch.received)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-teal-700">{money(branch.transport_received)}</td>
                  <td className="px-4 py-3 text-right font-mono text-amber-700">{money(branch.outstanding)}</td>
                  <td className="px-4 py-3 text-right font-mono">{money(branch.uniform_billed)}</td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-700">{money(branch.uniform_received)}</td>
                </tr>
              ))}
              {!report?.branches?.length && (
                <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400">{loading ? "Loading report..." : "No branch totals for this year."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1fr_2fr]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="font-bold text-slate-800">Receipts by purpose</h2>
            <p className="mt-1 text-[10px] text-slate-500">Based on the purpose selected when each payment was recorded.</p>
          </div>
          <div className="divide-y divide-slate-100">
            {(report?.payment_purposes || []).map((item) => (
              <div key={item.purpose} className="flex justify-between gap-3 px-4 py-3 text-xs">
                <span className="text-slate-600">{purposeLabels[item.purpose] || item.purpose}</span>
                <span className="font-mono font-semibold text-slate-800">{money(item.amount)} AFN</span>
              </div>
            ))}
            {!report?.payment_purposes?.length && <p className="px-4 py-6 text-center text-xs text-slate-400">No receipts recorded for this year.</p>}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="font-bold text-slate-800">Student invoices</h2>
            <p className="mt-1 text-[10px] text-slate-500">Paid and outstanding amounts reflect each invoice's current balance.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student / invoice</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Billed</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(invoices?.data || []).map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-700">{invoice.student_name}</p>
                      <p className="mt-0.5 text-[10px] text-slate-400">{invoice.student_number || "—"} · {invoice.invoice_number}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{invoice.branch_name || "—"}</td>
                    <td className="px-4 py-3 capitalize text-slate-600">{invoice.fee_type || "tuition"}</td>
                    <td className="px-4 py-3 text-right font-mono">{money(invoice.billed)}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{money(invoice.paid)}</td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700">{money(invoice.outstanding)}</td>
                  </tr>
                ))}
                {!invoices?.data?.length && (
                  <tr><td colSpan="6" className="px-4 py-8 text-center text-slate-400">{loading ? "Loading invoices..." : "No student invoices for this year."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs">
            <span className="text-slate-500">Page {currentPage} of {lastPage} · {invoices?.total || 0} invoices</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => load(Math.max(1, page - 1))} disabled={loading || page <= 1} className="rounded-md border px-3 py-1.5 disabled:opacity-40">Previous</button>
              <button type="button" onClick={() => load(Math.min(lastPage, page + 1))} disabled={loading || page >= lastPage} className="rounded-md border px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
