import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { getBranchPeriodReport, getBranches } from "../../api/financial";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const money = (value) => Number(value || 0).toLocaleString(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const pad = (value) => String(value).padStart(2, "0");

function getRange({ period, year, month, half, from, to }) {
  if (period === "custom") return { from, to };
  if (period === "month") {
    const start = `${year}-${pad(month)}-01`;
    const end = new Date(Number(year), Number(month), 0).getDate();
    return { from: start, to: `${year}-${pad(month)}-${pad(end)}` };
  }
  if (period === "half") {
    const firstMonth = half === "1" ? 1 : 7;
    const lastMonth = firstMonth + 5;
    const end = new Date(Number(year), lastMonth, 0).getDate();
    return {
      from: `${year}-${pad(firstMonth)}-01`,
      to: `${year}-${pad(lastMonth)}-${pad(end)}`,
    };
  }
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

function Stat({ label, value, tone = "slate" }) {
  const tones = {
    slate: "text-slate-900",
    green: "text-emerald-700",
    red: "text-rose-700",
    teal: "text-teal-700",
  };
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">{label}</p>
      <p className={`mt-1 text-lg font-bold font-mono ${tones[tone]}`}>{money(value)} AFN</p>
    </div>
  );
}

export default function BranchFinanceReport() {
  const now = new Date();
  const [period, setPeriod] = useState("month");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [half, setHalf] = useState(now.getMonth() < 6 ? "1" : "2");
  const [branchId, setBranchId] = useState("");
  const [customFrom, setCustomFrom] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`);
  const [customTo, setCustomTo] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())}`);
  const [branches, setBranches] = useState([]);
  const [report, setReport] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const range = useMemo(
    () => getRange({ period, year, month, half, from: customFrom, to: customTo }),
    [period, year, month, half, customFrom, customTo],
  );

  useEffect(() => {
    getBranches()
      .then((response) => setBranches(response.data?.data || response.data || []))
      .catch((error) => Swal.fire("Could not load branches", error.response?.data?.message || "Try again.", "error"));
  }, []);

  async function load(nextPage = 1) {
    if (!range.from || !range.to || range.from > range.to) {
      Swal.fire("Check the dates", "The end date must be on or after the start date.", "warning");
      return;
    }
    setLoading(true);
    try {
      const response = await getBranchPeriodReport({
        ...range,
        ...(branchId ? { branch_id: Number(branchId) } : {}),
        page: nextPage,
        per_page: 50,
      });
      setReport(response.data?.data || null);
      setPage(nextPage);
    } catch (error) {
      setReport(null);
      Swal.fire("Could not load report", error.response?.data?.message || "Try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, []);

  const totals = report?.totals || {};
  const activities = report?.activities;
  const currentPage = activities?.current_page || 1;
  const lastPage = activities?.last_page || 1;

  return (
    <div className="px-4 py-5 max-w-7xl mx-auto space-y-4">
      <header className="bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 rounded-2xl p-5 text-white">
        <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-teal-100 font-bold">Finance reports</p>
            <h1 className="text-2xl font-black mt-1">Branch & period report</h1>
            <p className="text-xs text-teal-100 mt-1">Income, expenses, payroll and posted financial activity.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2 text-slate-900">
            <label className="text-[10px] text-teal-50">
              Period
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="block mt-1 px-2.5 py-2 rounded-lg text-xs bg-white">
                <option value="month">Monthly</option>
                <option value="half">Six-month</option>
                <option value="year">Annual</option>
                <option value="custom">Custom dates</option>
              </select>
            </label>
            {period !== "custom" && (
              <label className="text-[10px] text-teal-50">
                Year
                <input type="number" min="2020" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} className="block w-24 mt-1 px-2.5 py-2 rounded-lg text-xs bg-white" />
              </label>
            )}
            {period === "month" && (
              <label className="text-[10px] text-teal-50">
                Month
                <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="block mt-1 px-2.5 py-2 rounded-lg text-xs bg-white">
                  {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                </select>
              </label>
            )}
            {period === "half" && (
              <label className="text-[10px] text-teal-50">
                Half-year
                <select value={half} onChange={(e) => setHalf(e.target.value)} className="block mt-1 px-2.5 py-2 rounded-lg text-xs bg-white">
                  <option value="1">January – June</option>
                  <option value="2">July – December</option>
                </select>
              </label>
            )}
            {period === "custom" && (
              <>
                <label className="text-[10px] text-teal-50">
                  From
                  <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="block mt-1 px-2.5 py-2 rounded-lg text-xs bg-white" />
                </label>
                <label className="text-[10px] text-teal-50">
                  To
                  <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="block mt-1 px-2.5 py-2 rounded-lg text-xs bg-white" />
                </label>
              </>
            )}
            <label className="text-[10px] text-teal-50">
              Branch
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="block min-w-36 mt-1 px-2.5 py-2 rounded-lg text-xs bg-white">
                <option value="">All branches</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => load(1)} disabled={loading} className="px-4 py-2 rounded-lg bg-white text-teal-800 text-xs font-bold disabled:opacity-60">
              {loading ? "Loading…" : "Show report"}
            </button>
          </div>
        </div>
      </header>

      {report && (
        <>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="text-sm font-bold text-slate-800">{report.period.label}</h2>
            <p className="text-[11px] text-slate-500">
              Payroll is grouped by payroll month; revenue and expenses by posted transaction date.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Stat label="Total income" value={totals.income} tone="green" />
            <Stat label="Total expenses" value={totals.expense} tone="red" />
            <Stat label="Net result" value={totals.net} tone={totals.net >= 0 ? "teal" : "red"} />
            <Stat label="Payroll accrued (gross)" value={totals.payroll_gross} />
            <Stat label="Payroll paid (net)" value={totals.payroll_paid_net} />
          </div>

          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-800">Branch comparison</h2>
              <p className="text-[11px] text-slate-500">Net result = posted income − posted expenses. Payroll is shown separately and included once in expenses.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {["Branch", "Income", "Expenses", "Net result", "Payroll gross", "Payroll net", "Paid payroll"].map((heading) => (
                      <th key={heading} className="px-3 py-2.5 text-left font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.branches.map((row) => (
                    <tr key={row.id ?? "central"} className="border-t border-slate-100">
                      <td className="px-3 py-2.5 font-semibold text-slate-800">{row.name}</td>
                      <td className="px-3 py-2.5 text-emerald-700">{money(row.income)}</td>
                      <td className="px-3 py-2.5 text-rose-700">{money(row.expense)}</td>
                      <td className={`px-3 py-2.5 font-bold ${row.net >= 0 ? "text-teal-700" : "text-rose-700"}`}>{money(row.net)}</td>
                      <td className="px-3 py-2.5">{money(row.payroll_gross)}</td>
                      <td className="px-3 py-2.5">{money(row.payroll_net)}</td>
                      <td className="px-3 py-2.5">{money(row.payroll_paid_net)}</td>
                    </tr>
                  ))}
                  {report.branches.length === 0 && (
                    <tr><td colSpan={7} className="p-8 text-center text-slate-400">No branches found for this report.</td></tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                  <tr>
                    <td className="px-3 py-2.5">All selected branches</td>
                    <td className="px-3 py-2.5 text-emerald-700">{money(totals.income)}</td>
                    <td className="px-3 py-2.5 text-rose-700">{money(totals.expense)}</td>
                    <td className={`px-3 py-2.5 ${totals.net >= 0 ? "text-teal-700" : "text-rose-700"}`}>{money(totals.net)}</td>
                    <td className="px-3 py-2.5">{money(totals.payroll_gross)}</td>
                    <td className="px-3 py-2.5">{money(totals.payroll_net)}</td>
                    <td className="px-3 py-2.5">{money(totals.payroll_paid_net)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-800">Posted financial activity</h2>
                <p className="text-[11px] text-slate-500">Income and expense journal entries recorded in this period.</p>
              </div>
              <span className="text-[11px] text-slate-500">{activities?.total || 0} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {["Date", "Branch", "Activity / source", "Description", "Income", "Expense"].map((heading) => (
                      <th key={heading} className="px-3 py-2.5 text-left font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(activities?.data || []).map((entry) => (
                    <tr key={entry.id} className="border-t border-slate-100">
                      <td className="px-3 py-2.5 whitespace-nowrap">{entry.date}</td>
                      <td className="px-3 py-2.5">{entry.branch_name}</td>
                      <td className="px-3 py-2.5">{entry.source}</td>
                      <td className="px-3 py-2.5 max-w-md truncate" title={entry.description}>{entry.description}</td>
                      <td className="px-3 py-2.5 text-emerald-700">{entry.income > 0 ? money(entry.income) : "—"}</td>
                      <td className="px-3 py-2.5 text-rose-700">{entry.expense > 0 ? money(entry.expense) : "—"}</td>
                    </tr>
                  ))}
                  {!activities?.data?.length && (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-400">No posted income or expense activity for this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end items-center gap-3 text-xs">
              <span className="text-slate-500">Page {currentPage} of {lastPage}</span>
              <button type="button" disabled={loading || currentPage <= 1} onClick={() => load(page - 1)} className="px-3 py-1.5 border rounded-lg disabled:opacity-40">Previous</button>
              <button type="button" disabled={loading || currentPage >= lastPage} onClick={() => load(page + 1)} className="px-3 py-1.5 border rounded-lg disabled:opacity-40">Next</button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
