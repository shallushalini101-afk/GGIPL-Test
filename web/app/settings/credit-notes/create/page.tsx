"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { PageShell } from "../../../../components/PageShell";
import { apiFetch } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { useToast } from "../../../../components/ToastProvider";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { Autocomplete } from "../../../../components/ui/Autocomplete";
import { Info, ArrowLeft } from "lucide-react";

const DOC_PREFIX = "CN-";

export default function CreateCreditNotePage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [form, setForm] = useState<any>({
    baseAmount: 0,
    gstType: "CGST_SGST",
    gstRate: 18,
    reason: "Sales Return",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    Promise.all([
      apiFetch<any[]>("/invoices"),
      apiFetch<any[]>("/purchase-orders")
    ]).then(([invs, posData]) => {
      setInvoices(invs);
      setPos(posData);
    });
  }, []);

  function computeTotals(baseAmount: number, gstType: string, gstRate: number) {
    const taxable = Number(baseAmount || 0);
    if (gstType === "IGST") {
      const igst = Number(((taxable * gstRate) / 100).toFixed(2));
      return { taxable, cgst: 0, sgst: 0, igst, total: Number((taxable + igst).toFixed(2)) };
    }
    const half = Number(gstRate || 0) / 2;
    const cgst = Number(((taxable * half) / 100).toFixed(2));
    const sgst = Number(((taxable * half) / 100).toFixed(2));
    return { taxable, cgst, sgst, igst: 0, total: Number((taxable + cgst + sgst).toFixed(2)) };
  }

  function onInvoiceChange(id: string) {
    const invoice = invoices.find((inv) => inv.id === id) || null;
    setSelectedInvoice(invoice);
    const poNumber = invoice?.purchaseOrder?.poNumber || "";
    const poDate = invoice?.purchaseOrder?.poDate?.slice(0, 10) || "";
    const invoiceDate = invoice?.invoiceDate?.slice(0, 10) || "";
    const subtotal = Number(invoice?.subtotal || 0);
    const igst = Number(invoice?.igst || 0);
    const cgst = Number(invoice?.cgst || 0);
    const sgst = Number(invoice?.sgst || 0);
    const gstType = igst > 0 ? "IGST" : "CGST_SGST";
    const gstRate = subtotal > 0 ? Number((((igst || 0) + (cgst || 0) + (sgst || 0)) / subtotal) * 100) : 0;
    setForm((prev: any) => ({
      ...prev,
      invoiceId: id,
      poNumber: poNumber || prev.poNumber,
      poDate,
      creditNoteDate: invoiceDate,
      gstType,
      gstRate: Number(gstRate.toFixed(2)),
    }));
  }

  const availableInvoices = invoices.filter((inv) => {
    if (!form.poId && !form.poNumber) return false;
    if (form.poId) {
       const selectedPo = pos.find(p => p.id === form.poId);
       if (inv.purchaseOrder?.id === form.poId || inv.poId === form.poId || (selectedPo && inv.purchaseOrder?.poNumber === selectedPo.poNumber)) {
          return inv.status !== "DRAFT" && inv.irnRecord;
       }
    }
    if (form.poNumber) {
       const invoicePo = String(inv.purchaseOrder?.poNumber || "").trim().toUpperCase();
       const targetPo = String(form.poNumber).trim().toUpperCase();
       if (invoicePo === targetPo) {
          return inv.status !== "DRAFT" && inv.irnRecord;
       }
    }
    return false;
  });

  const poLabel = (po: any) => {
    const project = po.projectName || (po.poTitles || [])[0] || "";
    const employees = (po.employees || [])
      .map((pe: any) => pe.employee?.name || pe.employeeId)
      .filter(Boolean)
      .join(", ");
    const parts = [po.poNumber, project, employees].filter(Boolean);
    return parts.join(" - ");
  };

  const poOptions = pos.map((po) => ({ id: po.poNumber, label: poLabel(po) }));
  const invoiceOptions = availableInvoices.map((inv) => ({
    id: inv.id,
    label: `${inv.invoiceNumber}${inv.employee?.name ? ` - ${inv.employee.name}` : ""}`,
  }));

  const totals = computeTotals(Number(form.baseAmount || 0), form.gstType || "CGST_SGST", Number(form.gstRate || 0));
  const usedTaxable = (selectedInvoice?.creditNotes || [])
    .filter((n: any) => n.status !== "CANCELLED")
    .reduce((sum: number, n: any) => sum + Number(n.taxableAmount || 0), 0);
  const remainingTaxable = selectedInvoice ? Math.max(0, Number(selectedInvoice.subtotal || 0) - usedTaxable) : null;
  const exceedsRemaining = remainingTaxable != null && Number(form.baseAmount || 0) > remainingTaxable;

  async function onCreate() {
    try {
      setFieldErrors({});
      setSaving(true);
      const payload = {
        ...form,
        creditNoteNumber: form.creditNoteNumber ? (form.creditNoteNumber.toUpperCase().startsWith("CN-") ? form.creditNoteNumber : `CN-${form.creditNoteNumber}`) : undefined
      };
      const { poId, ...finalPayload } = payload || {};
      await apiFetch("/credit-notes", { method: "POST", body: JSON.stringify(finalPayload) });
      toast.push("Credit note created.", "success");
      router.push("/settings/credit-notes");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return;
      }
      toast.push(err.message || "Failed to create credit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageShell title="Create Credit Note">
        <div className="space-y-6">
          <div className="section-card">
            <div className="section-header border-b pb-4 mb-6">
               <h2 className="section-title">Manual Issuance</h2>
               <button className="btn-black" onClick={() => router.push("/settings/credit-notes")}>
                 <ArrowLeft className="h-4 w-4" />
                 Back to List
               </button>
            </div>

            <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-4 text-sm text-blue-900 flex items-start gap-3">
              <Info className="h-5 w-5 text-blue-600 mt-0.5" />
              <div>
                 <p className="font-bold">Compliance Tip</p>
                 <p className="mt-1 opacity-80">Credit Notes decrease tax liability. Ensure you select an issued invoice with a valid IRN record to maintain audit compliance.</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-textMuted font-medium">Purchase Order</label>
                <div className="mt-2 text-sm">
                  <Autocomplete
                    options={poOptions}
                    value={form.poNumber || ""}
                    onChange={(val) => {
                      const selectedPo = pos.find(p => p.poNumber === val);
                      setForm({ ...form, poId: selectedPo?.id, poNumber: val, invoiceId: "" });
                      setSelectedInvoice(null);
                    }}
                    onInputChange={(val) => {
                      setForm({ ...form, poNumber: val, invoiceId: "" });
                    }}
                    placeholder="Search PO or paste number..."
                    freeText
                  />
                </div>
                {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium">Reference Invoice</label>
                <div className="mt-2 text-sm">
                  <Autocomplete
                    options={invoiceOptions}
                    value={form.invoiceId || ""}
                    onChange={onInvoiceChange}
                    placeholder={form.poNumber ? "Select referenced invoice..." : "Select PO first"}
                    disabled={!form.poNumber}
                  />
                </div>
                {fieldErrors.invoiceId && <div className="form-error mt-1">{fieldErrors.invoiceId}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium" htmlFor="creditNoteNumber">Credit Note Number (Manual Suffix)</label>
                <div className="mt-2 flex items-center gap-0">
                  <span className="input inline-flex h-10 min-w-[3.5rem] px-2 items-center justify-center rounded-r-none border-r-0 font-bold bg-bgSubtle text-textMuted">{DOC_PREFIX}</span>
                  <input
                    id="creditNoteNumber"
                    className="input rounded-l-none uppercase font-semibold"
                    placeholder="e.g., 2026-001"
                    value={form.creditNoteNumber || ""}
                    onChange={(e) => setForm({ ...form, creditNoteNumber: e.target.value })}
                  />
                </div>
                {fieldErrors.creditNoteNumber && <div className="form-error mt-1">{fieldErrors.creditNoteNumber}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium" htmlFor="creditNoteDate">Credit Note Date</label>
                <input
                  id="creditNoteDate"
                  className="input mt-2"
                  type="date"
                  min={selectedInvoice?.invoiceDate?.slice(0, 10) || undefined}
                  value={form.creditNoteDate || ""}
                  onChange={(e) => setForm({ ...form, creditNoteDate: e.target.value })}
                />
                {fieldErrors.creditNoteDate && <div className="form-error mt-1">{fieldErrors.creditNoteDate}</div>}
              </div>
              <div className="col-span-2">
                <label className="text-sm text-textMuted font-medium" htmlFor="reason">Reason for Issuance</label>
                <select
                  id="reason"
                  className="input mt-2"
                  value={form.reason || ""}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                >
                  <option value="Sales Return">Sales Return</option>
                  <option value="Post Sale Discount">Post Sale Discount</option>
                  <option value="Deficiency in Services">Deficiency in Services</option>
                  <option value="Correction in Invoice">Correction in Invoice</option>
                  <option value="Rate Difference">Rate Difference</option>
                  <option value="Other">Other</option>
                </select>
                {fieldErrors.reason && <div className="form-error mt-1">{fieldErrors.reason}</div>}
              </div>
            </div>

            <div className="mt-12">
              <div className="form-section-title">Amount Details</div>
              <div className="grid grid-cols-3 gap-6 mt-4">
                <div>
                  <label className="text-sm text-textMuted">Base Taxable Amount</label>
                  <input className="input mt-2 font-bold" type="number" placeholder="e.g., 50000" value={form.baseAmount ?? ""} onChange={(e) => setForm({ ...form, baseAmount: e.target.value === "" ? 0 : Number(e.target.value) })} />
                  {fieldErrors.baseAmount && <div className="form-error mt-1">{fieldErrors.baseAmount}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">GST Type</label>
                  <select title="GST Type" className="input mt-2" value={form.gstType || "CGST_SGST"} onChange={(e) => setForm({ ...form, gstType: e.target.value })}>
                    <option value="CGST_SGST">CGST + SGST</option>
                    <option value="IGST">IGST</option>
                  </select>
                  {fieldErrors.gstType && <div className="form-error mt-1">{fieldErrors.gstType}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">GST Rate %</label>
                  <input className="input mt-2" type="number" placeholder="e.g., 18" value={form.gstRate ?? ""} onChange={(e) => setForm({ ...form, gstRate: e.target.value === "" ? 0 : Number(e.target.value) })} />
                  {fieldErrors.gstRate && <div className="form-error mt-1">{fieldErrors.gstRate}</div>}
                </div>
              </div>

              <div className="mt-6 p-4 rounded-xl bg-bgSubtle border border-border flex items-center justify-between text-sm">
                 <span className="text-textMuted">Calculated GST Output: </span>
                 <span className="font-bold text-primary">
                   {formatCurrency(totals.cgst)} CGST + {formatCurrency(totals.sgst)} SGST + {formatCurrency(totals.igst)} IGST
                 </span>
                 <div className="h-4 w-[1px] bg-border" />
                 <span className="text-textMuted">Total Adjustment: </span>
                 <span className="text-lg font-black text-primary">{formatCurrency(totals.total)}</span>
              </div>
              
              {exceedsRemaining && (
                <div className="form-error mt-2 font-bold flex items-center gap-1">
                   <Info className="h-4 w-4" />
                   Exceeds invoice taxable balance ({formatCurrency(remainingTaxable || 0)} remaining)
                </div>
              )}
            </div>

            <div className="table-actions mt-12 pt-6 border-t border-border">
              <button className="btn-black" type="button" onClick={() => router.push("/settings/credit-notes")}>Cancel</button>
              <div className="flex-1" />
              <button className="btn-action btn-action-create h-11 px-8 font-bold" onClick={onCreate} disabled={saving || exceedsRemaining}>
                {saving ? <div className="spinner h-4 w-4" /> : null}
                <span>{saving ? "Creating Note..." : "Create Credit Note"}</span>
              </button>
            </div>
          </div>
        </div>
      </PageShell>
    </AppShell>
  );
}
