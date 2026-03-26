"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { Autocomplete, AutocompleteOption } from "../../../components/ui/Autocomplete";
import { DateInput } from "../../../components/ui/DateInput";
import { formatCurrency, formatRoundedTotalCurrency } from "../../../lib/formatCurrency";
import { DEFAULT_TRAVEL_SERVICE_TYPE, normalizeTravelServiceType, TRAVEL_SERVICE_TYPES } from "../../../lib/travelServiceTypes";

const DOC_PREFIX = "S-";
const S_PREFIX_DOC_REGEX = /^S-[A-Z0-9][A-Z0-9/-]{1,27}$/;
const BILLING_MONTH_OPTIONS = [
  { value: "01", label: "JAN" },
  { value: "02", label: "FEB" },
  { value: "03", label: "MAR" },
  { value: "04", label: "APR" },
  { value: "05", label: "MAY" },
  { value: "06", label: "JUN" },
  { value: "07", label: "JUL" },
  { value: "08", label: "AUG" },
  { value: "09", label: "SEP" },
  { value: "10", label: "OCT" },
  { value: "11", label: "NOV" },
  { value: "12", label: "DEC" },
];
const TRAVEL_CGST_RATE = 9;
const TRAVEL_SGST_RATE = 9;

function withSPrefix(value: string) {
  const upper = String(value || "").toUpperCase().trim();
  const suffix = upper.replace(/^S-?/i, "");
  return `${DOC_PREFIX}${suffix}`;
}

function getSuffix(value: string) {
  return String(value || "").toUpperCase().replace(/^S-/i, "");
}

function splitBillingMonth(value?: string) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return { year: "", month: "" };
  return { year: match[1], month: match[2] };
}

function combineBillingMonth(year: string, month: string) {
  if (!year || !month) return "";
  return `${year}-${month}`;
}

function buildYearOptions() {
  const now = new Date().getFullYear();
  return Array.from({ length: 11 }, (_, idx) => String(now - 5 + idx));
}

function hasTravelService(po: any) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  return (po.items || []).some((item: any) => {
    const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
    return text.includes("travel");
  });
}

