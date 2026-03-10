"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { formatCurrency, formatRoundedTotalCurrency } from "../../../lib/formatCurrency";
import { calculateInvoiceTotals, DEFAULT_GST_RATES, TaxCalculationMode } from "../../../lib/gstCalculator";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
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

function isTravelItem(item: any) {
  const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
  return text.includes("travel");
}

function hasNonTravelItems(po: any) {
  if (!po) return false;
  const items = po.items || [];
  return items.some((item: any) => !isTravelItem(item));
}

function parseDecimalInput(value: string): number | undefined {
  if (value === "") return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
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

function CreateInvoicePage() {
  const [pos, setPos] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [debitNotes, setDebitNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [debitNoteSelections, setDebitNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [showNoteDetails, setShowNoteDetails] = useState(false);
  const createEmptyItem = () => ({ description: "", quantity: 1, rate: undefined, hsnSac: "", unit: "NOS", serviceId: "" });
  const [form, setForm] = useState<any>({ items: [createEmptyItem()], taxType: "CGST_SGST", invoiceNumber: "", billingMonth: "", customPoNumber: "" });
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ taxCalculationMode: "TAX_EXCLUSIVE" });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [poItems, setPoItems] = useState<any[]>([]);
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const initPoRef = useRef(false);
  const selectedEmployee = employees.find((e) => e.id === form.employeeId);
  const billingMonthParts = splitBillingMonth(form.billingMonth);
  const billingYearOptions = buildYearOptions();

  const poLabel = (po: any) => {
    const project = (po.projectName || (po.poTitles && po.poTitles[0]) || "").trim();
    const employees = (po.employees || [])
      .map((pe: any) => pe.employee?.name)
      .filter(Boolean)
      .join(", ");
    const amendLabel = po.amendmentNumber && Number(po.amendmentNumber) > 0 ? `Amendment ${po.amendmentNumber}` : "Original";
    const parts = [po.poNumber, amendLabel];
    if (project) parts.push(project);
    if (employees) parts.push(employees);
    return parts.join(" - ");
  };

  function getMappedEmployeeIds(po: any): Set<string> {
    return new Set(
      (po?.employees || [])
        .map((pe: any) => pe.employeeId || pe.employee?.id)
        .filter(Boolean)
    );
  }

  async function load() {
    setLoading(true);
    const [poData, serviceData] = await Promise.all([
      apiFetch<any[]>("/purchase-orders"),
      apiFetch<any[]>("/services").catch(() => []),
    ]);
    const mapped = (poData || [])
      .filter((po) => hasNonTravelItems(po))
      .map((po) => {
        const invoicedAmount = (po.invoices || [])
          .filter((inv: any) => inv.irnStatus !== "CANCELLED")
          .reduce((sum: number, inv: any) => sum + Number(inv.subtotal || 0), 0);
        const poAmount = Number(po.totalAmount || 0);
        const remainingAmount = Math.max(0, poAmount - invoicedAmount);
        return { ...po, remainingAmount };
      });
    setPos(mapped);
    setServices((serviceData || []).filter((s: any) => !String(s?.name || "").toLowerCase().includes("travel")));
    const emp = await apiFetch<any[]>("/employees");
    setEmployees(emp);
    const noteData = await apiFetch<any[]>("/credit-notes?status=ISSUED");
    const debitData = await apiFetch<any[]>("/debit-notes?status=ISSUED");
    setCreditNotes(noteData);
    setDebitNotes(debitData || []);
    setCreditNoteSelections((prev) => {
      const next: Record<string, { selected: boolean; applyTaxable: number }> = { ...prev };
      noteData.forEach((note) => {
        if (!next[note.id]) {
          next[note.id] = { selected: false, applyTaxable: 0 };
        }
      });
      return next;
    });
    setDebitNoteSelections((prev) => {
      const next: Record<string, { selected: boolean; applyTaxable: number }> = { ...prev };
      (debitData || []).forEach((note) => {
        if (!next[note.id]) {
          next[note.id] = { selected: false, applyTaxable: 0 };
        }
      });
      return next;
    });
    setLoading(false);
  }

  useEffect(() => {
    load();
    apiFetch<any>("/invoice-settings")
      .then((data) => setInvoiceSettings(data || { taxCalculationMode: "TAX_EXCLUSIVE" }))
      .catch(() => setInvoiceSettings({ taxCalculationMode: "TAX_EXCLUSIVE" }));
  }, []);

  useEffect(() => {
    if (initPoRef.current) return;
    const poId = searchParams.get("poId");
    if (!poId) return;
    initPoRef.current = true;
    onPoChange(poId);
  }, [searchParams]);

  useEffect(() => {
    if ((form.items || []).length > 0) {
      recalcInvoice(form.items || [], form.taxType || "CGST_SGST");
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
      fromPo: nextItems[idx]?.fromPo,
      gstRate: nextItems[idx]?.gstRate,
      serviceId: nextItems[idx]?.serviceId || "",
      quantityInput: nextItems[idx]?.quantityInput,
      rateInput: nextItems[idx]?.rateInput,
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

  async function onPoChange(poId: string) {
    setForm((prev: any) => ({ ...prev, poId }));
    if (!poId) {
      setPoItems([]);
      setForm((prev: any) => ({ ...prev, employeeId: "" }));
      const emptyItem = createEmptyItem();
      recalcInvoice([emptyItem], form.taxType || "CGST_SGST");
      return;
    }
    const po = await apiFetch<any>(`/purchase-orders/${poId}`);
    const mappedEmployeeIds = getMappedEmployeeIds(po);
    setForm((prev: any) => ({
      ...prev,
      poId,
      employeeId: mappedEmployeeIds.has(prev.employeeId) ? prev.employeeId : "",
      customPoNumber: po.poNumber,
    }));
    const items = (po?.items || []).filter((item: any) => !isTravelItem(item));
    const mapped = applyRatesForTaxType(
      items.map((i: any) => ({
        serviceId: i.serviceId || "",
        description: i.description || i.service?.name || "",
        hsnSac: i.hsnSac || i.service?.hsnSac || "",
        quantity: Number(i.quantity || 0),
        unit: "NOS",
        rate: Number(i.unitPrice || 0),
        gstRate: Number(i.gstRate || 0),
        fromPo: true,
      })),
      form.taxType || "CGST_SGST"
    );
    setPoItems(items || []);
    recalcInvoice(mapped, form.taxType || "CGST_SGST");
  }

  function addItem() {
    if (form.poId) return;
    const defaults = resolveDefaults(form.taxType || "CGST_SGST");
    const nextItem = {
      ...createEmptyItem(),
      cgstRate: defaults.cgst,
      sgstRate: defaults.sgst,
      igstRate: defaults.igst,
    };
    const nextItems = [...(form.items || []), nextItem];
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
  }

  function updateItem(index: number, patch: Partial<any>) {
    const nextItems = (form.items || []).map((i: any, idx: number) => (idx === index ? { ...i, ...patch } : i));
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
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

  function removeItem(index: number) {
    if ((form.items || []).length <= 1) {
      toast.push("Cannot delete the last item. Invoice must have at least one item", "error");
      return;
    }
    const nextItems = (form.items || []).filter((_: any, idx: number) => idx !== index);
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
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

  function remainingDebitBalances(note: any) {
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

  async function onCreate() {
    setMessage(null);
    setFieldErrors({});
    try {
      const invoiceNumber = withSPrefix(String(form.invoiceNumber || ""));
      if (!getSuffix(invoiceNumber)) {
        throw new Error("Invoice number is required.");
      }
      if (!S_PREFIX_DOC_REGEX.test(invoiceNumber)) {
        throw new Error("Invoice number must start with S- and follow format S-2026-001");
      }
      const items = form.items || [];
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
      if (selectedEmployee && !selectedEmployee.isActive) {
        throw new Error("Selected employee is disabled. Activate the employee to create an invoice.");
      }
      if (hasMoreThanTwoDecimals(form.items)) {
        toast.push(PRECISION_ERROR_MESSAGE, "error");
        return;
      }
      setSaving(true);
      for (const note of filteredCreditNotes) {
        const selection = creditNoteSelections[note.id];
        if (!selection?.selected) continue;
        const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingBalances(note);
        const applyTaxable = Number(selection.applyTaxable || 0);
        if (applyTaxable > remainingTaxable) {
          throw new Error("Applied taxable amount exceeds remaining credit note balance.");
        }
        const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
        const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
        const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
        const appliedCgst = applyTaxable * cgstRate;
        const appliedSgst = applyTaxable * sgstRate;
        const appliedIgst = applyTaxable * igstRate;
        if (appliedCgst > remainingCgst || appliedSgst > remainingSgst || appliedIgst > remainingIgst) {
          throw new Error("Applied GST exceeds remaining credit note GST.");
        }
      }
      for (const note of filteredDebitNotes) {
        const selection = debitNoteSelections[note.id];
        if (!selection?.selected) continue;
        const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingDebitBalances(note);
        const applyTaxable = Number(selection.applyTaxable || 0);
        if (applyTaxable > remainingTaxable) {
          throw new Error("Applied taxable amount exceeds remaining debit note balance.");
        }
        const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
        const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
        const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
        const appliedCgst = applyTaxable * cgstRate;
        const appliedSgst = applyTaxable * sgstRate;
        const appliedIgst = applyTaxable * igstRate;
        if (appliedCgst > remainingCgst || appliedSgst > remainingSgst || appliedIgst > remainingIgst) {
          throw new Error("Applied GST exceeds remaining debit note GST.");
        }
      }
      const totalGst = Number(form.cgst || 0) + Number(form.sgst || 0) + Number(form.igst || 0);
      const totalAppliedCreditGst = filteredCreditNotes.reduce((sum, note) => {
        const selection = creditNoteSelections[note.id];
        if (!selection?.selected) return sum;
        const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
        const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
        const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
        const appliedTaxable = Number(selection.applyTaxable || 0);
        return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
      }, 0);
      const totalAppliedDebitGst = filteredDebitNotes.reduce((sum, note) => {
        const selection = debitNoteSelections[note.id];
        if (!selection?.selected) return sum;
        const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
        const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
        const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
        const appliedTaxable = Number(selection.applyTaxable || 0);
        return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
      }, 0);
      if (totalAppliedCreditGst > totalGst + totalAppliedDebitGst) {
        throw new Error("Applied credit note GST exceeds invoice GST.");
      }
      const applications = filteredCreditNotes
        .filter((note) => creditNoteSelections[note.id]?.selected)
        .map((note) => ({
          creditNoteId: note.id,
          applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0),
        }))
        .filter((app) => app.applyTaxable > 0);
      const debitApplications = filteredDebitNotes
        .filter((note) => debitNoteSelections[note.id]?.selected)
        .map((note) => ({
          debitNoteId: note.id,
          applyTaxable: Number(debitNoteSelections[note.id]?.applyTaxable || 0),
        }))
        .filter((app) => app.applyTaxable > 0);

      await apiFetch("/invoices", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          billingMonth: form.billingMonth || null,
          invoiceNumber,
          customPoNumber: form.customPoNumber || null,
          creditNoteApplications: applications,
          debitNoteApplications: debitApplications,
        }),
      });
      toast.push("Invoice created successfully.", "success");
      router.push("/invoices");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  const filteredCreditNotes = creditNotes.filter((note) => !form.poId || note.poId === form.poId);
  const filteredDebitNotes = debitNotes.filter((note) => !form.poId || note.poId === form.poId);

  const totalAppliedCreditGst = filteredCreditNotes.reduce((sum, note) => {
    const selection = creditNoteSelections[note.id];
    if (!selection?.selected) return sum;
    const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
    const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
    const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
    const appliedTaxable = Number(selection.applyTaxable || 0);
    return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
  }, 0);
  const totalAppliedDebitGst = filteredDebitNotes.reduce((sum, note) => {
    const selection = debitNoteSelections[note.id];
    if (!selection?.selected) return sum;
    const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
    const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
    const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
    const appliedTaxable = Number(selection.applyTaxable || 0);
    return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
  }, 0);
  const totalGst = Number(form.cgst || 0) + Number(form.sgst || 0) + Number(form.igst || 0);
  const finalGst = Math.max(0, Number((totalGst - totalAppliedCreditGst + totalAppliedDebitGst).toFixed(2)));
  const netPayable = Math.max(0, Number((Number(form.subtotal || 0) + finalGst).toFixed(2)));
  const hasCreditAdjustments = filteredCreditNotes.some((note) => creditNoteSelections[note.id]?.selected && Number(creditNoteSelections[note.id]?.applyTaxable || 0) > 0);
  const hasDebitAdjustments = filteredDebitNotes.some((note) => debitNoteSelections[note.id]?.selected && Number(debitNoteSelections[note.id]?.applyTaxable || 0) > 0);

  const poOptions: AutocompleteOption[] = pos.map((p) => {
    const isSuperseded = Boolean(p.supersededByPoId);
    const isFullyInvoiced = Number(p.remainingAmount || 0) <= 0;
    const suffixParts = [];
    if (isSuperseded) suffixParts.push("Superseded");
    if (isFullyInvoiced) suffixParts.push("Fully Invoiced");
    const suffix = suffixParts.length > 0 ? ` (${suffixParts.join(", ")})` : "";

    return {
      id: p.id,
      label: `${poLabel(p)}${suffix}`,
      subLabel: `Remaining: ${formatCurrency(p.remainingAmount || 0)}`
    };
  });

  const poNumberSearchOptions: AutocompleteOption[] = pos.map((p) => ({
    id: p.poNumber,
    label: poLabel(p),
    subLabel: `PO Date: ${p.poDate ? p.poDate.slice(0, 10) : "-"}`
  }));

  const employeeOptions: AutocompleteOption[] = employees
    .filter((e) => {
      if (!form.poId) return false;
      const selectedPo = pos.find((p) => p.id === form.poId);
      if (!selectedPo) return false;
      const mappedEmployeeIds = getMappedEmployeeIds(selectedPo);
      return mappedEmployeeIds.has(e.id) && e.isActive;
    })
    .map((e) => ({
      id: e.id,
      label: e.name,
      subLabel: e.employeeId ? `ID: ${e.employeeId}` : undefined,
    }));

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
          <div className="section-title">Create Invoice</div>
          <div className="form-section-title">Invoice Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Purchase Order</label>
              <div className="mt-2">
                <Autocomplete
                  options={poOptions}
                  value={form.poId || ""}
                  onChange={(val) => onPoChange(val)}
                  placeholder="Search and select PO..."
                />
              </div>
              {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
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
              {selectedEmployee && !selectedEmployee.isActive && (
                <div className="form-error mt-1">This employee is disabled. Activate to create an invoice.</div>
              )}
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Number</label>
              <div className="mt-2 flex items-center gap-0">
                <span className="input inline-flex h-10 min-w-[2.25rem] px-2 items-center justify-center rounded-r-none border-r-0 font-semibold">{DOC_PREFIX}</span>
                <input
                  className="input rounded-l-none"
                  placeholder="e.g., 2026-001"
                  value={getSuffix(form.invoiceNumber || "")}
                  onChange={(e) => setForm({ ...form, invoiceNumber: withSPrefix(e.target.value) })}
                />
              </div>
              {fieldErrors.invoiceNumber && <div className="form-error mt-1">{fieldErrors.invoiceNumber}</div>}
              <div className="text-xs text-textMuted mt-1">Invoice number prefix is fixed as S-.</div>
            </div>
            <div>
              <label className="text-sm text-textMuted font-medium">PO Number</label>
              <div className="mt-2 text-sm">
                <Autocomplete
                  options={poNumberSearchOptions}
                  value={form.customPoNumber || ""}
                  onChange={(val) => setForm({ ...form, customPoNumber: val })}
                  onInputChange={(val) => setForm({ ...form, customPoNumber: val })}
                  placeholder="Search and select PO number..."
                  freeText
                />
              </div>
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Date</label>
              <DateInput
                placeholder="e.g., 11-FEB-2026"
                value={form.invoiceDate || ""}
                onChange={(val: string) => setForm({ ...form, invoiceDate: val })}
                error={!!fieldErrors.invoiceDate}
              />
              {fieldErrors.invoiceDate && <div className="form-error mt-1">{fieldErrors.invoiceDate}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Billing Month</label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <select
                  className="input"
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
              <label className="text-sm text-textMuted">Tax Type</label>
              <select
                className="input mt-2"
                value={form.taxType || "CGST_SGST"}
                onChange={(e) => {
                  const taxType = e.target.value;
                  const nextItems = applyRatesForTaxType(form.items || [], taxType);
                  recalcInvoice(nextItems, taxType);
                }}
              >
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
              </select>
              {fieldErrors.taxType && <div className="form-error mt-1">{fieldErrors.taxType}</div>}
            </div>
          </div>

          <div className="mt-6">
            <div className="form-section-title">Invoice Items</div>
            {form.poId && (
              <div className="mt-2">
                <div className="text-sm text-textMuted">Services in selected PO</div>
                {poItems.length === 0 ? (
                  <div className="text-sm text-textMuted mt-1">
                    This PO has only Travel items. Use the Travel Invoices page.
                  </div>
                ) : (
                  <div className="mt-2 text-sm text-textMuted">
                    {poItems.map((i: any, idx: number) => (
                      <div key={idx}>
                        {(i.description || "Service")} - Qty {i.quantity} @ {formatCurrency(i.rate || i.unitPrice || 0)} - HSN/SAC {i.hsnSac || "-"}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button className="btn-action btn-action-create mt-2 h-8 px-3" onClick={addItem} type="button" disabled={Boolean(form.poId)}>
              <Plus className="h-4 w-4" />
              Add Item
            </button>

            {(form.items || []).length > 0 && (
              <div className="mt-3 table-wrap">
                <table className="table table-fixed">
                  <colgroup>
                    <col style={{ width: "14rem" }} />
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
                      <th>Qty</th>
                      <th>Unit</th>
                      <th>Rate</th>
                      <th className="amount-cell">Amount</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(form.items || []).map((i: any, idx: number) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="input"
                            value={i.serviceId || ""}
                            disabled={Boolean(i.fromPo)}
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
                            className="input"
                            placeholder="e.g., Consulting services"
                            value={i.description || ""}
                            onChange={(e) => updateItem(idx, { description: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            placeholder="e.g., 998313"
                            value={i.hsnSac || ""}
                            readOnly={Boolean(i.fromPo)}
                            onChange={(e) => updateItem(idx, { hsnSac: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            step="0.01"
                            placeholder="0.0"
                            value={i.quantityInput ?? i.quantity ?? ""}
                            onChange={(e) =>
                              updateItem(idx, {
                                quantityInput: e.target.value,
                                quantity: parseDecimalInput(e.target.value),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            placeholder="e.g., NOS"
                            value={i.unit || "NOS"}
                            readOnly
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            step="0.01"
                            placeholder="0.0"
                            value={i.rateInput ?? (i.rate === 0 || i.rate == null ? "" : i.rate)}
                            onChange={(e) =>
                              updateItem(idx, {
                                rateInput: e.target.value,
                                rate: parseDecimalInput(e.target.value),
                              })
                            }
                          />
                        </td>
                        <td className="amount-cell">{formatCurrency(i.taxableAmount ?? i.amount ?? 0)}</td>
                        <td>
                          <IconButton
                            icon={<Trash2 className="h-4 w-4" />}
                            tooltip="Delete"
                            onClick={() => removeItem(idx)}
                            ariaLabel="Delete"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <div className="section-card w-full max-w-md space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total Taxable Value</span>
                  <span>{formatCurrency(form.subtotal || 0)}</span>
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
                {Number(form.igst || 0) > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-textMuted">Total IGST</span>
                    <span>{formatCurrency(form.igst || 0)}</span>
                  </div>
                )}
                <div className="border-t border-border pt-2 flex items-center justify-between text-base font-semibold">
                  <span>Grand Total</span>
                  <span>{formatRoundedTotalCurrency(form.total || 0)}</span>
                </div>
                {(hasCreditAdjustments || hasDebitAdjustments) && (
                  <>
                    <div className="border-t border-border pt-2 flex items-center justify-between text-sm">
                      <span className="text-textMuted">GST Payable (After Credit/Debit Notes)</span>
                      <span>{formatCurrency(finalGst)}</span>
                    </div>
                    <div className="flex items-center justify-between text-base font-semibold">
                      <span>Net Payable (After Note Adjustment)</span>
                      <span>{formatRoundedTotalCurrency(netPayable)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="form-section-title">Apply Credit / Debit Notes</div>
            <div className="mt-2 mb-3 flex items-center gap-6 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="apply-notes-invoice-create"
                  checked={showNoteDetails}
                  onChange={() => setShowNoteDetails(true)}
                />
                <span>Yes</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="apply-notes-invoice-create"
                  checked={!showNoteDetails}
                  onChange={() => {
                    setShowNoteDetails(false);
                    setCreditNoteSelections((prev) =>
                      Object.fromEntries(Object.keys(prev).map((id) => [id, { selected: false, applyTaxable: 0 }]))
                    );
                    setDebitNoteSelections((prev) =>
                      Object.fromEntries(Object.keys(prev).map((id) => [id, { selected: false, applyTaxable: 0 }]))
                    );
                  }}
                />
                <span>No</span>
              </label>
            </div>
            {showNoteDetails && (
              <>
                <div className="text-sm text-textMuted mb-2">
                  Select notes and apply taxable amount. Credit notes reduce payable, debit notes increase payable.
                </div>
                {filteredCreditNotes.length > 0 && (
                  <div className="text-sm text-textMuted mb-2">
                    Total Available Credit:{" "}
                    {formatCurrency(
                      filteredCreditNotes.reduce((sum, note) => {
                        const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingBalances(note);
                        return sum + remainingTaxable + remainingCgst + remainingSgst + remainingIgst;
                      }, 0)
                    )}
                  </div>
                )}
                {filteredCreditNotes.length === 0 && (
                  <div className="text-sm text-textMuted">No issued credit notes available for selected PO.</div>
                )}
                {filteredCreditNotes.length > 0 && (
                  <div className="space-y-3">
                    {filteredCreditNotes.map((note) => {
                      const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingBalances(note);
                      const selection = creditNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                      const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
                      const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
                      const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
                      const appliedTaxable = Number(selection.applyTaxable || 0);
                      const appliedCgst = appliedTaxable * cgstRate;
                      const appliedSgst = appliedTaxable * sgstRate;
                      const appliedIgst = appliedTaxable * igstRate;
                      const availableTotal = remainingTaxable + remainingCgst + remainingSgst + remainingIgst;
                      return (
                        <div key={note.id} className="flex items-center gap-4 border border-border rounded-md p-3">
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
                          <div className="flex-1">
                            <div className="text-sm font-semibold">{note.creditNoteNumber}</div>
                            <div className="text-xs text-textMuted">
                              Remaining Taxable: {formatCurrency(remainingTaxable)} | CGST: {formatCurrency(remainingCgst)} | SGST: {formatCurrency(remainingSgst)} | IGST: {formatCurrency(remainingIgst)}
                            </div>
                            <div className="text-xs text-textMuted">
                              Available Credit: {formatCurrency(availableTotal)}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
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
                                }}
                              />
                            <div className="text-xs text-textMuted">
                              CGST: {formatCurrency(appliedCgst)} | SGST: {formatCurrency(appliedSgst)} | IGST: {formatCurrency(appliedIgst)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="mt-4">
                  {filteredDebitNotes.length > 0 && (
                    <div className="text-sm text-textMuted mb-2">
                      Total Available Debit:{" "}
                      {formatCurrency(
                        filteredDebitNotes.reduce((sum, note) => {
                          const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingDebitBalances(note);
                          return sum + remainingTaxable + remainingCgst + remainingSgst + remainingIgst;
                        }, 0)
                      )}
                    </div>
                  )}
                  {filteredDebitNotes.length === 0 && (
                    <div className="text-sm text-textMuted">No issued debit notes available for selected PO.</div>
                  )}
                  {filteredDebitNotes.length > 0 && (
                    <div className="space-y-3">
                      {filteredDebitNotes.map((note) => {
                        const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingDebitBalances(note);
                        const selection = debitNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                        const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
                        const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
                        const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
                        const appliedTaxable = Number(selection.applyTaxable || 0);
                        const appliedCgst = appliedTaxable * cgstRate;
                        const appliedSgst = appliedTaxable * sgstRate;
                        const appliedIgst = appliedTaxable * igstRate;
                        const availableTotal = remainingTaxable + remainingCgst + remainingSgst + remainingIgst;
                        return (
                          <div key={note.id} className="flex items-center gap-4 border border-border rounded-md p-3">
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
                            <div className="flex-1">
                              <div className="text-sm font-semibold">{note.debitNoteNumber}</div>
                              <div className="text-xs text-textMuted">
                                Remaining Taxable: {formatCurrency(remainingTaxable)} | CGST: {formatCurrency(remainingCgst)} | SGST: {formatCurrency(remainingSgst)} | IGST: {formatCurrency(remainingIgst)}
                              </div>
                              <div className="text-xs text-textMuted">
                                Available Debit: {formatCurrency(availableTotal)}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-2">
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
                                }}
                              />
                              <div className="text-xs text-textMuted">
                                CGST: {formatCurrency(appliedCgst)} | SGST: {formatCurrency(appliedSgst)} | IGST: {formatCurrency(appliedIgst)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          {message && <div className="form-error mt-2">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-action btn-action-create" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Creating..." : "Create Invoice"}</span>
            </button>
            <button className="btn-black" type="button" onClick={() => { router.back(); }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function CreateInvoicePageWrapper() {
  return (
    <Suspense fallback={<div className="section-card">Loading...</div>}>
      <CreateInvoicePage />
    </Suspense>
  );
}


