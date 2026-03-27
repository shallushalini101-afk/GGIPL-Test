"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { PageShell } from "../../../../components/PageShell";
import { apiFetch } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { useToast } from "../../../../components/ToastProvider";
import { Plus, AlertTriangle, Info, ArrowLeft } from "lucide-react";
import { Autocomplete } from "../../../../components/ui/Autocomplete";
import { formatCurrency } from "../../../../lib/formatCurrency";

const DOC_PREFIX = "DN-";

export default function CreateDebitNotePage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ taxableAmount: 0, debitNoteNumber: "", poNumber: "" });
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    const [invs, poData] = await Promise.all([
      apiFetch<any[]>("/invoices"),
      apiFetch<any[]>("/purchase-orders")
    ]);
    setInvoices(invs);
    setPos(poData);
  }

  useEffect(() => {
    load();
  }, []);

  function onInvoiceChange(id: string) {
    const invoice = invoices.find((inv) => inv.id === id) || null;
    setSelectedInvoice(invoice);
    setForm((prev: any) => ({ ...prev, referenceInvoiceId: id }));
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

  function getInvoiceSlab() {
    const items = selectedInvoice?.items || [];
    const slabSet = new Map<string, string>();
    for (const it of items) {
      const key = `${Number(it.cgstRate || 0)}|${Number(it.sgstRate || 0)}|${Number(it.igstRate || 0)}`;
      slabSet.set(key, key);
    }
    if (slabSet.size !== 1) return null;
    const [cgstRate, sgstRate, igstRate] = Array.from(slabSet.keys())[0].split("|").map((v) => Number(v));
    return { cgstRate, sgstRate, igstRate };
  }

  const slab = getInvoiceSlab();
  const slabInvalid = selectedInvoice && !slab;
  const taxable = Number(form.taxableAmount || 0);
  const derived = slab
    ? {
      cgst: Number(((taxable * slab.cgstRate) / 100).toFixed(2)),
      sgst: Number(((taxable * slab.sgstRate) / 100).toFixed(2)),
      igst: Number(((taxable * slab.igstRate) / 100).toFixed(2)),
    }
    : { cgst: 0, sgst: 0, igst: 0 };

  async function onCreate() {
    setMessage(null);
    try {
      setFieldErrors({});
      setSaving(true);
      const payload = {
        ...form,
        debitNoteNumber: form.debitNoteNumber ? (form.debitNoteNumber.toUpperCase().startsWith("DN-") ? form.debitNoteNumber : `DN-${form.debitNoteNumber}`) : undefined
      };
      const { poId, ...finalPayload } = payload || {};
      await apiFetch("/debit-notes", { method: "POST", body: JSON.stringify(finalPayload) });
      toast.push("Debit note created.", "success");
      router.push("/settings/debit-notes");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create debit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageShell title="Create Debit Note">
        <div className="space-y-6">
          <div className="section-card">
            <div className="section-header border-b pb-4 mb-6">
               <h2 className="section-title">Manual Issuance</h2>
               <button className="btn-black" onClick={() => router.push("/settings/debit-notes")}>
                 <ArrowLeft className="h-4 w-4" />
                 Back to List
               </button>
            </div>

            <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-4 text-sm text-amber-900 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />
              <div>
                 <p className="font-bold">Important Notice</p>
                 <p className="mt-1 opacity-80">Debit Notes increase tax liability. Use only for underbilling or rate correction. Selecting the correct reference invoice is critical for audit trails.</p>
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
                      setForm({ ...form, poId: selectedPo?.id, poNumber: val, referenceInvoiceId: "" });
                      setSelectedInvoice(null);
                    }}
                    onInputChange={(val) => {
                      setForm({ ...form, poNumber: val, referenceInvoiceId: "" });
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
                    value={form.referenceInvoiceId || ""}
                    onChange={onInvoiceChange}
                    placeholder={form.poNumber ? "Search and select invoice..." : "Select PO first"}
                    disabled={!form.poNumber}
                  />
                </div>
                {fieldErrors.referenceInvoiceId && <div className="form-error mt-1">{fieldErrors.referenceInvoiceId}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium" htmlFor="debitNoteNumber">Debit Note Number (Manual Suffix)</label>
                <div className="mt-2 flex items-center gap-0">
                  <span className="input inline-flex h-10 min-w-[3.5rem] px-2 items-center justify-center rounded-r-none border-r-0 font-bold bg-bgSubtle text-textMuted">{DOC_PREFIX}</span>
                  <input
                    id="debitNoteNumber"
                    className="input rounded-l-none uppercase font-semibold"
                    placeholder="e.g., 2026-001"
                    value={form.debitNoteNumber || ""}
                    onChange={(e) => setForm({ ...form, debitNoteNumber: e.target.value })}
                  />
                </div>
                {fieldErrors.debitNoteNumber && <div className="form-error mt-1">{fieldErrors.debitNoteNumber}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium" htmlFor="taxableAmount">Taxable Amount Adjustment</label>
                <input 
                  id="taxableAmount" 
                  className="input mt-2 font-bold" 
                  type="number" 
                  placeholder="e.g., 25000" 
                  value={form.taxableAmount ?? ""} 
                  onChange={(e) => setForm({ ...form, taxableAmount: e.target.value === "" ? 0 : Number(e.target.value) })} 
                />
                {fieldErrors.taxableAmount && <div className="form-error mt-1">{fieldErrors.taxableAmount}</div>}
              </div>
            </div>

            <div className="mt-12 p-6 rounded-2xl bg-bgSubtle border border-border">
               <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-textPrimary uppercase tracking-wider">Adjustment Summary</h3>
                  {slab && (
                     <span className="badge badge-success text-[10px]">
                        {slab.igstRate > 0 ? `${slab.igstRate}% IGST` : `${slab.cgstRate}% CGST + ${slab.sgstRate}% SGST`} Inherited
                     </span>
                  )}
               </div>
               
               <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="flex flex-col">
                     <span className="text-[10px] text-textMuted font-bold uppercase">Taxable</span>
                     <span className="text-sm font-black">{formatCurrency(form.taxableAmount || 0)}</span>
                  </div>
                  <div className="flex flex-col">
                     <span className="text-[10px] text-textMuted font-bold uppercase">CGST</span>
                     <span className="text-sm font-black">{formatCurrency(derived.cgst)}</span>
                  </div>
                  <div className="flex flex-col">
                     <span className="text-[10px] text-textMuted font-bold uppercase">SGST</span>
                     <span className="text-sm font-black">{formatCurrency(derived.sgst)}</span>
                  </div>
                  <div className="flex flex-col items-end">
                     <span className="text-[10px] text-primary font-bold uppercase">Total Debit</span>
                     <span className="text-base font-black text-primary">{formatCurrency((form.taxableAmount || 0) + derived.cgst + derived.sgst + derived.igst)}</span>
                  </div>
               </div>

               {slabInvalid && (
                  <div className="mt-4 p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs font-bold flex items-center gap-2">
                     <Info className="h-4 w-4" />
                     Invoice has multiple GST slabs. Debit note requires a single slab for compliance.
                  </div>
               )}
            </div>

            <div className="table-actions mt-12 pt-6 border-t border-border">
              <button className="btn-black" type="button" onClick={() => router.push("/settings/debit-notes")}>Cancel</button>
              <div className="flex-1" />
              <button className="btn-action btn-action-create h-11 px-8 font-bold" onClick={onCreate} disabled={saving || slabInvalid}>
                {saving ? <div className="spinner h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>{saving ? "Creating Note..." : "Create Debit Note"}</span>
              </button>
            </div>
          </div>
        </div>
      </PageShell>
    </AppShell>
  );
}
