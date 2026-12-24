import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Swal from "sweetalert2";
import { useAuth } from "../../admin/context/AuthContext";
import { get, peekCache } from "../../api/axios";
import {
  getStudentStatement,
  getAccounts,
  getFeeItems,
  addInvoiceLine,
  createFeePayment,
  addPendingCharge,
} from "../../api/financial";
import { getFeeExtensions } from "../../api/feeExtensions";
import { fmtDate, fmtDateTime } from "../../utils/formErrors";

import { DateField } from "../../components/hr/HrUI";
/**
 * Cashier — single-screen "settle this student's bill" flow.
 *
 * Replaces the old per-invoice payment form. Drives off the new line-item
 * model: search a student, see ALL outstanding invoices and their lines,
 * apply ad-hoc discounts in place, allocate amounts across invoices, and
 * record the whole settlement in one click.
 *
 * One physical receipt = one row in fee_payments per invoice settled. The
 * cashier sees them as a single transaction.
 */

const fmtMoney = (n) => Number(n || 0).toLocaleString();
const fmtMonth = (d) => (d ? fmtDate(d) : "—");

export default function Cashier() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { hasPermission } = useAuth();
  // Recording a payment posts to the ledger and prints a receipt — gated by
  // fee-payments.create. A view-only viewer can still open the page (it's
  // public to anyone with fee-payments.view) but the "Take payment" CTA hides.
  const canTakePayment = hasPermission("fee-payments.create") || hasPermission("fee-payments.manage");

  const [students, setStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState(search.get("student_id") || "");

  const [statement, setStatement] = useState(null);
  const [loadingStatement, setLoadingStatement] = useState(false);

  // Approved / modified fee extensions for the selected student —
  // shown as a banner so the cashier sees the agreed commitment
  // next to the bill they are settling.
  const [extensions, setExtensions] = useState([]);

  const [accounts, setAccounts] = useState([]);
  const [feeItems, setFeeItems] = useState([]);

  const [allocations, setAllocations] = useState({}); // { invoiceId: amount }
  const [expanded, setExpanded] = useState({});       // { invoiceId: bool }

  const today = new Date().toISOString().split("T")[0];
  const [paymentMeta, setPaymentMeta] = useState({
    account_id: "",
    payment_method: "cash",
    purpose: "",
    payment_date: today,
    reference_number: "",
    description: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null); // post-submit summary

  // Load reference data once
  useEffect(() => {
    get("/student-management/students/list", { params: { registration_status: "phase_2", per_page: 1000 } })
      .then((r) => setStudents(Array.isArray(r.data?.data) ? r.data.data : []))
      .catch(() => setStudents([]));
    // Fee receipts must deposit to the Fees Collection Bank (chart 1113).
    // Same gate enforced by FeePaymentController on the backend.
    getAccounts({ per_page: 100, chart_codes: "1113" })
      .then((r) => setAccounts(r.data?.data?.data || r.data?.data || []))
      .catch(() => setAccounts([]));
    getFeeItems()
      .then((r) => setFeeItems(r.data?.data || []))
      .catch(() => setFeeItems([]));
  }, []);

  // Load statement when student selected
  useEffect(() => {
    if (!selectedStudentId) {
      setStatement(null);
      setAllocations({});
      setReceipt(null);
      setExtensions([]);
      return;
    }
    loadStatement();
    // Any fee extensions on record for this student — the
    // cashier needs to see an approved commitment while
    // settling the bill.
    getFeeExtensions({ student_id: selectedStudentId, per_page: 50 })
      .then((r) => setExtensions(Array.isArray(r.data?.data) ? r.data.data : []))
      .catch(() => setExtensions([]));
  }, [selectedStudentId]);

  const loadStatement = async () => {
    setLoadingStatement(true);
    try {
      const __cached = peekCache(`/financial/fees/students/${selectedStudentId}/statement`, { filter: "outstanding" });
      if (__cached) {
        const cs = __cached?.data || null;
        setStatement(cs);
        if (cs?.invoices) {
          const cnext = {};
          for (const inv of cs.invoices) {
            if (inv.voided_at) continue;
            if (["pending", "partial", "overdue"].includes(inv.status)) {
              const bal = Number(inv.final_amount) - Number(inv.amount_paid);
              if (bal > 0) cnext[inv.id] = bal.toFixed(2);
            }
          }
          setAllocations(cnext);
        }
        setLoadingStatement(false);
      }
      const r = await getStudentStatement(selectedStudentId, { filter: "outstanding" });
      const s = r.data?.data || null;
      setStatement(s);
      // Default allocation = balance due per invoice
      if (s?.invoices) {
        const next = {};
        for (const inv of s.invoices) {
          if (inv.voided_at) continue;
          if (["pending", "partial", "overdue"].includes(inv.status)) {
            const bal = Number(inv.final_amount) - Number(inv.amount_paid);
            if (bal > 0) next[inv.id] = bal.toFixed(2);
          }
        }
        setAllocations(next);
      }
    } catch (e) {
      console.error(e);
      setStatement(null);
    } finally {
      setLoadingStatement(false);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!studentQuery.trim()) return students.slice(0, 50);
    const q = studentQuery.trim().toLowerCase();
    return students.filter((s) => {
      const name = `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase();
      return name.includes(q) || (s.student_id || "").toLowerCase().includes(q);
    }).slice(0, 50);
  }, [students, studentQuery]);

  const outstandingInvoices = useMemo(() => {
    if (!statement?.invoices) return [];
    return statement.invoices.filter((i) => !i.voided_at && ["pending", "partial", "overdue"].includes(i.status));
  }, [statement]);

  // Sums
  const totalDue = outstandingInvoices.reduce(
    (s, i) => s + (Number(i.final_amount) - Number(i.amount_paid)),
    0
  );
  const totalAllocated = Object.values(allocations).reduce((s, v) => s + (Number(v) || 0), 0);

  // ---- actions ----

  const setAlloc = (invoiceId, value) => {
    setAllocations((p) => ({ ...p, [invoiceId]: value }));
  };

  const fillFullForInvoice = (inv) => {
    const bal = Number(inv.final_amount) - Number(inv.amount_paid);
    setAlloc(inv.id, bal.toFixed(2));
  };
  const clearAllocation = (inv) => setAlloc(inv.id, "0");

  const handleApplyDiscount = async (invoice) => {
    const discountItem = feeItems.find((i) => i.code === "DISCOUNT");
    if (!discountItem) {
      Swal.fire("No DISCOUNT fee item", "Seed the fee_items catalog (FeeItemsSeeder) first.", "warning");
      return;
    }
    const balance = Number(invoice.final_amount) - Number(invoice.amount_paid);

    const { value } = await Swal.fire({
      title: `Apply discount on ${invoice.invoice_number}`,
      html: `
        <div style="text-align:left;font-size:12px;color:#475569;margin-bottom:8px">
          Current balance: <strong>${fmtMoney(balance)} AFN</strong>
        </div>
        <input id="sw-amount" type="number" class="swal2-input" placeholder="Discount amount (positive number)" />
        <input id="sw-reason" type="text" class="swal2-input" placeholder="Reason (e.g. sibling discount)" />
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonColor: "#0d9488",
      confirmButtonText: "Add discount line",
      preConfirm: () => {
        const amount = Number(document.getElementById("sw-amount").value);
        const reason = document.getElementById("sw-reason").value.trim();
        if (!amount || amount <= 0) {
          Swal.showValidationMessage("Discount amount is required and must be positive.");
          return false;
        }
        if (!reason) {
          Swal.showValidationMessage("Reason is required for the audit trail.");
          return false;
        }
        if (amount > balance) {
          Swal.showValidationMessage(`Discount cannot exceed balance (${fmtMoney(balance)}).`);
          return false;
        }
        return { amount, reason };
      },
    });

    if (!value) return;
    try {
      await addInvoiceLine(invoice.id, {
        fee_item_id: discountItem.id,
        amount: -Number(value.amount),
        description: value.reason,
      });
      Swal.fire("Discount applied", `${fmtMoney(value.amount)} AFN deducted from ${invoice.invoice_number}.`, "success");
      await loadStatement();
    } catch (err) {
      Swal.fire("Failed", err.response?.data?.message || "Could not add discount.", "error");
    }
  };

  const handleAddPendingCharge = async () => {
    if (!selectedStudentId) return;
    const itemOptions = feeItems.reduce((acc, it) => {
      acc[it.id] = `${it.code} — ${it.name}`;
      return acc;
    }, {});
    if (Object.keys(itemOptions).length === 0) {
      Swal.fire("No fee items", "Seed the fee_items catalog first.", "warning");
      return;
    }
    const { value } = await Swal.fire({
      title: "Add pending charge",
      text: "This charge will be picked up by the next billing run for this student.",
      html:
        '<select id="pc-item" class="swal2-input" style="margin-top:0.5rem">' +
          Object.entries(itemOptions).map(([id, label]) => `<option value="${id}">${label}</option>`).join("") +
        "</select>" +
        '<input id="pc-amount" type="number" class="swal2-input" placeholder="Amount" />' +
        '<input id="pc-desc" type="text" class="swal2-input" placeholder="Description (optional)" />',
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonColor: "#0d9488",
      preConfirm: () => {
        const fee_item_id = Number(document.getElementById("pc-item").value);
        const amount = Number(document.getElementById("pc-amount").value);
        const description = document.getElementById("pc-desc").value || null;
        if (!fee_item_id || !amount) {
          Swal.showValidationMessage("Item and amount are required");
          return false;
        }
        return { fee_item_id, amount, description };
      },
    });
    if (!value) return;
    try {
      await addPendingCharge(selectedStudentId, value);
      Swal.fire("Queued", "Pending charge added — it will appear on the next billing run.", "success");
    } catch (err) {
      Swal.fire("Failed", err.response?.data?.message || "Could not add pending charge.", "error");
    }
  };

  const handleSubmit = async () => {
    const items = outstandingInvoices
      .map((inv) => ({ inv, amt: Number(allocations[inv.id]) || 0 }))
      .filter((x) => x.amt > 0);

    if (items.length === 0) {
      Swal.fire("Nothing to pay", "Set an allocation amount on at least one invoice.", "info");
      return;
    }
    if (!paymentMeta.account_id) {
      Swal.fire("Pick a deposit account", "Select where the money lands.", "warning");
      return;
    }
    if (!paymentMeta.purpose) {
      Swal.fire("What is this payment for?", "Choose fee, book, uniform, or transport.", "warning");
      return;
    }

    const confirm = await Swal.fire({
      title: `Take ${fmtMoney(totalAllocated)} AFN?`,
      text: `${items.length} invoice${items.length === 1 ? "" : "s"} will be settled in this transaction.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#0d9488",
      confirmButtonText: "Take payment",
    });
    if (!confirm.isConfirmed) return;

    setSubmitting(true);
    const results = [];
    let firstErr = null;
    for (const { inv, amt } of items) {
      try {
        const r = await createFeePayment({
          fee_invoice_id: inv.id,
          amount_paid: amt,
          payment_method: paymentMeta.payment_method,
          purpose: paymentMeta.purpose,
          account_id: Number(paymentMeta.account_id),
          payment_date: paymentMeta.payment_date,
          reference_number: paymentMeta.reference_number || null,
          description: paymentMeta.description || null,
        });
        results.push({ invoice: inv, amount: amt, payment: r.data?.data, ok: true });
      } catch (e) {
        firstErr = e;
        results.push({ invoice: inv, amount: amt, ok: false, message: e.response?.data?.message || "Failed" });
      }
    }
    setSubmitting(false);

    setReceipt({
      student: statement?.student,
      total: results.filter((r) => r.ok).reduce((s, r) => s + r.amount, 0),
      method: paymentMeta.payment_method,
      paymentDate: paymentMeta.payment_date,
      reference: paymentMeta.reference_number,
      account: results.find((r) => r.ok && r.payment?.account)?.payment?.account
        || accounts.find((a) => String(a.id) === String(paymentMeta.account_id)),
      results,
    });

    if (firstErr) {
      Swal.fire("Partial failure", "Some invoices could not be settled. See receipt for details.", "warning");
    } else {
      Swal.fire("Done", `${fmtMoney(totalAllocated)} AFN recorded across ${items.length} invoice${items.length === 1 ? "" : "s"}.`, "success");
    }
  };

  const handleNewTransaction = () => {
    setReceipt(null);
    setSelectedStudentId("");
    setStudentQuery("");
    setAllocations({});
    setPaymentMeta((p) => ({ ...p, reference_number: "", description: "" }));
  };

  // ===================================================================== UI

  return (
    <div className="px-4 py-4 max-w-6xl mx-auto">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 p-4 text-white shadow-sm">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-teal-100">Finance · student receipts</p>
          <h1 className="text-lg font-bold text-white">Cashier</h1>
          <p className="text-xs text-teal-50">Settle a student's outstanding bill in one transaction.</p>
        </div>
        <button
          onClick={() => navigate("/finance/fee-payments")}
          className="rounded-lg border border-white/30 bg-white px-3 py-1.5 text-xs font-bold text-teal-900 shadow-sm hover:bg-teal-50"
        >
          Payment history →
        </button>
      </header>

      {receipt ? (
        <ReceiptPanel receipt={receipt} onNew={handleNewTransaction} />
      ) : (
        <>
          {/* Student picker */}
          <div className="bg-white rounded-xl border border-teal-100 border-t-4 border-t-teal-600 p-4 mb-4 shadow-sm">
            <label className="block text-[10px] font-semibold text-teal-800 uppercase mb-1">Student</label>
            {!selectedStudentId ? (
              <>
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Search by name or student ID…"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-teal-500"
                  autoFocus
                />
                {studentQuery && (
                  <div className="mt-2 max-h-64 overflow-auto border border-gray-100 rounded-lg divide-y divide-gray-50">
                    {filteredStudents.length === 0 ? (
                      <div className="text-xs text-gray-400 italic p-3">No matches</div>
                    ) : (
                      filteredStudents.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setSelectedStudentId(String(s.id))}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50 flex items-center justify-between"
                        >
                          <span className="font-medium text-gray-800">{s.first_name} {s.last_name}</span>
                          <span className="text-[10px] text-gray-500">{s.student_id || `#${s.id}`}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            ) : (
              <SelectedStudentBar
                student={statement?.student}
                onChange={() => { setSelectedStudentId(""); setStudentQuery(""); setStatement(null); }}
                onAddPending={handleAddPendingCharge}
              />
            )}
          </div>

          {/* Fee extension commitments — an approved /
              modified extension the parent has agreed to.
              The cashier sees the agreed date next to the
              bill they are settling. */}
          {selectedStudentId && extensions.some((e) => e.status === "approved" || e.status === "modified") && (
            <div className="mb-4 space-y-2">
              {extensions
                .filter((e) => e.status === "approved" || e.status === "modified")
                .map((e) => (
                  <div
                    key={e.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <div>
                        <p className="text-xs font-semibold text-emerald-800">
                          Fee extension {e.request_code} — {e.status === "approved" ? "approved" : "re-dated"}
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          Agreed payment date: <bdi>{fmtDate(e.approved_payment_date)}</bdi>
                          {e.outstanding_amount != null && (
                            <> · {Number(e.outstanding_amount).toLocaleString()} {e.currency || "AFN"}</>
                          )}
                        </p>
                      </div>
                    </div>
                    {e.status === "overdue" || (e.approved_payment_date && new Date(e.approved_payment_date) < new Date(new Date().toDateString())) ? (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                        Past agreed date
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Within agreed date
                      </span>
                    )}
                  </div>
                ))}
            </div>
          )}

          {/* Outstanding invoices */}
          {selectedStudentId && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Invoice list */}
              <div className="lg:col-span-2">
                {loadingStatement ? (
                  <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-xs text-gray-500">
                    Loading outstanding bills…
                  </div>
                ) : outstandingInvoices.length === 0 ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-8 text-center">
                    <p className="text-emerald-700 font-semibold text-sm">✓ No outstanding bills</p>
                    <p className="text-emerald-600 text-xs mt-1">This student has no pending invoices.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between px-1">
                      <h2 className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                        Outstanding ({outstandingInvoices.length})
                      </h2>
                      <span className="text-xs text-gray-500">
                        Total due: <span className="font-bold text-red-600">{fmtMoney(totalDue)} AFN</span>
                      </span>
                    </div>

                    <OutstandingBreakdown invoices={outstandingInvoices} />

                    {outstandingInvoices.map((inv) => (
                      <InvoiceCard
                        key={inv.id}
                        invoice={inv}
                        allocation={allocations[inv.id] ?? "0"}
                        setAllocation={(v) => setAlloc(inv.id, v)}
                        fillFull={() => fillFullForInvoice(inv)}
                        clear={() => clearAllocation(inv)}
                        applyDiscount={() => handleApplyDiscount(inv)}
                        isOpen={!!expanded[inv.id]}
                        toggle={() => setExpanded((p) => ({ ...p, [inv.id]: !p[inv.id] }))}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Payment summary */}
              {outstandingInvoices.length > 0 && (
                <div className="lg:col-span-1">
                  <div className="bg-white rounded-xl border border-teal-100 border-t-4 border-t-teal-600 p-4 shadow-sm sticky top-4">
                    <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3">Take payment</h2>

                    <div className="bg-teal-50 border border-teal-100 rounded-lg p-3 mb-3">
                      <p className="text-[10px] uppercase text-teal-700 font-semibold">Receiving now</p>
                      <p className="text-2xl font-bold text-teal-700">{fmtMoney(totalAllocated)} <span className="text-xs">AFN</span></p>
                      <p className="text-[10px] text-teal-600 mt-0.5">
                        Out of {fmtMoney(totalDue)} due across {outstandingInvoices.length} invoice{outstandingInvoices.length === 1 ? "" : "s"}.
                      </p>
                    </div>

                    <Field label="Payment is for">
                      <select
                        value={paymentMeta.purpose}
                        onChange={(e) => setPaymentMeta((p) => ({ ...p, purpose: e.target.value }))}
                        className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                      >
                        <option value="">— select —</option>
                        <option value="fee">Fee / فیس</option>
                        <option value="book">Book / کتاب</option>
                        <option value="uniform">Uniform / یونیفورم</option>
                        <option value="transport">Transport / ټرانسپورټ</option>
                      </select>
                    </Field>

                    <Field label="Method">
                      <select
                        value={paymentMeta.payment_method}
                        onChange={(e) => setPaymentMeta((p) => ({ ...p, payment_method: e.target.value }))}
                        className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                      >
                        <option value="cash">Cash</option>
                        <option value="bank">Bank</option>
                        <option value="mobile">Mobile</option>
                        <option value="check">Check</option>
                      </select>
                    </Field>

                    <Field label="Deposit account">
                      <select
                        value={paymentMeta.account_id}
                        onChange={(e) => setPaymentMeta((p) => ({ ...p, account_id: e.target.value }))}
                        className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                      >
                        <option value="">— pick account —</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>{a.account_name} ({a.account_type})</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Date">
                      <DateField
                        value={paymentMeta.payment_date}
                        onChange={(e) => setPaymentMeta((p) => ({ ...p, payment_date: e.target.value }))}
                        className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500" />
                    </Field>

                    <Field label="Reference (optional)">
                      <input
                        type="text"
                        value={paymentMeta.reference_number}
                        onChange={(e) => setPaymentMeta((p) => ({ ...p, reference_number: e.target.value }))}
                        placeholder="Receipt # / cheque #"
                        className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                      />
                    </Field>

                    <Field label="Notes (optional)">
                      <textarea
                        value={paymentMeta.description}
                        onChange={(e) => setPaymentMeta((p) => ({ ...p, description: e.target.value }))}
                        rows={2}
                        className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                      />
                    </Field>

                    {canTakePayment ? (
                      <button
                        onClick={handleSubmit}
                        disabled={submitting || totalAllocated <= 0}
                        className="w-full mt-2 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 text-sm font-semibold disabled:opacity-50"
                      >
                        {submitting ? "Recording…" : `Take ${fmtMoney(totalAllocated)} AFN`}
                      </button>
                    ) : (
                      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2 text-center">
                        You can view balances but don't have permission to record payments.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// =============================================================== Subcomponents

function Field({ label, children }) {
  return (
    <div className="mb-2">
      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">{label}</label>
      {children}
    </div>
  );
}

function SelectedStudentBar({ student, onChange, onAddPending }) {
  const navigate = useNavigate();
  const name = student?.full_name || `${student?.first_name || ""} ${student?.last_name || ""}`.trim() || "Student";
  const className = student?.school_class?.class_name || student?.school_class?.name || "—";
  const family = student?.family || {};
  const studentId = student?.id;
  return (
    <div className="flex items-center justify-between gap-3 p-2 bg-gradient-to-br from-teal-50 to-cyan-50 border border-teal-100 rounded-lg">
      <div className="min-w-0">
        <p className="text-sm font-bold text-gray-800 truncate">{name}</p>
        <p className="text-[11px] text-gray-500 truncate">
          Class {className}
          {family.father_name ? ` · ${family.father_name}` : ""}
          {family.father_phone ? ` · ${family.father_phone}` : ""}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {studentId && (
          <button
            onClick={() => navigate(`/finance/students/${studentId}/payments`)}
            className="px-2.5 py-1 bg-white border border-gray-200 text-gray-700 rounded-lg hover:border-teal-300 hover:text-teal-700 text-[11px] font-medium"
            title="See every payment this student has made"
          >
            Payment history
          </button>
        )}
        {onAddPending && (
          <button
            onClick={onAddPending}
            className="px-2.5 py-1 bg-white border border-gray-200 text-gray-700 rounded-lg hover:border-teal-300 hover:text-teal-700 text-[11px] font-medium"
            title="Queue a one-off charge for this student's next billing run"
          >
            + Pending charge
          </button>
        )}
        <button
          onClick={onChange}
          className="px-2.5 py-1 bg-white border border-gray-200 text-gray-600 rounded-lg hover:border-teal-300 text-[11px] font-medium"
        >
          Change
        </button>
      </div>
    </div>
  );
}

/**
 * Compute the discount percentage = |discount| / (positive charges) * 100.
 * Returns null when there's no discount or no charges to discount against.
 */
function discountPercent(buckets) {
  const discount = Math.abs(buckets.DISCOUNT || 0);
  if (discount <= 0) return null;
  const charges = Object.entries(buckets)
    .filter(([code, amt]) => code !== "DISCOUNT" && amt > 0)
    .reduce((s, [, amt]) => s + amt, 0);
  if (charges <= 0) return null;
  return (discount / charges) * 100;
}

/**
 * Aggregate-breakdown card shown above the per-invoice list. Sums each fee
 * category across every outstanding invoice for the student so the cashier
 * sees "Y is for tuition, X is for transport, Z is for uniform" before they
 * start allocating payments.
 */
function OutstandingBreakdown({ invoices }) {
  const totals = invoices.reduce((acc, inv) => {
    const buckets = bucketInvoiceLines(inv.lines || []);
    for (const [k, v] of Object.entries(buckets)) acc[k] = (acc[k] || 0) + v;
    return acc;
  }, {});

  // Hide the card if the breakdown is empty (legacy invoices with no lines).
  const entries = Object.entries(totals).filter(([, v]) => v !== 0);
  if (entries.length === 0) return null;

  const pct = discountPercent(totals);

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
      <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-2">
        Where the balance comes from
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {entries.map(([code, amt]) => {
          const meta = BREAKDOWN_LABELS[code] || { label: code, tone: "text-gray-700" };
          const isDiscount = code === "DISCOUNT";
          return (
            <div
              key={code}
              className="bg-white border border-gray-100 rounded-lg px-2.5 py-1.5"
            >
              <p className="text-[10px] text-gray-500">
                {meta.label}
                {isDiscount && pct !== null && (
                  <span className="ml-1 text-emerald-600 font-semibold">({pct.toFixed(1)}%)</span>
                )}
              </p>
              <p className={`text-sm font-bold ${meta.tone}`}>{fmtMoney(amt)} <span className="text-[10px] font-normal text-gray-500">AFN</span></p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Bucket invoice lines by fee_item.code so the cashier sees what each chunk
// of the balance is for (Tuition / Transport / Uniform / Discount / Other).
// Multiple lines with the same code (e.g. two DISCOUNT lines) are summed.
function bucketInvoiceLines(lines = []) {
  const buckets = { TUITION: 0, TRANSPORT: 0, UNIFORM: 0, ADMISSION: 0, EXAM: 0, LATE_FEE: 0, DISCOUNT: 0, OTHER: 0 };
  for (const line of lines) {
    const code = (line.fee_item?.code || "").toUpperCase();
    if (code in buckets) buckets[code] += Number(line.amount);
    else buckets.OTHER += Number(line.amount);
  }
  return buckets;
}

const BREAKDOWN_LABELS = {
  TUITION:   { label: "Tuition",   tone: "text-gray-700" },
  TRANSPORT: { label: "Transport", tone: "text-gray-700" },
  UNIFORM:   { label: "Uniform",   tone: "text-gray-700" },
  ADMISSION: { label: "Admission", tone: "text-gray-700" },
  EXAM:      { label: "Exam",      tone: "text-gray-700" },
  LATE_FEE:  { label: "Late fee",  tone: "text-red-600" },
  DISCOUNT:  { label: "Discount",  tone: "text-emerald-600" },
  OTHER:     { label: "Other",     tone: "text-gray-700" },
};

function InvoiceCard({ invoice, allocation, setAllocation, fillFull, clear, applyDiscount, isOpen, toggle }) {
  const balance = Number(invoice.final_amount) - Number(invoice.amount_paid);
  const lines = invoice.lines || [];
  const allocNum = Number(allocation) || 0;
  const willOverpay = allocNum > balance + 0.005;
  const buckets = bucketInvoiceLines(lines);

  const statusBadge = {
    pending: { label: "Pending", tone: "bg-amber-50 text-amber-700 border-amber-200" },
    partial: { label: "Partial", tone: "bg-blue-50 text-blue-700 border-blue-200" },
    overdue: { label: "Overdue", tone: "bg-red-50 text-red-700 border-red-200" },
  }[invoice.status] || { label: invoice.status, tone: "bg-gray-100 text-gray-600 border-gray-300" };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="p-3 flex items-start justify-between gap-3">
        {/* Left: invoice meta */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <button onClick={toggle} className="text-gray-400 hover:text-teal-700 text-xs">
              {isOpen ? "▼" : "▶"}
            </button>
            <p className="text-sm font-bold text-teal-700 truncate">{invoice.invoice_number}</p>
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold border ${statusBadge.tone}`}>
              {statusBadge.label}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 ml-5">
            {fmtMonth(invoice.invoice_month)} · Due {fmtDate(invoice.due_date)}
            {lines.length > 0 ? ` · ${lines.length} line${lines.length === 1 ? "" : "s"}` : ""}
          </p>

          {/* Breakdown chips — shows what the balance is made of */}
          {lines.length > 0 && (() => {
            const invPct = discountPercent(buckets);
            return (
              <div className="ml-5 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                {Object.entries(buckets)
                  .filter(([, amt]) => amt !== 0)
                  .map(([code, amt]) => {
                    const meta = BREAKDOWN_LABELS[code] || { label: code, tone: "text-gray-700" };
                    const isDiscount = code === "DISCOUNT";
                    return (
                      <span key={code} className="inline-flex items-baseline gap-1 text-[11px]">
                        <span className="text-gray-500">{meta.label}</span>
                        <span className={`font-semibold ${meta.tone}`}>{fmtMoney(amt)}</span>
                        {isDiscount && invPct !== null && (
                          <span className="text-[10px] text-emerald-600 font-semibold">({invPct.toFixed(1)}%)</span>
                        )}
                      </span>
                    );
                  })}
              </div>
            );
          })()}
        </div>
        {/* Middle: balance */}
        <div className="text-right flex-shrink-0">
          <p className="text-[10px] text-gray-500 uppercase">Balance</p>
          <p className="text-sm font-bold text-red-600">{fmtMoney(balance)}</p>
        </div>
        {/* Right: allocation input */}
        <div className="flex-shrink-0">
          <p className="text-[10px] text-gray-500 uppercase mb-0.5">Pay now</p>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={allocation}
              onChange={(e) => setAllocation(e.target.value)}
              step="0.01"
              min="0"
              className={`w-28 px-2 py-1 border rounded-lg text-xs text-right focus:ring-1 ${
                willOverpay ? "border-red-300 focus:ring-red-500 bg-red-50" : "border-gray-200 focus:ring-teal-500"
              }`}
            />
            <button onClick={fillFull} className="px-1.5 py-1 text-[10px] text-teal-700 hover:bg-teal-50 rounded" title="Pay full balance">
              Max
            </button>
            <button onClick={clear} className="px-1.5 py-1 text-[10px] text-gray-500 hover:bg-gray-50 rounded" title="Skip this invoice">
              Skip
            </button>
          </div>
          {willOverpay && (
            <p className="text-[10px] text-red-500 mt-0.5 text-right">Exceeds balance</p>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="px-4 pb-3 ml-5 border-l-2 border-teal-100 pl-3 bg-gray-50/50">
          {lines.length === 0 ? (
            <p className="text-[11px] text-gray-400 italic py-2">No line items (legacy invoice)</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] uppercase text-gray-500">
                  <th className="text-left py-1">Item</th>
                  <th className="text-left py-1">Description</th>
                  <th className="text-right py-1">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lines.map((line) => {
                  const amt = Number(line.amount);
                  return (
                    <tr key={line.id}>
                      <td className="py-1 font-medium text-gray-700">{line.fee_item?.name || line.fee_item?.code}</td>
                      <td className="py-1 text-gray-500">{line.description || "—"}</td>
                      <td className={`py-1 text-right font-medium ${amt < 0 ? "text-emerald-600" : "text-gray-700"}`}>
                        {fmtMoney(amt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div className="flex justify-between items-center pt-2 mt-1 border-t border-gray-200">
            <button
              onClick={applyDiscount}
              className="text-[11px] px-2 py-1 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100 border border-emerald-200"
              title="Add a DISCOUNT line and post the adjustment to the journal"
            >
              + Apply discount
            </button>
            <div className="text-[11px] text-gray-600">
              Subtotal <span className="font-bold text-gray-800">{fmtMoney(invoice.subtotal || invoice.final_amount)}</span>
              {Number(invoice.amount_paid) > 0 && (
                <> · Paid <span className="text-emerald-600 font-medium">{fmtMoney(invoice.amount_paid)}</span></>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 *  Print-only stylesheet
 *  When the user clicks Print, only the element with [data-print-receipt]
 *  is shown on the page; the surrounding sidebar / header / buttons are
 *  hidden via `.no-print`. A4-friendly margins via @page.
 * ────────────────────────────────────────────────────────────────────────── */
const RECEIPT_PRINT_STYLES = `
@media print {
  /* Bank-teller slip: A5 is exactly half of an A4 sheet. */
  @page { size: A5 portrait; margin: 6mm; }
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  [data-print-receipt], [data-print-receipt] * { visibility: visible !important; }
  [data-print-receipt] {
    position: absolute; inset: 0;
    width: 100%; max-width: none !important;
    box-shadow: none !important;
    font-size: 10px !important;
  }
  [data-print-receipt] .rcpt-amt { font-size: 20px !important; }
  .no-print { display: none !important; }
}
`;

/** Whole-number → English words (for the bank-style "amount in words" line). */
function amountToWords(num) {
  num = Math.floor(Math.abs(Number(num) || 0));
  if (num === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const chunk = (n) => {
    let s = "";
    if (n >= 100) { s += ones[Math.floor(n / 100)] + " Hundred "; n %= 100; }
    if (n >= 20) { s += tens[Math.floor(n / 10)] + " "; n %= 10; }
    if (n > 0) s += ones[n] + " ";
    return s;
  };
  const scales = [["", 1], ["Thousand", 1e3], ["Million", 1e6], ["Billion", 1e9]];
  let words = "";
  for (let i = scales.length - 1; i >= 0; i--) {
    const [name, val] = scales[i];
    const part = Math.floor(num / val);
    if (part > 0) { words += chunk(part) + (name ? name + " " : ""); num %= val; }
  }
  return words.trim().replace(/\s+/g, " ");
}

const SCHOOL = {
  name: "Raqim",
  tagline: "Education with Excellence",
  address: "Kabul, Afghanistan",
  phone: "+93 700 000 000",
  email: "info@wifaq.edu.af",
  logo: "/wiyarkpu.jpg",
};

const METHOD_LABELS = { cash: "Cash", bank: "Bank Transfer", mobile: "Mobile Money", check: "Cheque" };

/**
 * Build a stable, deterministic receipt number from the first FeePayment in
 * the batch. Backend sets `receipt_number` on each FeePayment row already.
 */
function deriveReceiptNo(receipt) {
  const firstOk = receipt.results.find((r) => r.ok);
  return (
    firstOk?.payment?.receipt_number ||
    `REC-${(receipt.paymentDate || "").replace(/-/g, "")}-${firstOk?.payment?.id || "0"}`
  );
}

function ReceiptPanel({ receipt, onNew }) {
  const { user } = useAuth();
  const okItems = receipt.results.filter((r) => r.ok);
  const failed = receipt.results.filter((r) => !r.ok);

  const student = receipt.student || {};
  const studentName = student.full_name
    || `${student.first_name || ""} ${student.last_name || ""}`.trim()
    || "Student";
  const className = student.school_class?.class_name || student.school_class?.name || "—";
  const family = student.family || {};
  const parentName = family.father_name || family.mother_name || "—";
  const parentPhone = family.father_phone || family.mother_phone || "—";
  const cashierName = user?.name || user?.email || "—";
  const receiptNo = deriveReceiptNo(receipt);

  return (
    <>
      <style>{RECEIPT_PRINT_STYLES}</style>

      {/* Action toolbar — hidden when printing */}
      <div className="no-print flex items-center justify-end gap-2 mb-3">
        <button
          onClick={onNew}
          className="px-3 py-1.5 bg-white border border-gray-200 text-gray-700 rounded-lg hover:border-teal-300 hover:text-teal-700 text-xs font-medium"
        >
          New transaction
        </button>
        <button
          onClick={() => window.print()}
          className="px-4 py-1.5 bg-teal-600 text-white rounded-lg hover:bg-teal-700 text-xs font-semibold flex items-center gap-1.5"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          Print receipt
        </button>
      </div>

      {/* The receipt — bank-teller slip, A5 (half an A4 sheet) */}
      <div
        data-print-receipt
        className="bg-white mx-auto text-gray-900"
        style={{ width: "148mm", maxWidth: "100%", border: "1.5px solid #111", fontFamily: "'Segoe UI', Arial, sans-serif" }}
      >
        {/* ── Header band ────────────────────────────────────────────────── */}
        <div className="flex items-stretch border-b-2 border-gray-900">
          <div className="flex items-center gap-2.5 px-3 py-2 flex-1">
            <img src={SCHOOL.logo} alt="" className="w-11 h-11 object-cover rounded"
              onError={(e) => { e.target.style.display = "none"; }} />
            <div className="leading-tight">
              <h1 className="text-[15px] font-extrabold tracking-tight">{SCHOOL.name}</h1>
              <p className="text-[8px] text-gray-600">{SCHOOL.address} · {SCHOOL.phone}</p>
            </div>
          </div>
          <div className="flex flex-col items-center justify-center px-4 border-l-2 border-gray-900 bg-gray-100">
            <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-gray-600">Official</p>
            <p className="text-[12px] font-extrabold uppercase tracking-wide">Payment Receipt</p>
          </div>
        </div>

        {/* ── Receipt no. / date strip ───────────────────────────────────── */}
        <div className="flex border-b border-gray-900 text-[10px]">
          <div className="flex-1 px-3 py-1.5 border-r border-gray-900">
            <span className="text-gray-500 uppercase text-[8px] font-bold tracking-wider">Receipt No.</span>
            <div className="font-bold font-mono text-[12px]">{receiptNo}</div>
          </div>
          <div className="flex-1 px-3 py-1.5 border-r border-gray-900">
            <span className="text-gray-500 uppercase text-[8px] font-bold tracking-wider">Date</span>
            <div className="font-bold">{fmtDate(receipt.paymentDate)}</div>
          </div>
          <div className="px-3 py-1.5 flex items-center">
            <span className="px-2 py-0.5 border border-emerald-700 text-emerald-700 text-[9px] font-extrabold uppercase tracking-wider rounded">✓ Paid</span>
          </div>
        </div>

        {/* ── Ruled meta grid (bank-slip boxes) ──────────────────────────── */}
        <table className="w-full border-collapse text-[10px]">
          <tbody>
            <tr>
              <Cell label="Received from">{studentName}</Cell>
              <Cell label="Class">{className}</Cell>
            </tr>
            <tr>
              <Cell label="Student ID">{student.student_id || "—"}</Cell>
              <Cell label="Parent / Guardian">{parentName}</Cell>
            </tr>
            <tr>
              <Cell label="Payment method">{METHOD_LABELS[receipt.method] || receipt.method}</Cell>
              <Cell label="Account">{receipt.account?.account_name || "—"}</Cell>
            </tr>
            <tr>
              <Cell label="Reference / Cheque #">{receipt.reference || "—"}</Cell>
              <Cell label="Phone">{parentPhone}</Cell>
            </tr>
          </tbody>
        </table>

        {/* ── Settled invoices ───────────────────────────────────────────── */}
        <table className="w-full border-collapse text-[10px] border-t-2 border-gray-900">
          <thead>
            <tr className="bg-gray-900 text-white">
              <th className="px-2 py-1 text-left font-bold w-6 border-r border-gray-700">#</th>
              <th className="px-2 py-1 text-left font-bold border-r border-gray-700">Invoice No.</th>
              <th className="px-2 py-1 text-left font-bold border-r border-gray-700">Period</th>
              <th className="px-2 py-1 text-right font-bold">Amount (AFN)</th>
            </tr>
          </thead>
          <tbody>
            {okItems.map((r, idx) => (
              <tr key={r.invoice.id} className="border-b border-gray-300">
                <td className="px-2 py-1 border-r border-gray-300 text-gray-500">{idx + 1}</td>
                <td className="px-2 py-1 border-r border-gray-300 font-semibold">{r.invoice.invoice_number}</td>
                <td className="px-2 py-1 border-r border-gray-300">{fmtMonth(r.invoice.invoice_month)}</td>
                <td className="px-2 py-1 text-right font-bold font-mono">{fmtMoney(r.amount)}</td>
              </tr>
            ))}
            {failed.map((r) => (
              <tr key={`fail-${r.invoice.id}`} className="border-b border-gray-300 text-red-700">
                <td className="px-2 py-1 border-r border-gray-300">!</td>
                <td className="px-2 py-1 border-r border-gray-300 font-semibold">{r.invoice.invoice_number}</td>
                <td className="px-2 py-1 border-r border-gray-300" colSpan={1}>Failed: {r.message}</td>
                <td className="px-2 py-1 text-right font-mono">{fmtMoney(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ── Amount in figures + words ──────────────────────────────────── */}
        <div className="flex items-stretch border-t-2 border-gray-900">
          <div className="flex-1 px-3 py-2 border-r-2 border-gray-900">
            <p className="text-[8px] text-gray-500 uppercase font-bold tracking-wider">Amount in words</p>
            <p className="text-[10px] font-semibold leading-snug mt-0.5">
              {amountToWords(receipt.total)} Afghani only
            </p>
          </div>
          <div className="px-4 py-2 flex flex-col justify-center items-end bg-gray-100">
            <p className="text-[8px] text-gray-500 uppercase font-bold tracking-wider">Total paid</p>
            <p className="rcpt-amt text-[22px] font-extrabold leading-none tracking-tight">
              {fmtMoney(receipt.total)} <span className="text-[11px] font-semibold">AFN</span>
            </p>
          </div>
        </div>

        {/* ── Signatures ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 border-t-2 border-gray-900 text-[9px]">
          <div className="px-3 pt-7 pb-2 border-r border-gray-900">
            <div className="border-t border-gray-700 pt-1">
              <span className="text-gray-500 uppercase font-bold tracking-wider">Cashier</span>
              <div className="font-semibold">{cashierName}</div>
            </div>
          </div>
          <div className="px-3 pt-7 pb-2">
            <div className="border-t border-gray-700 pt-1">
              <span className="text-gray-500 uppercase font-bold tracking-wider">Depositor / Guardian</span>
              <div className="font-semibold">{parentName}</div>
            </div>
          </div>
        </div>

        <p className="text-[8px] text-gray-500 text-center py-1 border-t border-gray-900">
          Computer-generated receipt · {SCHOOL.name} Finance Office · retain for your records
        </p>
      </div>
    </>
  );
}

/** Ruled label/value cell — the bank-slip box look. */
function Cell({ label, children }) {
  return (
    <td className="border border-gray-400 px-2 py-1 align-top w-1/2">
      <span className="block text-[8px] text-gray-500 uppercase font-bold tracking-wider">{label}</span>
      <span className="font-semibold">{children}</span>
    </td>
  );
}