export default function CreateTravelInvoicePage() {
  type BillType = "billsSubmitted" | "billsPaid" | "billsNotYetInvoiced";
  const router = useRouter();
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [debitNotes, setDebitNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [debitNoteSelections, setDebitNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [showNoteDetails, setShowNoteDetails] = useState(false);
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ defaultCgstRate: 0, defaultSgstRate: 0, defaultIgstRate: 0 });
  const [form, setForm] = useState<any>({
    items: [],
    internalStatus: "DRAFT",
    trNumber: "",
    billingMonth: "",
    handlingDiscountEnabled: false,
    handlingDiscountPercent: "",
    handlingDiscountAmount: 0,
    taxableWithHandling: 0,
    grossTotal: 0,
    customPoNumber: "",
  });
  const [billsEnabled, setBillsEnabled] = useState(false);
  const [billType, setBillType] = useState<BillType>("billsSubmitted");
  const [billAmount, setBillAmount] = useState<number | "">("");
  const [bills, setBills] = useState<Array<{ type: BillType; amount: number }>>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const billingMonthParts = splitBillingMonth(form.billingMonth);
  const billingYearOptions = buildYearOptions();
  const poLabel = (po: any) => {
    const project = (po.projectName || (po.poTitles && po.poTitles[0]) || "").trim();
    const employeesLabel = (po.employees || [])
      .map((pe: any) => pe.employee?.name || pe.employeeId)
      .filter(Boolean)
      .join(", ");
    const parts = [po.poNumber];
    if (project) parts.push(project);
    if (employeesLabel) parts.push(employeesLabel);
    return parts.join(" - ");
  };

  function round2(value: number) {
    return Number(value.toFixed(2));
  }

  function getDefaultGstRate() {
    return TRAVEL_CGST_RATE + TRAVEL_SGST_RATE;
  }

  function recalcTotals(items: any[], discountEnabledInput?: boolean, discountPercentInput?: number | "") {
    const subtotal = items.reduce((sum, it) => sum + Number(it.amount || 0), 0);
    const discountEnabled = typeof discountEnabledInput === "boolean" ? discountEnabledInput : Boolean(form.handlingDiscountEnabled);
    const discountPercentSource =
      discountPercentInput === undefined ? form.handlingDiscountPercent : discountPercentInput;
    const rawPercent = discountPercentInput === "" ? 0 : Number(discountPercentSource || 0);
    const handlingDiscountPercent = round2(Math.max(0, rawPercent));
    const showDiscountPercent: number | "" =
      discountEnabled && discountPercentInput === "" ? "" : handlingDiscountPercent;
    const handlingDiscountAmount = discountEnabled ? round2((subtotal * handlingDiscountPercent) / 100) : 0;
    const taxableWithHandling = round2(subtotal + handlingDiscountAmount);
    const gstRate = getDefaultGstRate();
    const gstTotal = round2((taxableWithHandling * gstRate) / 100);
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal / 2);
    const grossTotal = round2(taxableWithHandling + gstTotal);
    const total = grossTotal;
    setForm((prev: any) => ({
      ...prev,
      subtotal: round2(subtotal),
      cgst,
      sgst,
      grossTotal,
      handlingDiscountEnabled: discountEnabled,
      handlingDiscountPercent: discountEnabled ? showDiscountPercent : "",
      handlingDiscountAmount,
      taxableWithHandling,
      total,
      items: items.map((it) => ({
        ...it,
        gstRate,
        amount: it.amount == null || it.amount === "" ? undefined : round2(Number(it.amount)),
      })),
    }));
  }

  function recalcBills(nextBills: Array<{ type: BillType; amount: number }>) {
    const submitted = nextBills.filter((b) => b.type === "billsSubmitted").reduce((sum, b) => sum + b.amount, 0);
    const paid = nextBills.filter((b) => b.type === "billsPaid").reduce((sum, b) => sum + b.amount, 0);
    const notYetInvoiced = nextBills.filter((b) => b.type === "billsNotYetInvoiced").reduce((sum, b) => sum + b.amount, 0);
    setForm((prev: any) => ({
      ...prev,
      billsSubmitted: submitted,
      billsPendingSubmission: paid,
      billsNotYetInvoiced: notYetInvoiced,
    }));
  }

  async function load() {
    setLoading(true);
    try {
      const [emp, settings, poData, creditData, debitData] = await Promise.all([
        apiFetch<any[]>("/employees").catch(() => []),
        apiFetch<any>("/invoice-settings").catch(() => null),
        apiFetch<any[]>("/purchase-orders").catch(() => []),
        apiFetch<any[]>("/credit-notes?status=ISSUED").catch(() => []),
        apiFetch<any[]>("/debit-notes?status=ISSUED").catch(() => []),
      ]);
      setEmployees(emp || []);
      if (settings) {
        setInvoiceSettings(settings);
      }
      setPos((poData || []).filter((po) => hasTravelService(po)));
      setCreditNotes(creditData || []);
      setDebitNotes(debitData || []);
    } catch (err: any) {
      toast.push(err.message || "Failed to load travel invoice data.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function addItem() {
    const gstRate = getDefaultGstRate();
    const nextItems = [
      ...(form.items || []),
      {
        category: DEFAULT_TRAVEL_SERVICE_TYPE,
        description: "",
        fromDate: "",
        toDate: "",
        mode: "",
        receiptNumber: "",
        quantity: 1,
        rate: undefined,
        gstRate,
        amount: undefined,
      },
    ];
    recalcTotals(nextItems);
  }

  function removeItem(index: number) {
    const nextItems = (form.items || []).filter((_: any, idx: number) => idx !== index);
    recalcTotals(nextItems);
  }

  async function onCreate() {
    setMessage(null);
    try {
      setFieldErrors({});
      const trNumber = withSPrefix(String(form.trNumber || ""));
      if (!getSuffix(trNumber)) {
        toast.push("Travel invoice number is required.", "error");
        return;
      }
      if (!S_PREFIX_DOC_REGEX.test(trNumber)) {
        toast.push("Travel invoice number must start with S- and follow format S-2026-001.", "error");
        return;
      }
      const items = form.items || [];
      if (items.length === 0) {
        toast.push("Please add at least one expense item.", "error");
        return;
      }
      const invalidItem = items.find((it: any) => {
        const fromDate = String(it.fromDate || "").trim();
        const toDate = String(it.toDate || "").trim();
        const mode = String(it.mode || "").trim();
        const receiptNumber = String(it.receiptNumber || "").trim();
        return !fromDate || !toDate || !mode || !receiptNumber;
      });
      if (invalidItem) {
        toast.push("Each expense item must have From/To dates, Mode and Receipt No.", "error");
        return;
      }
      if (hasMoreThanTwoDecimals(form.items) || hasMoreThanTwoDecimals(bills)) {
        toast.push(PRECISION_ERROR_MESSAGE, "error");
        return;
      }
      setSaving(true);
      const creditNoteApplications = (creditNotes || [])
        .filter((note) => note.poId === form.poId && creditNoteSelections[note.id]?.selected)
        .map((note) => ({ creditNoteId: note.id, applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0) }))
        .filter((a) => a.applyTaxable > 0);
      const debitNoteApplications = (debitNotes || [])
        .filter((note) => note.poId === form.poId && debitNoteSelections[note.id]?.selected)
        .map((note) => ({ debitNoteId: note.id, applyTaxable: Number(debitNoteSelections[note.id]?.applyTaxable || 0) }))
        .filter((a) => a.applyTaxable > 0);
      const payload = {
        ...form,
        billingMonth: form.billingMonth || null,
        status: form.internalStatus || "DRAFT",
        internalStatus: form.internalStatus || "DRAFT",
        trNumber,
        handlingDiscountEnabled: Boolean(form.handlingDiscountEnabled),
        handlingDiscountPercent: Number(form.handlingDiscountEnabled ? form.handlingDiscountPercent || 0 : 0),
        handlingDiscountAmount: Number(form.handlingDiscountAmount || 0),
        grossTotal: Number(form.grossTotal || 0),
        customPoNumber: form.customPoNumber || null,
        creditNoteApplications,
        debitNoteApplications,
      };
      await apiFetch("/travel-invoices", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      toast.push("Travel invoice created.", "success");
      router.push("/tr-invoices");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create travel invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  const poOptions: AutocompleteOption[] = pos.map((p) => {
    const project = (p.projectName || (p.poTitles && p.poTitles[0]) || "").trim();
    const employeesLabel = (p.employees || [])
      .map((pe: any) => pe.employee?.name)
      .filter(Boolean)
      .join(", ");
    const amendLabel = p.amendmentNumber && Number(p.amendmentNumber) > 0 ? `Amendment ${p.amendmentNumber}` : "Original";
    const parts = [p.poNumber, amendLabel];
    if (project) parts.push(project);
    if (employeesLabel) parts.push(employeesLabel);

    return {
      id: p.id,
      label: parts.join(" - "),
      subLabel: p.totalAmount ? `Total: ${formatCurrency(p.totalAmount)}` : undefined
    };
  });

  const poNumberSearchOptions: AutocompleteOption[] = pos.map((p) => {
    const project = (p.projectName || (p.poTitles && p.poTitles[0]) || "").trim();
    const employeesLabel = (p.employees || [])
      .map((pe: any) => pe.employee?.name)
      .filter(Boolean)
      .join(", ");
    const parts = [p.poNumber];
    if (project) parts.push(project);
    if (employeesLabel) parts.push(employeesLabel);

    return {
      id: p.poNumber,
      label: parts.join(" - "),
      subLabel: p.totalAmount ? `Total: ${formatCurrency(p.totalAmount)}` : undefined
    };
  });

  const employeeOptions: AutocompleteOption[] = employees
    .filter((e) => e.isActive || e.id === form.employeeId)
    .map((e) => ({
      id: e.id,
      label: e.name,
      subLabel: e.employeeId ? `ID: ${e.employeeId}` : undefined,
    }));

  const filteredCreditNotes = creditNotes.filter((note) => !form.poId || note.poId === form.poId);
  const filteredDebitNotes = debitNotes.filter((note) => !form.poId || note.poId === form.poId);
  const creditGstApplied = filteredCreditNotes.reduce((sum, note) => {
    const sel = creditNoteSelections[note.id];
    if (!sel?.selected) return sum;
    const rate = Number(note.taxableAmount || 0) > 0 ? (Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0)) / Number(note.taxableAmount || 0) : 0;
    return sum + Number(sel.applyTaxable || 0) * rate;
  }, 0);
  const debitGstApplied = filteredDebitNotes.reduce((sum, note) => {
    const sel = debitNoteSelections[note.id];
    if (!sel?.selected) return sum;
    const rate = Number(note.taxableAmount || 0) > 0 ? (Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0)) / Number(note.taxableAmount || 0) : 0;
    return sum + Number(sel.applyTaxable || 0) * rate;
  }, 0);
  const adjustedGst = Math.max(0, Number((Number(form.cgst || 0) + Number(form.sgst || 0) - creditGstApplied + debitGstApplied).toFixed(2)));
  const adjustedTaxableWithHandling = Number(form.taxableWithHandling || 0);
  const adjustedTotal = Number((adjustedTaxableWithHandling + adjustedGst).toFixed(2));

  if (loading) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-title">Create Travel Invoice</div>
          <div className="form-section-title">Invoice Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted font-medium">PO Number</label>
              <div className="mt-2 text-sm">
                <Autocomplete
                  options={poOptions}
                  value={form.poId || ""}
                  onChange={(val) => {
                    const selectedPo = pos.find((p) => p.id === val);
                    setForm({
                      ...form,
                      poId: val,
                      customPoNumber: selectedPo?.poNumber || form.customPoNumber,
                    });
                  }}
                  onInputChange={(val) => setForm({ ...form, poId: val, customPoNumber: val })}
                  placeholder="Search and select PO..."
                  freeText
                />
              </div>
              {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Travel Invoice #</label>
              <div className="mt-2 flex items-center gap-0">
                <span className="input inline-flex h-10 min-w-[2.25rem] px-2 items-center justify-center rounded-r-none border-r-0 font-semibold">{DOC_PREFIX}</span>
                <input
                  className="input rounded-l-none"
                  placeholder="e.g., 2026-001"
                  value={getSuffix(form.trNumber || "")}
                  onChange={(e) => setForm({ ...form, trNumber: withSPrefix(e.target.value) })}
                />
              </div>
              {fieldErrors.trNumber && <div className="form-error mt-1">{fieldErrors.trNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Employee</label>
              <div className="mt-2">
                <Autocomplete
                  options={employeeOptions}
                  value={form.employeeId || ""}
                  onChange={(val) => setForm({ ...form, employeeId: val })}
                  placeholder="Search and select employee..."
                />
              </div>
              {fieldErrors.employeeId && <div className="form-error mt-1">{fieldErrors.employeeId}</div>}
            </div>
          </div>
        </div>

        <div className="section-card">
          <div className="form-section-title">Invoice Specifics</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Invoice Date</label>
              <DateInput
                placeholder="e.g., 11-FEB-2026"
                value={form.invoiceDate || ""}
                onChange={(val) => setForm({ ...form, invoiceDate: val })}
                error={!!fieldErrors.invoiceDate}
              />
              {fieldErrors.invoiceDate && <div className="form-error mt-1">{fieldErrors.invoiceDate}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Billing Month</label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <select
                  className="input"
                  title="Select Billing Month"
                  value={billingMonthParts.month}
                  onChange={(e) => {
                    const nextMonth = e.target.value;
                    const nextYear = billingMonthParts.year || String(new Date().getFullYear());
                    setForm({ ...form, billingMonth: combineBillingMonth(nextYear, nextMonth) });
                  }}
                >
                  <option value="">Select Month</option>
                  {BILLING_MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  className="input"
                  title="Select Billing Year"
                  value={billingMonthParts.year}
                  disabled={!billingMonthParts.month}
                  onChange={(e) => {
                    const nextYear = e.target.value;
                    setForm({ ...form, billingMonth: combineBillingMonth(nextYear, billingMonthParts.month) });
                  }}
                >
                  <option value="">Select Year</option>
                  {billingYearOptions.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
              {fieldErrors.billingMonth && <div className="form-error mt-1">{fieldErrors.billingMonth}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Status</label>
              <select className="input mt-2" title="Select Status" value={form.internalStatus || "DRAFT"} onChange={(e) => setForm({ ...form, internalStatus: e.target.value })}>
                <option value="DRAFT">DRAFT</option>
                <option value="SUBMITTED">SUBMITTED</option>
                <option value="PAID">PAID</option>
                <option value="REJECTED">REJECTED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
          </div>
        </div>

          <div className="mt-4">
            <label className="flex items-center gap-2 text-sm text-textMuted">
              <input
                type="checkbox"
                checked={billsEnabled}
                onChange={(e) => setBillsEnabled(e.target.checked)}
              />
              Add Bills (optional)
            </label>
            {billsEnabled && (
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <label className="text-sm text-textMuted">Bills (optional)</label>
                  <select
                    className="input mt-2"
                    value={billType}
                    onChange={(e) => setBillType(e.target.value as BillType)}
                  >
                    <option value="billsSubmitted">Bills Submitted</option>
                    <option value="billsPaid">Bills Paid</option>
                    <option value="billsNotYetInvoiced">Bills Not Yet Invoiced</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Amount</label>
                  <input
                    className="input mt-2"
                    type="number"
                    step="0.01"
                    placeholder="0.0"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value === "" ? "" : Number(e.target.value))}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    className="btn w-full"
                    type="button"
                    onClick={() => {
                      const amount = Number(billAmount || 0);
                      if (!amount) return;
                      const nextBills = [...bills, { type: billType, amount }];
                      setBills(nextBills);
                      recalcBills(nextBills);
                      setBillAmount("");
                    }}
                  >
                    Add Bill
                  </button>
                </div>
                <div className="col-span-3 text-xs text-textMuted">
                  Current: Submitted {form.billsSubmitted || 0} - Paid {form.billsPendingSubmission || 0} - Not Yet Invoiced {form.billsNotYetInvoiced || 0}
                </div>
                {bills.length > 0 && (
                  <div className="col-span-3">
                    <div className="table-wrap">
                      <table className="table table-fixed">
                        <colgroup>
                          <col />
                          <col style={{ width: "8rem" }} />
                          <col style={{ width: "6rem" }} />
                        </colgroup>
                        <thead>
                          <tr>
                            <th>Type</th>
                            <th className="amount-cell text-center">Amount</th>
                            <th className="text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bills.map((b, idx) => (
                            <tr key={`${b.type}-${idx}`}>
                              <td>
                                {b.type === "billsSubmitted"
                                  ? "Bills Submitted"
                                  : b.type === "billsPaid"
                                    ? "Bills Paid"
                                    : "Bills Not Yet Invoiced"}
                              </td>
                              <td className="amount-cell text-center">{b.amount}</td>
                              <td className="text-center">
                                <IconButton
                                  icon={<Trash2 className="h-4 w-4" />}
                                  tooltip="Delete"
                                  onClick={() => {
                                    const nextBills = bills.filter((_, i) => i !== idx);
                                    setBills(nextBills);
                                    recalcBills(nextBills);
                                  }}
                                  ariaLabel="Delete"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-6">
            <div className="section-header">
              <h3 className="section-title text-sm">Expense Items</h3>
              <button className="btn-action btn-action-create h-8 px-3 flex items-center gap-1" type="button" onClick={addItem}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="mt-3 table-wrap">
            <table className="table">
              <colgroup>
                <col style={{ width: "14rem" }} />
                <col style={{ width: "22rem" }} />
                <col style={{ width: "10rem" }} />
                <col style={{ width: "10rem" }} />
                <col style={{ width: "12rem" }} />
                <col style={{ width: "10rem" }} />
                <col style={{ width: "10rem" }} />
                <col style={{ width: "4rem" }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>From Date</th>
                  <th>To Date</th>
                  <th>Mode</th>
                  <th>Receipt #</th>
                  <th className="text-right">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(form.items || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center text-sm text-textMuted">No expense items added.</td>
                  </tr>
                ) : (
                  (form.items || []).map((i: any, idx: number) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="input h-8 text-sm font-medium"
                            value={normalizeTravelServiceType(i.category || DEFAULT_TRAVEL_SERVICE_TYPE)}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, category: e.target.value };
                              recalcTotals(nextItems);
                            }}
                          >
                            {TRAVEL_SERVICE_TYPES.map((serviceType) => (
                              <option key={serviceType} value={serviceType}>
                                {serviceType}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            className="input h-8 text-sm"
                            placeholder="Description"
                            value={i.description || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, description: e.target.value };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <DateInput
                            className="h-8 text-xs p-1 px-2"
                            placeholder="dd / mm / yyyy"
                            value={i.fromDate || ""}
                            onChange={(val: string) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, fromDate: val };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <DateInput
                            className="h-8 text-xs p-1 px-2"
                            placeholder="dd / mm / yyyy"
                            value={i.toDate || ""}
                            onChange={(val: string) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, toDate: val };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input h-8 text-sm"
                            placeholder="Taxi/Train"
                            value={i.mode || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, mode: e.target.value };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input h-8 text-sm"
                            placeholder="Rcpt No"
                            value={i.receiptNumber || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, receiptNumber: e.target.value };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <div className="text-right">
                            <input
                              className="input h-8 text-right text-sm"
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              value={i.amount === 0 || i.amount == null ? "" : i.amount}
                              onChange={(e) => {
                                const amount = e.target.value === "" ? undefined : Number(e.target.value);
                                const nextItems = [...form.items];
                                nextItems[idx] = { ...i, amount };
                                recalcTotals(nextItems);
                              }}
                            />
                          </div>
                        </td>
                        <td className="text-center">
                          <IconButton
                            icon={<Trash2 className="h-4 w-4" />}
                            tooltip="Delete"
                            onClick={() => removeItem(idx)}
                            ariaLabel="Delete"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              <tfoot>
                <tr className="bg-gray-50/50">
                    <td colSpan={6} className="text-right font-bold text-gray-900 border-t border-border">Gross Total</td>
                    <td className="text-right font-bold text-red-600 border-t border-border">{formatRoundedTotalCurrency(form.grossTotal || form.total || 0)}</td>
                    <td className="border-t border-border" />
                </tr>
              </tfoot>
            </table>
            </div>
            <div className="mt-6 space-y-4">
              <div className="form-section-title">Apply Credit / Debit Notes</div>
              <div className="mt-2 mb-1 flex items-center gap-6 text-sm">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="radio"
                    name="apply-notes-travel-create"
                    checked={showNoteDetails}
                    onChange={() => setShowNoteDetails(true)}
                  />
                  <span>Yes</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="radio"
                    name="apply-notes-travel-create"
                    checked={!showNoteDetails}
                    onChange={() => {
                      setShowNoteDetails(false);
                      setCreditNoteSelections((prev) =>
                        Object.fromEntries(Object.keys(prev).map((noteId) => [noteId, { selected: false, applyTaxable: 0 }]))
                      );
                      setDebitNoteSelections((prev) =>
                        Object.fromEntries(Object.keys(prev).map((noteId) => [noteId, { selected: false, applyTaxable: 0 }]))
                      );
                    }}
                  />
                  <span>No</span>
                </label>
              </div>
              {showNoteDetails && (
                <>
                  <div className="text-sm text-textMuted">Credit reduces GST payable, debit increases GST payable.</div>
                  <div className="text-sm text-textMuted">
                    Estimated GST after notes: {formatCurrency(adjustedGst)} | Estimated Total: {formatRoundedTotalCurrency(adjustedTotal)}
                  </div>
                  <div>
                    <div className="text-sm font-medium mb-2">Credit Notes</div>
                    {filteredCreditNotes.length === 0 && <div className="text-sm text-textMuted">No issued credit notes for selected PO.</div>}
                    {filteredCreditNotes.length > 0 && (
                      <div className="space-y-2">
                        {filteredCreditNotes.map((note) => {
                          const selection = creditNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                          const maxAmount = Number(note.remainingTaxable ?? note.taxableAmount ?? 0);
                          return (
                            <div key={note.id} className="flex items-center gap-3 border border-border rounded p-2">
                              <input
                                type="checkbox"
                                checked={selection.selected}
                                onChange={(e) =>
                                  setCreditNoteSelections({
                                    ...creditNoteSelections,
                                    [note.id]: { ...selection, selected: e.target.checked },
                                  })
                                }
                              />
                              <div className="flex-1 text-sm">{note.creditNoteNumber}</div>
                              <input
                                className="input w-40"
                                type="number"
                                step="0.01"
                                placeholder="0.0"
                                min={0}
                                max={maxAmount}
                                value={selection.applyTaxable || ""}
                                disabled={!selection.selected}
                                onChange={(e) => {
                                  const nextValue = e.target.value === "" ? 0 : Math.min(Number(e.target.value), maxAmount);
                                  setCreditNoteSelections({
                                    ...creditNoteSelections,
                                    [note.id]: { ...selection, applyTaxable: nextValue },
                                  });
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-medium mb-2">Debit Notes</div>
                    {filteredDebitNotes.length === 0 && <div className="text-sm text-textMuted">No issued debit notes for selected PO.</div>}
                    {filteredDebitNotes.length > 0 && (
                      <div className="space-y-2">
                        {filteredDebitNotes.map((note) => {
                          const selection = debitNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                          const maxAmount = Number(note.remainingTaxable ?? note.taxableAmount ?? 0);
                          return (
                            <div key={note.id} className="flex items-center gap-3 border border-border rounded p-2">
                              <input
                                type="checkbox"
                                checked={selection.selected}
                                onChange={(e) =>
                                  setDebitNoteSelections({
                                    ...debitNoteSelections,
                                    [note.id]: { ...selection, selected: e.target.checked },
                                  })
                                }
                              />
                              <div className="flex-1 text-sm">{note.debitNoteNumber}</div>
                              <input
                                className="input w-40"
                                type="number"
                                step="0.01"
                                placeholder="0.0"
                                min={0}
                                max={maxAmount}
                                value={selection.applyTaxable || ""}
                                disabled={!selection.selected}
                                onChange={(e) => {
                                  const nextValue = e.target.value === "" ? 0 : Math.min(Number(e.target.value), maxAmount);
                                  setDebitNoteSelections({
                                    ...debitNoteSelections,
                                    [note.id]: { ...selection, applyTaxable: nextValue },
                                  });
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="mt-4 rounded-md border border-border p-3">
              <div className="text-sm font-medium">Add Handling Charges Discount</div>
              <div className="mt-2 flex items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="handling-discount"
                    checked={!form.handlingDiscountEnabled}
                    onChange={() => recalcTotals(form.items || [], false, "")}
                  />
                  No
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="handling-discount"
                    checked={!!form.handlingDiscountEnabled}
                    onChange={() => recalcTotals(form.items || [], true, "")}
                  />
                  Yes
                </label>
                {form.handlingDiscountEnabled && (
                  <div className="flex items-center gap-2">
                    <input
                      className="input h-8 w-28 text-right text-sm"
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="0.0"
                      value={form.handlingDiscountPercent ?? ""}
                      onChange={(e) => {
                        const nextPercent = e.target.value === "" ? "" : Number(e.target.value);
                        recalcTotals(form.items || [], true, nextPercent);
                      }}
                    />
                    <span className="text-sm font-medium">%</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end mt-4">
              <div className="section-card w-full max-w-md space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total Taxable Value</span>
                  <span>{formatCurrency(form.subtotal || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">
                    Handling Charges Discount {form.handlingDiscountEnabled ? `(${Number(form.handlingDiscountPercent || 0)}%)` : ""}
                  </span>
                  <span>+{formatCurrency(form.handlingDiscountAmount || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total After Handling Charges</span>
                  <span>{formatCurrency(form.taxableWithHandling || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total CGST</span>
                  <span>{formatCurrency(form.cgst || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total SGST</span>
                  <span>{formatCurrency(form.sgst || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total Tax (CGST + SGST)</span>
                  <span>{formatCurrency(Number(form.cgst || 0) + Number(form.sgst || 0))}</span>
                </div>
                <div className="border-t border-border pt-2 flex items-center justify-between text-base font-semibold">
                  <span>Grand Total</span>
                  <span>{formatRoundedTotalCurrency(form.total || 0)}</span>
                </div>
              </div>
            </div>
          </div>
          {message && <div className="form-error mt-2">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-action btn-action-create" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Creating..." : "Create Travel Invoice"}</span>
            </button>
            <button className="btn-ghost" type="button" onClick={() => { router.back(); }}>
              Cancel
            </button>
          </div>
      </div>
    </AppShell>
  );
}

