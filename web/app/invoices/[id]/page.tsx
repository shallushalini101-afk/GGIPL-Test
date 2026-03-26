"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { ArrowLeft, Download, Save, Eye, Plus, Trash2 } from "lucide-react";
import { formatCurrency, formatRoundedTotalCurrency } from "../../../lib/formatCurrency";
import { calculateInvoiceTotals, DEFAULT_GST_RATES, TaxCalculationMode } from "../../../lib/gstCalculator";
import { TravelItemsTable } from "../components/TravelItemsTable";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";
import { Autocomplete, AutocompleteOption } from "../../../components/ui/Autocomplete";
import { DateInput } from "../../../components/ui/DateInput";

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

function withSPrefix(value: string) {
  const upper = String(value || "").toUpperCase().trim();
  const suffix = upper.replace(/^S-?/i, "");
  return `${DOC_PREFIX}${suffix}`;
}

function getSuffix(value: string) {
  return String(value || "").toUpperCase().replace(/^S-/i, "");
}

const statusBadge = (status: string) => {
  if (status === "IRN_GENERATED") return "badge badge-success";
  if (status === "SUBMITTED") return "badge badge-warning";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

const createEmptyItem = () => ({ description: "", quantity: 1, rate: undefined, hsnSac: "", unit: "NOS", serviceId: "" });

function splitBillingMonth(value?: string) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return { year: "", month: "" };
  return { year: match[1], month: match[2] };
}

function combineBillingMonth(year: string, month: string) {
  if (!year || !month) return "";
  return `${year}-${month}`;
}

const poLabel = (po: any) => {
  const project = (po.projectName || (po.poTitles && po.poTitles[0]) || "").trim();
  const employeesLabel = (po.employees || [])
    .map((pe: any) => pe.employee?.name || pe.employeeId)
    .filter(Boolean)
    .join(", ");
  const amendLabel = po.amendmentNumber && Number(po.amendmentNumber) > 0 ? `Amendment ${po.amendmentNumber}` : "Original";
  const parts = [po.poNumber, amendLabel];
  if (project) parts.push(project);
  if (employeesLabel) parts.push(employeesLabel);
  return parts.join(" - ");
};

function buildYearOptions() {
  const now = new Date().getFullYear();
  return Array.from({ length: 11 }, (_, idx) => String(now - 5 + idx));
}

