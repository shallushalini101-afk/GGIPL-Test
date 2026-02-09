"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency } from "../../../lib/formatCurrency";

export default function CreateCreditNotePage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [form, setForm] = useState<any>({
    baseAmount: 0,
    gstType: "CGST_SGST",
    gstRate: 18,
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    apiFetch<any[]>("/invoices").then(setInvoices);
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
    const subtotal = Number(invoice?.subtotal || 0);
    const igst = Number(invoice?.igst || 0);
    const cgst = Number(invoice?.cgst || 0);
    const sgst = Number(invoice?.sgst || 0);
    const gstType = igst > 0 ? "IGST" : "CGST_SGST";
    const gstRate = subtotal > 0 ? Number((((igst || 0) + (cgst || 0) + (sgst || 0)) / subtotal) * 100) : 0;
    setForm({
      ...form,
      invoiceId: id,
      poNumber,
      poDate,
      gstType,
      gstRate: Number(gstRate.toFixed(2)),
    });
  }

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
      await apiFetch("/credit-notes", { method: "POST", body: JSON.stringify(form) });
      toast.push("Credit note created.", "success");
      window.location.href = "/credit-notes";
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
      <div className="section-card space-y-6">
        <h2 className="section-title">Create Credit Note</h2>
        <div className="form-grid">
          <div>
            <label className="text-sm text-textMuted">Reference Invoice</label>
            <select className="input mt-2" value={form.invoiceId || ""} onChange={(e) => onInvoiceChange(e.target.value)}>
              <option value="">Select Invoice</option>
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>{inv.invoiceNumber}</option>
              ))}
            </select>
            {fieldErrors.invoiceId && <div className="form-error mt-1">{fieldErrors.invoiceId}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">Credit Note Date</label>
            <input className="input mt-2" type="date" value={form.creditNoteDate || ""} onChange={(e) => setForm({ ...form, creditNoteDate: e.target.value })} />
            {fieldErrors.creditNoteDate && <div className="form-error mt-1">{fieldErrors.creditNoteDate}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">PO Number</label>
            <input className="input mt-2" value={form.poNumber || ""} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} />
            {fieldErrors.poNumber && <div className="form-error mt-1">{fieldErrors.poNumber}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">PO Date</label>
            <input className="input mt-2" type="date" value={form.poDate || ""} onChange={(e) => setForm({ ...form, poDate: e.target.value })} />
            {fieldErrors.poDate && <div className="form-error mt-1">{fieldErrors.poDate}</div>}
          </div>
          <div className="col-span-2">
            <label className="text-sm text-textMuted">Reason</label>
            <input className="input mt-2" value={form.reason || ""} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            {fieldErrors.reason && <div className="form-error mt-1">{fieldErrors.reason}</div>}
          </div>
        </div>

        <div>
          <div className="form-section-title">Credit Note Amount</div>
          <div className="grid grid-cols-3 gap-4 mt-3">
            <div>
              <label className="text-sm text-textMuted">Base Amount</label>
              <input className="input mt-2" type="number" value={form.baseAmount || 0} onChange={(e) => setForm({ ...form, baseAmount: Number(e.target.value) })} />
              {fieldErrors.baseAmount && <div className="form-error mt-1">{fieldErrors.baseAmount}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Type</label>
              <select className="input mt-2" value={form.gstType || "CGST_SGST"} onChange={(e) => setForm({ ...form, gstType: e.target.value })}>
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
              </select>
              {fieldErrors.gstType && <div className="form-error mt-1">{fieldErrors.gstType}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Rate %</label>
              <input className="input mt-2" type="number" value={form.gstRate || 0} onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })} />
              {fieldErrors.gstRate && <div className="form-error mt-1">{fieldErrors.gstRate}</div>}
            </div>
          </div>

          <div className="mt-3 text-sm text-textMuted">
            GST: {formatCurrency(totals.cgst)} CGST + {formatCurrency(totals.sgst)} SGST + {formatCurrency(totals.igst)} IGST | Total: {formatCurrency(totals.total)}
          </div>
          {exceedsRemaining && (
            <div className="form-error mt-2">Exceeds invoice taxable balance</div>
          )}
        </div>

        <div className="flex gap-3">
          <button className="btn-icon" onClick={onCreate} disabled={saving || exceedsRemaining}>
            {saving ? <div className="spinner" /> : null}
            <span>{saving ? "Creating..." : "Create Credit Note"}</span>
          </button>
          <button className="btn-ghost" type="button" onClick={() => (window.location.href = "/credit-notes")}>Cancel</button>
        </div>
      </div>
    </AppShell>
  );
}
