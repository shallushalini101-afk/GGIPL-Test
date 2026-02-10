"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, FileText, Trash2, Eye, Download, Send } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { formatCurrency } from "../../lib/formatCurrency";
import { calculateInvoiceTotals, DEFAULT_GST_RATES, TaxCalculationMode } from "../../lib/gstCalculator";
import { IconButton } from "../../components/ui/IconButton";

function isTravelItem(item: any) {
  const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
  return text.includes("travel");
}

function hasNonTravelItems(po: any) {
  if (!po) return false;
  const items = po.items || [];
  return items.some((item: any) => !isTravelItem(item));
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const createEmptyItem = () => ({ description: "", quantity: 1, rate: 0, hsnSac: "", unit: "NOS" });
  const [form, setForm] = useState<any>({ items: [createEmptyItem()], taxType: "CGST_SGST", invoiceNumber: "" });
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ taxCalculationMode: "TAX_EXCLUSIVE" });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [poItems, setPoItems] = useState<any[]>([]);
  const toast = useToast();
  const searchParams = useSearchParams();
  const initPoRef = useRef(false);
  const poLabel = (po: any) => {
    const project = (po.projectName || (po.poTitles && po.poTitles[0]) || "").trim();
    const employees = (po.employees || [])
      .map((pe: any) => pe.employee?.name)
      .filter(Boolean)
      .join(", ");
    const parts = [po.poNumber];
    if (project) parts.push(project);
    if (employees) parts.push(employees);
    return parts.join(" - ");
  };

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/invoices");
    setInvoices(data);
    const poData = await apiFetch<any[]>("/purchase-orders");
    setPos((poData || []).filter((po) => hasNonTravelItems(po)));
    const emp = await apiFetch<any[]>("/employees");
    setEmployees(emp);
    const noteData = await apiFetch<any[]>("/credit-notes?status=ISSUED");
    setCreditNotes(noteData);
    setCreditNoteSelections((prev) => {
      const next: Record<string, { selected: boolean; applyTaxable: number }> = { ...prev };
      noteData.forEach((note) => {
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
      const emptyItem = createEmptyItem();
      recalcInvoice([emptyItem], form.taxType || "CGST_SGST");
      return;
    }
    const po = await apiFetch<any>(`/purchase-orders/${poId}`);
    const items = (po?.items || []).filter((item: any) => !isTravelItem(item));
    const mapped = applyRatesForTaxType(
      items.map((i: any) => ({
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

  function removeItem(index: number) {
    if ((form.items || []).length <= 1) {
      toast.push("Cannot delete the last item. Invoice must have at least one item", "error");
      return;
    }
    const nextItems = (form.items || []).filter((_: any, idx: number) => idx !== index);
    recalcInvoice(nextItems, form.taxType || "CGST_SGST");
  }

  async function onCreate(close: () => void) {
    setMessage(null);
    setFieldErrors({});
    try {
      setSaving(true);
      const invoiceNumber = String(form.invoiceNumber || "").trim().toUpperCase();
      if (!invoiceNumber) {
        throw new Error("Invoice number is required.");
      }
      if (!/^[A-Z0-9][A-Z0-9/-]{2,29}$/.test(invoiceNumber) || invoiceNumber.startsWith("0")) {
        throw new Error("Invoice number must be 3–30 characters and can contain A–Z, 0–9, /, -");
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
      for (const note of creditNotes) {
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
      const totalGst = Number(form.cgst || 0) + Number(form.sgst || 0) + Number(form.igst || 0);
      const totalAppliedGst = creditNotes.reduce((sum, note) => {
        const selection = creditNoteSelections[note.id];
        if (!selection?.selected) return sum;
        const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
        const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
        const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
        const appliedTaxable = Number(selection.applyTaxable || 0);
        return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
      }, 0);
      if (totalAppliedGst > totalGst) {
        throw new Error("Applied credit note GST exceeds invoice GST.");
      }
      const applications = creditNotes
        .filter((note) => creditNoteSelections[note.id]?.selected)
        .map((note) => ({
          creditNoteId: note.id,
          applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0),
        }))
        .filter((app) => app.applyTaxable > 0);

      await apiFetch("/invoices", { method: "POST", body: JSON.stringify({ ...form, invoiceNumber, creditNoteApplications: applications }) });
      setForm({ items: [createEmptyItem()], taxType: "CGST_SGST", invoiceNumber: "" });
      setPoItems([]);
      setCreditNoteSelections({});
      await load();
      toast.push("Invoice created successfully.", "success");
      close();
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

  function openPdf(id: string) {
    const token = getToken();
    const url = `${API_BASE_URL}/invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    window.location.href = `/invoices/${id}`;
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

  const totalAppliedGst = creditNotes.reduce((sum, note) => {
    const selection = creditNoteSelections[note.id];
    if (!selection?.selected) return sum;
    const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
    const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
    const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
    const appliedTaxable = Number(selection.applyTaxable || 0);
    return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
  }, 0);
  const totalGst = Number(form.cgst || 0) + Number(form.sgst || 0) + Number(form.igst || 0);
  const finalGst = Math.max(0, Number((totalGst - totalAppliedGst).toFixed(2)));
  const netPayable = Math.max(0, Number((Number(form.subtotal || 0) + finalGst).toFixed(2)));
  const hasCreditAdjustments = creditNotes.some((note) => creditNoteSelections[note.id]?.selected && Number(creditNoteSelections[note.id]?.applyTaxable || 0) > 0);

  async function onDelete(inv: any) {
    if (inv.status !== "DRAFT" || inv.irnRecord) {
      toast.push("Cannot delete invoice once IRN is issued or cancelled", "error");
      return;
    }
    if (!confirm("Delete this invoice?")) return;
    try {
      await apiFetch(`/invoices/${inv.id}`, { method: "DELETE" });
      toast.push("Invoice deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete invoice.", "error");
    }
  }

  async function onSubmitIrn(inv: any) {
    if (inv.status !== "DRAFT" || inv.irnRecord) {
      toast.push("Only draft invoices can be submitted", "error");
      return;
    }
    if (!confirm("Generate IRN for this invoice?")) return;
    try {
      await apiFetch(`/invoices/${inv.id}/submit`, { method: "POST" });
      toast.push("IRN submitted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to submit IRN.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <ExpandableCreatePanel title="Invoices">
          {(close) => (
            <>
              <div className="form-section-title">Create Invoice</div>
              <div className="form-grid">
                <div>
                  <label className="text-sm text-textMuted">Purchase Order</label>
                  <select className="input mt-2" value={form.poId || ""} onChange={(e) => onPoChange(e.target.value)}>
                    <option value="">Select PO</option>
                    {pos.map((p) => {
                      const isSuperseded = Boolean(p.supersededByPoId);
                      const suffix = isSuperseded ? " (Superseded)" : "";
                      return (
                        <option key={p.id} value={p.id}>
                          {poLabel(p)}{suffix}
                        </option>
                      );
                    })}
                  </select>
                  {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Employee</label>
                  <select className="input mt-2" value={form.employeeId || ""} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
                    <option value="">Select Employee</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                  {fieldErrors.employeeId && <div className="form-error mt-1">{fieldErrors.employeeId}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Invoice Number</label>
                  <input
                    className="input mt-2"
                    value={form.invoiceNumber || ""}
                    onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                  />
                  {fieldErrors.invoiceNumber && <div className="form-error mt-1">{fieldErrors.invoiceNumber}</div>}
                  <div className="text-xs text-textMuted mt-1">
                    Invoice number must be alphanumeric, can include /, -, uppercase only.
                  </div>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Invoice Date</label>
                  <input className="input mt-2" type="date" value={form.invoiceDate || ""} onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })} />
                  {fieldErrors.invoiceDate && <div className="form-error mt-1">{fieldErrors.invoiceDate}</div>}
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

                <button className="btn mt-2" onClick={addItem} type="button" disabled={Boolean(form.poId)}>Add Item</button>

                {(form.items || []).length > 0 && (
                  <div className="mt-3 table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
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
                              <input
                                className="input"
                                value={i.description || ""}
                                readOnly={Boolean(i.fromPo)}
                                onChange={(e) => updateItem(idx, { description: e.target.value })}
                              />
                            </td>
                            <td>
                              <input
                                className="input"
                                value={i.hsnSac || ""}
                                readOnly={Boolean(i.fromPo)}
                                onChange={(e) => updateItem(idx, { hsnSac: e.target.value })}
                              />
                            </td>
                            <td>
                              <input
                                className="input"
                                type="number"
                                value={i.quantity || 0}
                                onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                              />
                            </td>
                            <td>
                              <input
                                className="input"
                                value={i.unit || "NOS"}
                                readOnly={Boolean(i.fromPo)}
                                onChange={(e) => updateItem(idx, { unit: e.target.value })}
                              />
                            </td>
                            <td>
                              <input
                                className="input"
                                type="number"
                                value={i.rate || 0}
                                onChange={(e) => updateItem(idx, { rate: Number(e.target.value) })}
                              />
                            </td>
                            <td className="amount-cell">{formatCurrency(i.taxableAmount ?? i.amount ?? 0)}</td>
                            <td>
                              <button className="btn-ghost" type="button" onClick={() => removeItem(idx)}>Delete</button>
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
                    {Number(form.igst || 0) > 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-textMuted">Total IGST</span>
                        <span>{formatCurrency(form.igst || 0)}</span>
                      </div>
                    )}
                    <div className="border-t border-border pt-2 flex items-center justify-between text-base font-semibold">
                      <span>Grand Total</span>
                      <span>{formatCurrency(form.total || 0)}</span>
                    </div>
                    {hasCreditAdjustments && (
                      <>
                        <div className="border-t border-border pt-2 flex items-center justify-between text-sm">
                          <span className="text-textMuted">GST Payable (After Credit Notes)</span>
                          <span>{formatCurrency(finalGst)}</span>
                        </div>
                        <div className="flex items-center justify-between text-base font-semibold">
                          <span>Net Payable (After GST Adjustment)</span>
                          <span>{formatCurrency(netPayable)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

                <div className="mt-6">
                  <div className="form-section-title">Apply Credit Notes</div>
                  <div className="text-sm text-textMuted mb-2">
                    Select credit notes to reduce GST payable. Enter taxable amount to apply.
                  </div>
                  {creditNotes.length > 0 && (
                    <div className="text-sm text-textMuted mb-2">
                      Total Available Credit:{" "}
                      {formatCurrency(
                        creditNotes.reduce((sum, note) => {
                          const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingBalances(note);
                          return sum + remainingTaxable + remainingCgst + remainingSgst + remainingIgst;
                        }, 0)
                      )}
                    </div>
                  )}
                  {creditNotes.length === 0 && (
                    <div className="text-sm text-textMuted">No issued credit notes available.</div>
                  )}
                  {creditNotes.length > 0 && (
                    <div className="space-y-3">
                    {creditNotes.map((note) => {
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
                              min={0}
                              max={remainingTaxable}
                              value={selection.applyTaxable}
                              disabled={!selection.selected}
                              onChange={(e) => {
                                const nextValue = Math.min(Number(e.target.value || 0), remainingTaxable);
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
              </div>
              {message && <div className="form-error mt-2">{message}</div>}
              <div className="mt-4 flex gap-3">
                <button className="btn-icon" onClick={() => onCreate(close)} disabled={saving}>
                  {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
                  <span>{saving ? "Creating..." : "Create Invoice"}</span>
                </button>
                <button className="btn-ghost" type="button" onClick={close}>Cancel</button>
              </div>
            </>
          )}
        </ExpandableCreatePanel>

        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Invoice List
            </h2>
            <SearchInput className="max-w-sm" placeholder="Search invoices..." value={search} onChange={setSearch} />
            {loading && <LoadingSpinner />}
          </div>
          <DataTable
            columns={[
              {
                key: "invoice",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Invoice
                  </span>
                ),
                render: (inv) => (
                  <div className="space-y-1">
                    <button
                      className="text-primary underline"
                      type="button"
                      onClick={() => openDetails(inv.id)}
                    >
                      {highlight(inv.invoiceNumber, search)}
                    </button>
                  </div>
                ),
              },
              {
                key: "po",
                header: "PO",
                render: (inv) => (
                  inv.purchaseOrder?.id ? (
                    <button
                      className="text-primary underline"
                      type="button"
                      onClick={() => { window.location.href = `/purchase-orders/${inv.purchaseOrder.id}`; }}
                    >
                      {highlight(inv.purchaseOrder?.poNumber || "-", search)}
                    </button>
                  ) : (
                    highlight(inv.purchaseOrder?.poNumber || "-", search)
                  )
                ),
              },
              { key: "date", header: "Date", render: (inv) => inv.invoiceDate?.slice(0, 10) },
              {
                key: "status",
                header: "Status",
                render: (inv) => {
                  const status = inv.status || "-";
                  const cls =
                    status === "IRN_GENERATED"
                      ? "badge badge-success"
                      : status === "SUBMITTED"
                      ? "badge badge-warning"
                      : status === "CANCELLED"
                      ? "badge badge-danger"
                      : "badge badge-muted";
                  return <span className={cls}>{status}</span>;
                },
              },
              {
                key: "creditNotes",
                header: "Credit Notes",
                render: (inv) =>
                  inv.creditNotes && inv.creditNotes.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {inv.creditNotes.map((c: any) => (
                        <button
                          key={c.id || c.creditNoteNumber}
                          className="text-primary underline"
                          type="button"
                          onClick={() => { window.location.href = `/credit-notes/${c.id}`; }}
                        >
                          {c.creditNoteNumber}
                        </button>
                      ))}
                    </div>
                  ) : (
                    "-"
                  ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (inv) => {
                  const canDelete = inv.status === "DRAFT" && !inv.irnRecord;
                  const canSubmitIrn = inv.status === "DRAFT" && !inv.irnRecord;
                  return (
                    <div className="table-actions">
                      <IconButton
                        icon={<Eye className="h-4 w-4" />}
                        tooltip="Details"
                        onClick={() => openDetails(inv.id)}
                        ariaLabel="Details"
                      />
                      <IconButton
                        icon={<Send className="h-4 w-4" />}
                        tooltip={canSubmitIrn ? "Generate IRN" : "Only draft invoices can be submitted"}
                        onClick={() => onSubmitIrn(inv)}
                        disabled={!canSubmitIrn}
                        ariaLabel="Generate IRN"
                      />
                      <IconButton
                        icon={<Download className="h-4 w-4" />}
                        tooltip={inv.status === "CANCELLED" ? "Cancelled invoices cannot be downloaded" : "Download PDF"}
                        onClick={() => openPdf(inv.id)}
                        disabled={inv.status === "CANCELLED"}
                        ariaLabel="Download PDF"
                      />
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Delete"
                        onClick={() => onDelete(inv)}
                        disabled={!canDelete}
                        ariaLabel="Delete"
                      />
                    </div>
                  );
                },
              },
            ]}
            data={invoices.filter((inv) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [
                inv.invoiceNumber,
                inv.purchaseOrder?.poNumber || "",
                inv.status || "",
              ].some((v: string) => v.toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