export default function InvoiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [debitNotes, setDebitNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [debitNoteSelections, setDebitNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [showNoteDetails, setShowNoteDetails] = useState(false);
  const [poEmployeeIds, setPoEmployeeIds] = useState<string[]>([]);
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ taxCalculationMode: "TAX_EXCLUSIVE" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [isTravel, setIsTravel] = useState(false);
  const toast = useToast();
  const billingYearOptions = buildYearOptions();

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/invoices/${id}`);
      const [emp, po, allPos, noteData, debitData, serviceData] = await Promise.all([
        apiFetch<any[]>("/employees").catch(() => []),
        apiFetch<any>(`/purchase-orders/${data.poId}`).catch(() => null),
        apiFetch<any[]>("/purchase-orders").catch(() => []),
        apiFetch<any[]>("/credit-notes").catch(() => []),
        apiFetch<any[]>("/debit-notes").catch(() => []),
        apiFetch<any[]>("/services").catch(() => []),
      ]);
      setInvoice(data);
      setEmployees(emp || []);
      setPos(allPos || []);
      setCreditNotes(noteData || []);
      setDebitNotes(debitData || []);
      setServices((serviceData || []).filter((s: any) => !String(s?.name || "").toLowerCase().includes("travel")));
      setPoEmployeeIds(
        (po?.employees || [])
          .map((pe: any) => pe.employeeId || pe.employee?.id)
          .filter(Boolean)
      );
      setIsTravel(data?.purchaseOrder?.serviceType === "TRAVEL");
      const taxType = Number(data?.igst || 0) > 0 ? "IGST" : "CGST_SGST";
      const items = (data.items || []).map((i: any) => ({
        serviceId: "",
        description: i.description,
        quantity: Number(i.quantity || 0),
        unit: i.unit || "NOS",
        rate: Number(i.rate || 0),
        hsnSac: i.hsnSac,
        cgstRate: Number(i.cgstRate || 0),
        sgstRate: Number(i.sgstRate || 0),
        igstRate: Number(i.igstRate || 0),
      }));

      // Calculate initial totals
      const initialItems = items.length > 0 ? items : [createEmptyItem()];
      const defaults = resolveDefaults(taxType);
      const mode: TaxCalculationMode = (invoiceSettings.taxCalculationMode || "TAX_EXCLUSIVE") as TaxCalculationMode;

      // We can't trust the stored totals completely if they are 0, OR we just want consistent UI
      // So let's recalc using the utility.
      const totals = calculateInvoiceTotals(initialItems, mode, defaults, {
        applyDefaultsOnZero: true,
        useItemAmount: false,
      });

      setForm({
        invoiceNumber: data.invoiceNumber || "",
        invoiceDate: data.invoiceDate?.slice(0, 10),
        billingMonth: data.billingMonth || "",
        customPoNumber: data.customPoNumber || data.purchaseOrder?.poNumber || "",
        employeeId: data.employeeId,
        poId: data.poId,
        taxType,
        items: totals.items,
        subtotal: totals.subtotal,
        cgst: totals.cgst,
        sgst: totals.sgst,
        igst: totals.igst,
        total: totals.total,
      });
      const nextCredit: Record<string, { selected: boolean; applyTaxable: number }> = {};
      const nextDebit: Record<string, { selected: boolean; applyTaxable: number }> = {};
      (data.noteApplications || []).forEach((app: any) => {
        if (app.creditNoteId) {
          nextCredit[app.creditNoteId] = { selected: true, applyTaxable: Number(app.applyTaxable || 0) };
        }
        if (app.debitNoteId) {
          nextDebit[app.debitNoteId] = { selected: true, applyTaxable: Number(app.applyTaxable || 0) };
        }
      });
      setCreditNoteSelections(nextCredit);
      setDebitNoteSelections(nextDebit);
      setShowNoteDetails((data.noteApplications || []).length > 0);
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to load invoice details.", "error");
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
    apiFetch<any>("/invoice-settings")
      .then((data) => setInvoiceSettings(data || { taxCalculationMode: "TAX_EXCLUSIVE" }))
      .catch(() => setInvoiceSettings({ taxCalculationMode: "TAX_EXCLUSIVE" }));
  }, []);

  useEffect(() => {
    if (form?.items) {
      recalcInvoice(form.items, form.taxType || "CGST_SGST");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    invoiceSettings.taxCalculationMode,
    invoiceSettings.defaultCgstRate,
    invoiceSettings.defaultSgstRate,
    invoiceSettings.defaultIgstRate,
  ]);

  function resolveDefaults(taxType: string) {
    return {
      cgst: taxType === "IGST" ? 0 : Number(invoiceSettings.defaultCgstRate ?? DEFAULT_GST_RATES.cgst),
      sgst: taxType === "IGST" ? 0 : Number(invoiceSettings.defaultSgstRate ?? DEFAULT_GST_RATES.sgst),
      igst: taxType === "IGST" ? Number(invoiceSettings.defaultIgstRate ?? DEFAULT_GST_RATES.igst) : 0,
    };
  }

  function applyRatesForTaxType(items: any[], taxType: string) {
    const defaults = resolveDefaults(taxType);
    return items.map((i: any) => {
      const gstRate = Number(i.gstRate || 0);
      const cgstRate = taxType === "IGST" ? 0 : gstRate / 2;
      const sgstRate = taxType === "IGST" ? 0 : gstRate / 2;
      const igstRate = taxType === "IGST" ? gstRate : 0;
      return {
        ...i,
        cgstRate: gstRate > 0 ? cgstRate : defaults.cgst,
        sgstRate: gstRate > 0 ? sgstRate : defaults.sgst,
        igstRate: gstRate > 0 ? igstRate : defaults.igst,
      };
    });
  }

  function recalcInvoice(nextItems: any[], nextTaxType: string) {
    const mode: TaxCalculationMode = (invoiceSettings.taxCalculationMode || "TAX_EXCLUSIVE") as TaxCalculationMode;
    const totals = calculateInvoiceTotals(nextItems, mode, resolveDefaults(nextTaxType), {
      applyDefaultsOnZero: true,
      useItemAmount: false,
    });
    const mergedItems = totals.items.map((item: any, idx: number) => ({
      ...item,
      serviceId: nextItems[idx]?.serviceId || "",
    }));
    setForm((prev: any) => ({
      ...prev,
      taxType: nextTaxType,
      items: mergedItems,
      subtotal: totals.subtotal,
      cgst: totals.cgst,
      sgst: totals.sgst,
      igst: totals.igst,
      total: totals.total,
    }));
  }

  function updateItem(index: number, patch: Partial<any>) {
    if (!form) return;
    const nextItems = (form.items || []).map((i: any, idx: number) => (idx === index ? { ...i, ...patch } : i));
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
    setDirty(true);
  }

  function applyServiceSelection(index: number, serviceId: string) {
    const selectedService = services.find((s: any) => s.id === serviceId);
    const nextTaxType = form.taxType || "CGST_SGST";
    const defaultGst = Number(selectedService?.defaultGst || 0);
    const patch: any = {
      serviceId,
      description: selectedService?.name || "",
      hsnSac: selectedService?.hsnSac || "",
    };
    if (defaultGst > 0) {
      if (nextTaxType === "IGST") {
        patch.cgstRate = 0;
        patch.sgstRate = 0;
        patch.igstRate = defaultGst;
      } else {
        patch.cgstRate = defaultGst / 2;
        patch.sgstRate = defaultGst / 2;
        patch.igstRate = 0;
      }
      patch.gstRate = defaultGst;
    }
    updateItem(index, patch);
  }

  function addItem() {
    if (!form) return;
    const defaults = resolveDefaults(form.taxType || "CGST_SGST");
    const nextItem = {
      ...createEmptyItem(),
      cgstRate: defaults.cgst,
      sgstRate: defaults.sgst,
      igstRate: defaults.igst,
    };
    const nextItems = [...(form.items || []), nextItem];
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
    setDirty(true);
  }

  function removeItem(index: number) {
    if (!form) return;
    if ((form.items || []).length <= 1) {
      toast.push("Cannot delete the last item. Invoice must have at least one item", "error");
      return;
    }
    const nextItems = (form.items || []).filter((_: any, idx: number) => idx !== index);
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
    setDirty(true);
  }

  function remainingBalances(note: any) {
    const remainingTaxable =
      note.remainingTaxable != null
        ? Number(note.remainingTaxable || 0)
        : Math.max(0, Number(note.taxableAmount || 0) - Number(note.adjustedTaxableAmount || 0));
    const remainingCgst =
      note.remainingCgst != null
        ? Number(note.remainingCgst || 0)
        : Math.max(0, Number(note.cgst || 0) - Number(note.adjustedCgst || 0));
    const remainingSgst =
      note.remainingSgst != null
        ? Number(note.remainingSgst || 0)
        : Math.max(0, Number(note.sgst || 0) - Number(note.adjustedSgst || 0));
    const remainingIgst =
      note.remainingIgst != null
        ? Number(note.remainingIgst || 0)
        : Math.max(0, Number(note.igst || 0) - Number(note.adjustedIgst || 0));
    return { remainingTaxable, remainingCgst, remainingSgst, remainingIgst };
  }

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openPreview() {
    router.push(`/invoices/${id}/preview`);
  }


  async function onDelete() {
    if (!invoice) return;
    const canDelete = invoice.status === "DRAFT" && !invoice.irnRecord;
    if (!canDelete) {
      toast.push("Cannot delete invoice once IRN is issued or cancelled", "error");
      return;
    }
    if (!confirm("Delete this invoice?")) return;
    try {
      await apiFetch(`/invoices/${id}`, { method: "DELETE" });
      toast.push("Invoice deleted.", "success");
      router.push("/invoices");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete invoice.", "error");
    }
  }

  async function onSaveDraft() {
    if (!invoice || invoice.status === "CANCELLED") return;
    try {
      setSaving(true);
      const items = form.items || [];
      if (!isTravel) {
        if (items.length === 0) {
          throw new Error("Please add at least one invoice item.");
        }
        const invalid = items.find((it: any) => {
          const description = String(it.description || "").trim();
          const hsnSac = String(it.hsnSac || "").trim();
          return !description || !hsnSac || Number(it.quantity || 0) <= 0 || Number(it.rate || 0) <= 0;
        });
        if (invalid) {
          throw new Error("All invoice items must have description, HSN/SAC, quantity, and rate.");
        }
        if (hasMoreThanTwoDecimals(items)) {
          toast.push(PRECISION_ERROR_MESSAGE, "error");
          setSaving(false);
          return;
        }
      }
      const invoiceNumber = withSPrefix(String(form.invoiceNumber || ""));
      if (!getSuffix(invoiceNumber)) {
        throw new Error("Invoice number is required.");
      }
      if (!S_PREFIX_DOC_REGEX.test(invoiceNumber)) {
        throw new Error("Invoice number must start with S- and follow format S-2026-001");
      }
      const payload = {
        invoiceNumber,
        invoiceDate: form.invoiceDate,
        billingMonth: form.billingMonth || null,
        poId: form.poId, // Added for internal tracking corrections
        customPoNumber: form.customPoNumber || null,
        employeeId: form.employeeId,
        taxType: form.taxType,
        items: isTravel ? undefined : items,
        creditNoteApplications: filteredCreditNotes
          .filter((note) => creditNoteSelections[note.id]?.selected)
          .map((note) => ({
            creditNoteId: note.id,
            applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0),
          }))
          .filter((app) => app.applyTaxable > 0),
        debitNoteApplications: filteredDebitNotes
          .filter((note) => debitNoteSelections[note.id]?.selected)
          .map((note) => ({
            debitNoteId: note.id,
            applyTaxable: Number(debitNoteSelections[note.id]?.applyTaxable || 0),
          }))
          .filter((app) => app.applyTaxable > 0),
      };
      await apiFetch(`/invoices/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      await load();
      setDirty(false);
      toast.push("Draft updated.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to update invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  const formPoId = form?.poId || "";
  const formEmployeeId = form?.employeeId || "";
  const formCgst = Number(form?.cgst || 0);
  const formSgst = Number(form?.sgst || 0);
  const formIgst = Number(form?.igst || 0);
  const formSubtotal = Number(form?.subtotal || 0);

  const employeeOptions: AutocompleteOption[] = employees
    .filter((e) => (e.isActive || e.id === formEmployeeId) && poEmployeeIds.includes(e.id))
    .map((e) => ({
      id: e.id,
      label: e.name,
      subLabel: e.employeeId ? `ID: ${e.employeeId}` : undefined,
    }));

  const filteredCreditNotes = creditNotes.filter(
    (note) => note.poId === formPoId && (note.status === "ISSUED" || !!creditNoteSelections[note.id]?.selected)
  );
  const filteredDebitNotes = debitNotes.filter(
    (note) => note.poId === formPoId && (note.status === "ISSUED" || !!debitNoteSelections[note.id]?.selected)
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
  const adjustedGst = Math.max(0, Number((formCgst + formSgst + formIgst - creditGstApplied + debitGstApplied).toFixed(2)));
  const adjustedTotal = Number((formSubtotal + adjustedGst).toFixed(2));

  if (loading || !invoice || !form) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  const isEditable = invoice.status === "DRAFT" && !invoice.irnRecord;
  const billingMonthParts = splitBillingMonth(form.billingMonth);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <div>
              <h2 className="section-title">{withSPrefix(invoice.invoiceNumber || "")}</h2>
              <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
                Purchase Order: {invoice.purchaseOrder?.poNumber || "-"}
              </div>
            </div>
            <span className={statusBadge(invoice.status)}>{invoice.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-textMuted font-medium">PO Number</label>
              <div className="mt-2 text-sm">
                <Autocomplete
                  options={pos.map(p => ({
                    id: p.poNumber,
                    label: poLabel(p),
                    subLabel: p.totalAmount ? `Total: ${formatCurrency(p.totalAmount)}` : undefined
                  }))}
                  value={form.customPoNumber || ""}
                  onChange={(val) => {
                    const selectedPo = pos.find((p) => p.poNumber === val);
                    setForm({
                      ...form,
                      poId: selectedPo?.id || val, // Removed isEditable guard
                      customPoNumber: val
                    });
                    setDirty(true);
                  }}
                  onInputChange={(val) => {
                    setForm({ ...form, customPoNumber: val });
                    setDirty(true);
                  }}
                  placeholder="Search and select PO number..."
                  freeText
                />
              </div>
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Number</label>
              <div className="mt-2 flex items-center gap-0">
                <span className="input inline-flex h-10 min-w-[2.25rem] px-2 items-center justify-center rounded-r-none border-r-0 font-semibold">{DOC_PREFIX}</span>
                <input
                  className="input rounded-l-none"
                  placeholder="e.g., 2026-001"
                  value={getSuffix(form.invoiceNumber || "")}
                  disabled={Boolean(invoice?.status === "CANCELLED")} // Allow editing except for cancelled
                  onChange={(e) => {
                    setForm({ ...form, invoiceNumber: withSPrefix(e.target.value) });
                    setDirty(true);
                  }}
                />
              </div>
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Date</label>
              <DateInput
                placeholder="e.g., 11-FEB-2026"
                value={form.invoiceDate || ""}
                onChange={(val: string) => {
                  setForm({ ...form, invoiceDate: val });
                  setDirty(true);
                }}
                disabled={Boolean(invoice?.status === "CANCELLED")} // Allow editing except for cancelled
                error={false} // Add error handling if needed, currently not in original code
              />
            </div>
            <div>
              <label className="text-sm text-textMuted">Billing Month</label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <select
                  className="input"
                  title="Select Billing Month"
                  value={billingMonthParts.month}
                  disabled={Boolean(invoice?.status === "CANCELLED")}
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
                  title="Select Billing Year"
                  value={billingMonthParts.year}
                  disabled={Boolean(invoice?.status === "CANCELLED") || !billingMonthParts.month}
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
            </div>
            <div>
              <label className="text-sm text-textMuted">Employee</label>
              <div className="mt-2">
                <Autocomplete
                  options={employeeOptions}
                  value={form.employeeId || ""}
                  disabled={Boolean(invoice?.status === "CANCELLED")}
                  onChange={(val) => {
                    setForm({ ...form, employeeId: val });
                    setDirty(true);
                  }}
                  placeholder="Search and select employee..."
                />
              </div>
            </div>
            <div>
              <label className="text-sm text-textMuted">Tax Type</label>
              <select
                className="input mt-2"
                title="Select Tax Type"
                value={form.taxType || "CGST_SGST"}
                disabled={!isEditable}
                onChange={(e) => {
                  const taxType = e.target.value;
                  const nextItems = applyRatesForTaxType(form.items || [], taxType);
                  recalcInvoice(nextItems, taxType);
                  setDirty(true);
                }}
              >
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
              </select>
            </div>

          </div>

          {isTravel ? (
            <TravelItemsTable
              invoiceId={id}
              items={invoice.travelItems || []}
              canEdit={isEditable}
              onRefresh={load}
            />
          ) : (
            <div className="mt-6">
              <div className="section-header">
                <h3 className="section-title text-sm">Invoice Items</h3>
                <button className="btn-action btn-action-create h-8 px-3" onClick={addItem} disabled={!isEditable} type="button">
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </button>
              </div>
              <div className="table-wrap mt-3">
                <table className="table">
                  <colgroup>
                    <col style={{ width: "13rem" }} />
                    <col style={{ width: "20rem" }} />
                    <col style={{ width: "7rem" }} />
                    <col style={{ width: "6.5rem" }} />
                    <col style={{ width: "6.5rem" }} />
                    <col style={{ width: "8.5rem" }} />
                    <col style={{ width: "9rem" }} />
                    <col style={{ width: "4rem" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Description</th>
                      <th>HSN/SAC</th>
                      <th className="text-right">Qty</th>
                      <th>Unit</th>
                      <th className="text-right">Rate</th>
                      <th className="text-right">Amount</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(form.items || []).map((i: any, idx: number) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="input h-9 text-sm"
                            value={i.serviceId || ""}
                            disabled={!isEditable}
                            onChange={(e) => applyServiceSelection(idx, e.target.value)}
                          >
                            <option value="">Select service</option>
                            {services.map((s: any) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            className="input h-9 text-sm"
                            placeholder="e.g., Consulting services"
                            value={i.description || ""}
                            disabled={!isEditable}
                            onChange={(e) => updateItem(idx, { description: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input h-9 text-center text-sm"
                            placeholder="998313"
                            value={i.hsnSac || ""}
                            disabled={!isEditable}
                            onChange={(e) => updateItem(idx, { hsnSac: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input h-9 text-right text-sm"
                            type="number"
                            step="0.01"
                            placeholder="0.0"
                            value={i.quantity ?? ""}
                            disabled={!isEditable}
                            onChange={(e) => updateItem(idx, { quantity: e.target.value === "" ? undefined : Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            className="input h-9 text-sm"
                            value={i.unit || "NOS"}
                            disabled
                          />
                        </td>
                        <td>
                          <input
                            className="input h-9 text-right text-sm font-medium"
                            type="number"
                            step="0.01"
                            placeholder="0.0"
                            value={i.rate === 0 || i.rate == null ? "" : i.rate}
                            disabled={!isEditable}
                            onChange={(e) => updateItem(idx, { rate: e.target.value === "" ? undefined : Number(e.target.value) })}
                          />
                        </td>
                        <td className="text-right font-bold text-textPrimary">
                          {formatCurrency(i.taxableAmount ?? i.amount ?? 0)}
                        </td>
                        <td className="text-center">
                          <IconButton
                            icon={<Trash2 className="h-4 w-4" />}
                            tooltip="Delete"
                            onClick={() => removeItem(idx)}
                            disabled={!isEditable}
                            ariaLabel="Delete"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-50/50">
                      <td colSpan={6} className="text-right font-bold text-gray-900 border-t border-border">Gross Total</td>
                      <td className="text-right font-bold text-red-600 border-t border-border">
                        {formatCurrency(isTravel ? invoice.subtotal || 0 : form.subtotal || 0)}
                      </td>
                      <td className="border-t border-border" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end mt-4">
            <div className="section-card w-full max-w-md space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-textMuted">Total Taxable Value</span>
                <span>{formatCurrency(isTravel ? invoice.subtotal || 0 : form.subtotal || 0)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-textMuted">Total CGST</span>
                <span>{formatCurrency(isTravel ? invoice.cgst || 0 : form.cgst || 0)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-textMuted">Total SGST</span>
                <span>{formatCurrency(isTravel ? invoice.sgst || 0 : form.sgst || 0)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-textMuted">Total Tax (CGST + SGST)</span>
                <span>
                  {formatCurrency(Number(isTravel ? invoice.cgst || 0 : form.cgst || 0) + Number(isTravel ? invoice.sgst || 0 : form.sgst || 0))}
                </span>
              </div>
              <div className="border-t border-border pt-2 flex items-center justify-between text-base font-semibold">
                <span>Grand Total</span>
                <span>{formatRoundedTotalCurrency(isTravel ? (invoice.total || 0) : (form.total || 0))}</span>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="form-section-title">Apply Credit / Debit Notes</div>
            <div className="mt-2 mb-3 flex items-center gap-6 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="apply-notes-invoice-edit"
                  checked={showNoteDetails}
                  onChange={() => setShowNoteDetails(true)}
                />
                <span>Yes</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="apply-notes-invoice-edit"
                  checked={!showNoteDetails}
                  onChange={() => {
                    setShowNoteDetails(false);
                    if (!isEditable) return;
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
                <div className="text-sm text-textMuted mb-2">
                  Apply note taxable amounts. Credit notes reduce payable, debit notes increase payable.
                </div>
                <div className="text-sm text-textMuted mb-2">
                  Estimated GST after notes: {formatCurrency(adjustedGst)} | Estimated Total: {formatRoundedTotalCurrency(adjustedTotal)}
                </div>
                {isEditable ? (
                  <div className="space-y-4">
                    <div>
                      <div className="text-sm font-medium mb-2">Credit Notes</div>
                      {filteredCreditNotes.length === 0 && <div className="text-sm text-textMuted">No issued credit notes for this PO.</div>}
                      {filteredCreditNotes.length > 0 && (
                        <div className="space-y-2">
                          {filteredCreditNotes.map((note) => {
                            const selection = creditNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                            const { remainingTaxable } = remainingBalances(note);
                            return (
                              <div key={note.id} className="flex items-center gap-3 border border-border rounded p-2">
                                <input
                                  type="checkbox"
                                  checked={selection.selected}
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
                                  max={remainingTaxable}
                                  value={selection.applyTaxable || ""}
                                  disabled={!selection.selected}
                                  onChange={(e) => {
                                    const nextValue = e.target.value === "" ? 0 : Math.min(Number(e.target.value), remainingTaxable);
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
                            const { remainingTaxable } = remainingBalances(note);
                            return (
                              <div key={note.id} className="flex items-center gap-3 border border-border rounded p-2">
                                <input
                                  type="checkbox"
                                  checked={selection.selected}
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
                                  max={remainingTaxable}
                                  value={selection.applyTaxable || ""}
                                  disabled={!selection.selected}
                                  onChange={(e) => {
                                    const nextValue = e.target.value === "" ? 0 : Math.min(Number(e.target.value), remainingTaxable);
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
                  </div>
                ) : (
                  <div className="text-sm text-textMuted">Note application can be changed only in draft mode.</div>
                )}
              </>
            )}
          </div>


          <div className="table-actions flex-wrap">
            <button className="btn-black" type="button" onClick={() => router.push("/invoices")}>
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
            {isEditable && (
              <button className="btn-action btn-action-delete" type="button" onClick={onDelete}>
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
            {invoice?.status !== "CANCELLED" && (
              <button className="btn-action btn-action-save" type="button" onClick={onSaveDraft} disabled={saving}>
                <Save className="h-4 w-4" />
                {isEditable ? "Save" : "Update Metadata"}
              </button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}


