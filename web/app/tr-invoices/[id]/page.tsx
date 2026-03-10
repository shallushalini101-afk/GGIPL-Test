"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { ArrowLeft, Download, Save, Plus, Trash2, Eye } from "lucide-react";
import { formatCurrency, formatRoundedTotalCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";
import { formatBillingMonth, formatDate } from "../../../lib/dateUtils";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { Autocomplete, AutocompleteOption } from "../../../components/ui/Autocomplete";
import { DateInput } from "../../../components/ui/DateInput";
import { DEFAULT_TRAVEL_SERVICE_TYPE, normalizeTravelServiceType, TRAVEL_SERVICE_TYPES } from "../../../lib/travelServiceTypes";

const DOC_PREFIX = "S-";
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

const statusBadge = (status: string) => {
  const normalized =
    status === "DRAFT" || status === "SUBMITTED" || status === "PAID" || status === "REJECTED" || status === "CANCELLED"
      ? status
      : "DRAFT";
  if (normalized === "PAID") return "badge badge-success";
  if (normalized === "SUBMITTED") return "badge badge-warning";
  if (normalized === "REJECTED" || normalized === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

const normalizeWorkflowStatus = (status: string | undefined) => {
  if (status === "DRAFT" || status === "SUBMITTED" || status === "PAID" || status === "REJECTED" || status === "CANCELLED") return status;
  return "DRAFT";
};

const round2 = (val: number) => Math.round(val * 100) / 100;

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

export default function TravelInvoiceDetailPage() {
  type BillType = "billsSubmitted" | "billsPaid" | "billsNotYetInvoiced";
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [debitNotes, setDebitNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [debitNoteSelections, setDebitNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [showNoteDetails, setShowNoteDetails] = useState(false);
  const [billsEnabled, setBillsEnabled] = useState(false);
  const [billType, setBillType] = useState<BillType>("billsSubmitted");
  const [billAmount, setBillAmount] = useState<number | "">("");
  const [bills, setBills] = useState<Array<{ type: BillType; amount: number }>>([]);
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ defaultCgstRate: 0, defaultSgstRate: 0, defaultIgstRate: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const toast = useToast();
  const billingYearOptions = buildYearOptions();

  function getDefaultGstRate() {
    return TRAVEL_CGST_RATE + TRAVEL_SGST_RATE;
  }

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [invoiceRes, settingsRes, empRes, poRes, creditRes, debitRes] = await Promise.allSettled([
        apiFetch<any>(`/travel-invoices/${id}`),
        apiFetch<any>("/invoice-settings"),
        apiFetch<any[]>("/employees"),
        apiFetch<any[]>("/purchase-orders"),
        apiFetch<any[]>("/credit-notes"),
        apiFetch<any[]>("/debit-notes"),
      ]);

      if (invoiceRes.status !== "fulfilled") {
        throw invoiceRes.reason;
      }

      const data = invoiceRes.value;
      const settings = settingsRes.status === "fulfilled" ? settingsRes.value : { defaultCgstRate: 0, defaultSgstRate: 0, defaultIgstRate: 0 };
      const empData = empRes.status === "fulfilled" ? empRes.value : [];
      const poData = poRes.status === "fulfilled" ? poRes.value : [];
      const creditData = creditRes.status === "fulfilled" ? creditRes.value : [];
      const debitData = debitRes.status === "fulfilled" ? debitRes.value : [];

      setInvoiceSettings(settings);
      setEmployees(empData || []);
      setPos(poData || []);
      setCreditNotes(creditData || []);
      setDebitNotes(debitData || []);
      setInvoice(data);
      const normalizedStatus = normalizeWorkflowStatus(data.internalStatus ?? data.status);
      setForm({
        trNumber: withSPrefix(data.trNumber || ""),
        poId: data.poId,
        employeeId: data.employeeId,
        invoiceDate: data.invoiceDate?.slice(0, 10),
        billingMonth: data.billingMonth || "",
        customPoNumber: data.customPoNumber || data.purchaseOrder?.poNumber || "",
        internalStatus: normalizedStatus,
        subtotal: Number(data.subtotal || 0),
        cgst: Number(data.cgst || 0),
        sgst: Number(data.sgst || 0),
        grossTotal: round2(Number(data.total || 0)),
        handlingDiscountEnabled: Boolean(data.handlingDiscountEnabled || false),
        handlingDiscountPercent: Boolean(data.handlingDiscountEnabled)
          ? (Number(data.handlingDiscountPercent || 0) === 0 ? "" : Number(data.handlingDiscountPercent || 0))
          : "",
        handlingDiscountAmount: Number(data.handlingDiscountAmount || 0),
        taxableWithHandling: round2(Number(data.subtotal || 0) + Number(data.handlingDiscountAmount || 0)),
        total: Number(data.total || 0),
        billsSubmitted: Number(data.billsSubmitted || 0),
        billsPendingSubmission: Number(data.billsPendingSubmission || 0),
        amendmentNeeded: Number(data.amendmentNeeded || 0),
        invoicesRaised: Number(data.invoicesRaised || 0),
        billsNotYetInvoiced: Number(data.billsNotYetInvoiced || 0),
        poBalanceRemaining: Number(data.poBalanceRemaining || 0),
        items: (data.items || []).map((item: any) => ({
          category: normalizeTravelServiceType(item.category || DEFAULT_TRAVEL_SERVICE_TYPE),
          description: item.description || "",
          fromDate: item.fromDate?.slice(0, 10),
          toDate: item.toDate?.slice(0, 10),
          mode: item.mode || "",
          receiptNumber: item.receiptNumber || "",
          quantity: Number(item.quantity || 1),
          rate: Number(item.rate || 0),
          gstRate: Number(item.gstRate || 0),
          amount: Number(item.amount || 0),
        })),
      });
      const initialBills: Array<{ type: BillType; amount: number }> = [];
      if (Number(data.billsSubmitted || 0) > 0) initialBills.push({ type: "billsSubmitted", amount: Number(data.billsSubmitted) });
      if (Number(data.billsPendingSubmission || 0) > 0) initialBills.push({ type: "billsPaid", amount: Number(data.billsPendingSubmission) });
      if (Number(data.billsNotYetInvoiced || 0) > 0) initialBills.push({ type: "billsNotYetInvoiced", amount: Number(data.billsNotYetInvoiced) });
      setBills(initialBills);
      setBillsEnabled(initialBills.length > 0);
      setBillType("billsSubmitted");
      setBillAmount("");
      const nextCredit: Record<string, { selected: boolean; applyTaxable: number }> = {};
      const nextDebit: Record<string, { selected: boolean; applyTaxable: number }> = {};
      (data.noteApplications || []).forEach((app: any) => {
        if (app.creditNoteId) nextCredit[app.creditNoteId] = { selected: true, applyTaxable: Number(app.applyTaxable || 0) };
        if (app.debitNoteId) nextDebit[app.debitNoteId] = { selected: true, applyTaxable: Number(app.applyTaxable || 0) };
      });
      setCreditNoteSelections(nextCredit);
      setDebitNoteSelections(nextDebit);
      setShowNoteDetails((data.noteApplications || []).length > 0);
      setDirty(false);
    } catch (err: any) {
      const message = err?.message || "Failed to load travel invoice.";
      setLoadError(message);
      toast.push(message, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && id) {
        load();
      }
    };
    const onFocus = () => {
      if (id) load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", onFocus);
    };
  }, [id]);

  useEffect(() => {
    const wantsEdit = searchParams?.get("edit") === "1";
    setEditMode(Boolean(wantsEdit));
  }, [searchParams]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf?ts=${Date.now()}`;
    window.open(url + (token ? `&token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openPreview() {
    router.push(`/tr-invoices/${id}/preview`);
  }

  function recalcTotals(nextItems: any[], discountEnabledInput?: boolean, discountPercentInput?: number | "") {
    const subtotal = round2(nextItems.reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const discountEnabled = typeof discountEnabledInput === "boolean" ? discountEnabledInput : Boolean(form?.handlingDiscountEnabled);
    const discountPercentSource =
      discountPercentInput === undefined ? form?.handlingDiscountPercent : discountPercentInput;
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
    const grossTotal = round2(Number(taxableWithHandling) + gstTotal);
    const total = grossTotal;
    return {
      subtotal,
      total,
      cgst,
      sgst,
      grossTotal,
      handlingDiscountEnabled: discountEnabled,
      handlingDiscountPercent: discountEnabled ? showDiscountPercent : "",
      handlingDiscountAmount,
      taxableWithHandling,
    };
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

  async function onSaveIrnLocked() {
    if (!form) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-invoices/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          status: form.internalStatus,
          internalStatus: form.internalStatus,
          billingMonth: form.billingMonth || null,
          billsSubmitted: Number(form.billsSubmitted || 0),
          billsPendingSubmission: Number(form.billsPendingSubmission || 0),
          billsNotYetInvoiced: Number(form.billsNotYetInvoiced || 0),
          customPoNumber: form.customPoNumber || null,
        }),
      });
      await load();
      toast.push("Status/Bills updated.", "success");
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to update status/bills.", "error");
    } finally {
      setSaving(false);
    }
  }


  async function onSaveDraft() {
    if (!form) return;
    if (invoice?.irnRecord) {
      await onSaveIrnLocked();
      return;
    }
    try {
      if (hasMoreThanTwoDecimals(form)) {
        toast.push(PRECISION_ERROR_MESSAGE, "error");
        return;
      }
      setSaving(true);
      const gstRate = getDefaultGstRate();
      const payload = {
        trNumber: withSPrefix(form.trNumber),
        poId: form.poId,
        employeeId: form.employeeId,
        invoiceDate: form.invoiceDate,
        billingMonth: form.billingMonth || null,
        customPoNumber: form.customPoNumber || null,
        status: form.internalStatus,
        internalStatus: form.internalStatus,
        subtotal: Number(form.subtotal || 0),
        cgst: Number(form.cgst || 0),
        sgst: Number(form.sgst || 0),
        handlingDiscountEnabled: Boolean(form.handlingDiscountEnabled),
        handlingDiscountPercent: Number(form.handlingDiscountEnabled ? form.handlingDiscountPercent || 0 : 0),
        handlingDiscountAmount: Number(form.handlingDiscountAmount || 0),
        grossTotal: Number(form.grossTotal || 0),
        total: Number(form.total || 0),
        billsSubmitted: Number(form.billsSubmitted || 0),
        billsPendingSubmission: Number(form.billsPendingSubmission || 0),
        amendmentNeeded: Number(form.amendmentNeeded || 0),
        invoicesRaised: Number(form.invoicesRaised || 0),
        billsNotYetInvoiced: Number(form.billsNotYetInvoiced || 0),
        poBalanceRemaining: Number(form.poBalanceRemaining || 0),
        creditNoteApplications: (creditNotes || [])
          .filter((note) => note.poId === form.poId && creditNoteSelections[note.id]?.selected)
          .map((note) => ({
            creditNoteId: note.id,
            applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0),
          }))
          .filter((a) => a.applyTaxable > 0),
        debitNoteApplications: (debitNotes || [])
          .filter((note) => note.poId === form.poId && debitNoteSelections[note.id]?.selected)
          .map((note) => ({
            debitNoteId: note.id,
            applyTaxable: Number(debitNoteSelections[note.id]?.applyTaxable || 0),
          }))
          .filter((a) => a.applyTaxable > 0),
        items: invoice.irnRecord ? undefined : (form.items || []).map((it: any) => ({ ...it, gstRate })),
      };
      await apiFetch(`/travel-invoices/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      await load();
      toast.push("Travel invoice updated.", "success");
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to update travel invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }
  if (loadError) {
    return (
      <AppShell>
        <div className="section-card">
          <div className="form-error">{loadError}</div>
        </div>
      </AppShell>
    );
  }
  if (!invoice || !form) {
    return (
      <AppShell>
        <div className="section-card">Travel invoice not found.</div>
      </AppShell>
    );
  }

  const canEditStatus = true;
  const statusChanged =
    form?.internalStatus && form.internalStatus !== normalizeWorkflowStatus(invoice.internalStatus ?? invoice.status);
  const isIrnLocked = Boolean(invoice.irnRecord);
  const canEditCoreFields = editMode && !isIrnLocked;
  const canEditStatusField = editMode;
  const canEditBillsFields = editMode;
  const billingMonthParts = splitBillingMonth(form.billingMonth);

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
  const filteredCreditNotes = creditNotes.filter(
    (note) => note.poId === form.poId && (note.status === "ISSUED" || !!creditNoteSelections[note.id]?.selected)
  );
  const filteredDebitNotes = debitNotes.filter(
    (note) => note.poId === form.poId && (note.status === "ISSUED" || !!debitNoteSelections[note.id]?.selected)
  );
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

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <div>
              <h1 className="section-title">{withSPrefix(invoice.trNumber || "")}</h1>
              <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
                Linked Purchase Order: {invoice.purchaseOrder?.poNumber || "-"}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={statusBadge(invoice.internalStatus ?? invoice.status)}>{normalizeWorkflowStatus(invoice.internalStatus ?? invoice.status)}</span>
              {invoice.irnStatus && (
                <span className={`badge ${invoice.irnStatus === "IRN_GENERATED" ? "badge-success" : invoice.irnStatus === "IRN_CANCELLED" ? "badge-danger" : "badge-muted"}`}>
                  IRN: {invoice.irnStatus}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted font-medium">Purchase Order</div>
              {editMode ? (
                <div className="mt-2 text-base">
                  <Autocomplete
                    options={poOptions}
                    value={form.poId || ""}
                    onChange={(val) => {
                      setForm((prev: any) => ({
                        ...prev,
                        poId: val,
                      }));
                      setDirty(true);
                    }}
                    disabled={!canEditCoreFields}
                    placeholder="Search PO..."
                  />
                </div>
              ) : (
                <div className="text-base font-medium mt-1">{invoice.purchaseOrder?.poNumber || "-"}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Employee</div>
              {editMode ? (
                <div className="mt-2 text-base">
                  <Autocomplete
                    options={employeeOptions}
                    value={form.employeeId || ""}
                    onChange={(val) => {
                      setForm({ ...form, employeeId: val });
                      setDirty(true);
                    }}
                    disabled={!canEditCoreFields}
                    placeholder="Search employee..."
                  />
                </div>
              ) : (
                <div className="text-base font-medium mt-1">{invoice.employee?.name || "-"}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Invoice Date</div>
              {editMode ? (
                <DateInput
                  className="mt-2"
                  placeholder="e.g., 11-FEB-2026"
                  value={form.invoiceDate || ""}
                  onChange={(val: string) => {
                    setForm({ ...form, invoiceDate: val });
                    setDirty(true);
                  }}
                    disabled={!canEditCoreFields}
                />
              ) : (
                <div className="text-base font-medium mt-1">{formatDate(invoice.invoiceDate)}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Billing Month</div>
              {editMode ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <select
                    className="input"
                    value={billingMonthParts.month}
                    disabled={!canEditCoreFields}
                    onChange={(e) => {
                      const nextMonth = e.target.value;
                      const nextYear = billingMonthParts.year || String(new Date().getFullYear());
                      setForm({ ...form, billingMonth: combineBillingMonth(nextYear, nextMonth) });
                      setDirty(true);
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
                    value={billingMonthParts.year}
                    disabled={!canEditCoreFields || !billingMonthParts.month}
                    onChange={(e) => {
                      const nextYear = e.target.value;
                      setForm({ ...form, billingMonth: combineBillingMonth(nextYear, billingMonthParts.month) });
                      setDirty(true);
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
              ) : (
                <div className="text-base font-medium mt-1">{formatBillingMonth(invoice.billingMonth)}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Status</div>
              {canEditStatus && editMode ? (
                <select
                  className="input mt-2"
                  value={form.internalStatus || "DRAFT"}
                  onChange={(e) => {
                    setForm({ ...form, internalStatus: e.target.value });
                    setDirty(true);
                  }}
                  disabled={!canEditStatusField}
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="SUBMITTED">SUBMITTED</option>
                  <option value="PAID">PAID</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              ) : (
                <div className="text-base font-medium mt-1">{normalizeWorkflowStatus(invoice.internalStatus ?? invoice.status)}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">PO Number</div>
              {editMode ? (
                <div className="mt-2 text-sm">
                  <Autocomplete
                    options={poOptions}
                    value={form.poId || form.customPoNumber || ""}
                    onChange={(val) => {
                      const selectedPo = pos.find((p) => p.id === val);
                      setForm({ ...form, poId: val, customPoNumber: selectedPo?.poNumber || val });
                      setDirty(true);
                    }}
                    onInputChange={(val) => {
                      setForm({ ...form, poId: val, customPoNumber: val });
                      setDirty(true);
                    }}
                    placeholder="Search and select PO number..."
                    freeText
                  />
                </div>
              ) : (
                <div className="text-base font-medium mt-1">{invoice.customPoNumber || invoice.purchaseOrder?.poNumber || "-"}</div>
              )}
            </div>
          </div>

          <div className="mt-4">
            <label className="flex items-center gap-2 text-sm text-textMuted">
              <input
                type="checkbox"
                checked={billsEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setBillsEnabled(checked);
                  if (!checked) {
                    setBills([]);
                    recalcBills([]);
                    setDirty(true);
                  }
                }}
                disabled={!canEditBillsFields}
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
                    disabled={!canEditBillsFields}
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
                    disabled={!canEditBillsFields}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    className="btn w-full"
                    type="button"
                    disabled={!canEditBillsFields}
                    onClick={() => {
                      const amount = Number(billAmount || 0);
                      if (!amount) return;
                      const nextBills = [...bills, { type: billType, amount }];
                      setBills(nextBills);
                      recalcBills(nextBills);
                      setBillAmount("");
                      setDirty(true);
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
                                    setDirty(true);
                                  }}
                                  ariaLabel="Delete"
                                  disabled={!canEditBillsFields}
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
        </div>

        <div className="section-card">
          <div className="section-header">
            <h3 className="section-title text-sm">Expense Items</h3>
            <button
              className="btn-action btn-action-create h-8 px-3 flex items-center gap-1"
              type="button"
              disabled={!canEditCoreFields}
              onClick={() => {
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
                    gstRate: 0,
                    amount: undefined,
                  },
                ];
                const totals = recalcTotals(nextItems);
                setForm({ ...form, items: nextItems, ...totals });
                setDirty(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Item</span>
            </button>
          </div>
          <div className="table-wrap mt-3">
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
                  (form.items || []).map((item: any, idx: number) => (
                    <tr key={idx}>
                    <td>
                      <select
                        className="input h-8 text-sm font-medium"
                        value={normalizeTravelServiceType(item.category || DEFAULT_TRAVEL_SERVICE_TYPE)}
                        onChange={(e) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, category: e.target.value };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={!canEditCoreFields}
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
                        value={item.description || ""}
                        onChange={(e) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, description: e.target.value };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={!canEditCoreFields}
                      />
                    </td>
                    <td>
                      <DateInput
                        className="h-8 text-xs p-1 px-2"
                        placeholder="dd / mm / yyyy"
                        value={item.fromDate || ""}
                        onChange={(val: string) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, fromDate: val };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={!canEditCoreFields}
                      />
                    </td>
                    <td>
                      <DateInput
                        className="h-8 text-xs p-1 px-2"
                        placeholder="dd / mm / yyyy"
                        value={item.toDate || ""}
                        onChange={(val: string) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, toDate: val };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={!canEditCoreFields}
                      />
                    </td>
                    <td>
                      <input
                        className="input h-8 text-sm"
                        placeholder="Taxi/Train"
                        value={item.mode || ""}
                        onChange={(e) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, mode: e.target.value };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={!canEditCoreFields}
                      />
                    </td>
                    <td>
                      <input
                        className="input h-8 text-sm"
                        placeholder="Rcpt No"
                        value={item.receiptNumber || ""}
                        onChange={(e) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, receiptNumber: e.target.value };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={!canEditCoreFields}
                      />
                    </td>
                    <td>
                      <div className="text-right">
                        <input
                          className="input h-8 text-right text-sm"
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={item.amount === 0 || item.amount == null ? "" : item.amount}
                          onChange={(e) => {
                            const amount = e.target.value === "" ? undefined : Number(e.target.value);
                            const nextItems = [...form.items];
                            nextItems[idx] = { ...item, amount };
                            const totals = recalcTotals(nextItems);
                            setForm({ ...form, items: nextItems, ...totals });
                            setDirty(true);
                          }}
                          disabled={!canEditCoreFields}
                        />
                      </div>
                    </td>
                    <td className="text-center">
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Remove"
                        onClick={() => {
                          const nextItems = form.items.filter((_: any, i: number) => i !== idx);
                          const totals = recalcTotals(nextItems);
                          setForm({ ...form, items: nextItems, ...totals });
                          setDirty(true);
                        }}
                        ariaLabel="Remove"
                        disabled={!canEditCoreFields}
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
                  name="apply-notes-travel-edit"
                  checked={showNoteDetails}
                  onChange={() => setShowNoteDetails(true)}
                />
                <span>Yes</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="apply-notes-travel-edit"
                  checked={!showNoteDetails}
                  onChange={() => {
                    setShowNoteDetails(false);
                    if (!canEditCoreFields) return;
                    setCreditNoteSelections((prev) =>
                      Object.fromEntries(Object.keys(prev).map((noteId) => [noteId, { selected: false, applyTaxable: 0 }]))
                    );
                    setDebitNoteSelections((prev) =>
                      Object.fromEntries(Object.keys(prev).map((noteId) => [noteId, { selected: false, applyTaxable: 0 }]))
                    );
                    setDirty(true);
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
                  {filteredCreditNotes.length === 0 && <div className="text-sm text-textMuted">No issued credit notes for this PO.</div>}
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
                              disabled={!canEditCoreFields}
                              onChange={(e) => {
                                setCreditNoteSelections({
                                  ...creditNoteSelections,
                                  [note.id]: { ...selection, selected: e.target.checked },
                                });
                                setDirty(true);
                              }}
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
                              disabled={!selection.selected || !canEditCoreFields}
                              onChange={(e) => {
                                const nextValue = e.target.value === "" ? 0 : Math.min(Number(e.target.value), maxAmount);
                                setCreditNoteSelections({
                                  ...creditNoteSelections,
                                  [note.id]: { ...selection, applyTaxable: nextValue },
                                });
                                setDirty(true);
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
                  {filteredDebitNotes.length === 0 && <div className="text-sm text-textMuted">No issued debit notes for this PO.</div>}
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
                              disabled={!canEditCoreFields}
                              onChange={(e) => {
                                setDebitNoteSelections({
                                  ...debitNoteSelections,
                                  [note.id]: { ...selection, selected: e.target.checked },
                                });
                                setDirty(true);
                              }}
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
                              disabled={!selection.selected || !canEditCoreFields}
                              onChange={(e) => {
                                const nextValue = e.target.value === "" ? 0 : Math.min(Number(e.target.value), maxAmount);
                                setDebitNoteSelections({
                                  ...debitNoteSelections,
                                  [note.id]: { ...selection, applyTaxable: nextValue },
                                });
                                setDirty(true);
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
                  name="handling-discount-edit"
                  checked={!form.handlingDiscountEnabled}
                  disabled={!canEditCoreFields}
                  onChange={() => {
                    const totals = recalcTotals(form.items || [], false, "");
                    setForm({ ...form, ...totals });
                    setDirty(true);
                  }}
                />
                No
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="handling-discount-edit"
                  checked={!!form.handlingDiscountEnabled}
                  disabled={!canEditCoreFields}
                  onChange={() => {
                    const totals = recalcTotals(form.items || [], true, "");
                    setForm({ ...form, ...totals });
                    setDirty(true);
                  }}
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
                    disabled={!canEditCoreFields}
                    onChange={(e) => {
                      const nextPercent = e.target.value === "" ? "" : Number(e.target.value);
                      const totals = recalcTotals(form.items || [], true, nextPercent);
                      setForm({ ...form, ...totals });
                      setDirty(true);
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


        <div className="table-actions flex-wrap">
          <button className="btn-black" type="button" onClick={() => router.push("/tr-invoices")}>
            <ArrowLeft className="h-4 w-4" />
            Back to List
          </button>
          <button className="btn-action btn-action-view" type="button" onClick={openPreview}>
            <Eye className="h-4 w-4" />
            Preview PDF
          </button>
          <button className="btn-action btn-action-create" type="button" onClick={openPdf}>
            <Download className="h-4 w-4" />
            Print / Save as PDF
          </button>
          {editMode && (
            <button
              className="btn-action btn-action-save"
              type="button"
              onClick={isIrnLocked ? onSaveIrnLocked : onSaveDraft}
              disabled={saving || (!statusChanged && !dirty)}
            >
              <Save className="h-4 w-4" />
              Save
            </button>
          )}
        </div>
      </div>
    </AppShell>
  );
}

