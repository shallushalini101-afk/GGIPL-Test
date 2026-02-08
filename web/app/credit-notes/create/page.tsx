"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency } from "../../../lib/formatCurrency";

export default function CreateCreditNotePage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [form, setForm] = useState<any>({ items: [] });
  const [item, setItem] = useState<any>({
    description: "",
    quantity: 1,
    rate: 0,
    hsnSac: "",
  });
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    apiFetch<any[]>("/invoices").then(setInvoices);
  }, []);

  function addItem() {
    const amount = Number(item.quantity) * Number(item.rate);
    setForm({ ...form, items: [...(form.items || []), { ...item, amount }] });
    setItem({ description: "", quantity: 1, rate: 0, hsnSac: "" });
  }

  function onInvoiceChange(id: string) {
    const invoice = invoices.find((inv) => inv.id === id) || null;
    setSelectedInvoice(invoice);
    setForm({ ...form, invoiceId: id });
  }

  function getInvoiceSlabs() {
    const items = selectedInvoice?.items || [];
    const map = new Map<string, string>();
    for (const it of items) {
      const key = `${Number(it.cgstRate || 0)}|${Number(it.sgstRate || 0)}|${Number(it.igstRate || 0)}`;
      map.set(key, key);
    }
    return Array.from(map.keys()).map((key) => {
      const [cgstRate, sgstRate, igstRate] = key.split("|").map((v) => Number(v));
      return { cgstRate, sgstRate, igstRate };
    });
  }

  function getSlabForHsn(hsnSac: string) {
    const items = selectedInvoice?.items || [];
    const slabs = new Map<string, string>();
    for (const it of items.filter((i: any) => i.hsnSac === hsnSac)) {
      const key = `${Number(it.cgstRate || 0)}|${Number(it.sgstRate || 0)}|${Number(it.igstRate || 0)}`;
      slabs.set(key, key);
    }
    if (slabs.size !== 1) return null;
    const [cgstRate, sgstRate, igstRate] = Array.from(slabs.keys())[0].split("|").map((v) => Number(v));
    return { cgstRate, sgstRate, igstRate };
  }

  function computeTotals(items: any[]) {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    for (const it of items) {
      const amount = Number(it.amount || (Number(it.quantity) * Number(it.rate)));
      const slab = getSlabForHsn(it.hsnSac);
      if (!slab) continue;
      taxable += amount;
      cgst += (amount * slab.cgstRate) / 100;
      sgst += (amount * slab.sgstRate) / 100;
      igst += (amount * slab.igstRate) / 100;
    }
    return {
      taxable: Number(taxable.toFixed(2)),
      cgst: Number(cgst.toFixed(2)),
      sgst: Number(sgst.toFixed(2)),
      igst: Number(igst.toFixed(2)),
      total: Number((taxable + cgst + sgst + igst).toFixed(2)),
    };
  }

  const slabs = getInvoiceSlabs();
  const totals = computeTotals(form.items || []);
  const missingSlab = (form.items || []).some((it: any) => !getSlabForHsn(it.hsnSac));
  const usedTaxable = (selectedInvoice?.creditNotes || [])
    .filter((n: any) => n.status !== "CANCELLED")
    .reduce((sum: number, n: any) => sum + Number(n.taxableAmount || 0), 0);
  const remainingTaxable = selectedInvoice ? Math.max(0, Number(selectedInvoice.subtotal || 0) - usedTaxable) : null;
  const exceedsRemaining = remainingTaxable != null && totals.taxable > remainingTaxable;

  async function onCreate() {
    try {
      setSaving(true);
      await apiFetch("/credit-notes", { method: "POST", body: JSON.stringify(form) });
      toast.push("Credit note created.", "success");
      window.location.href = "/credit-notes";
    } catch (err: any) {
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
          </div>
          <div>
            <label className="text-sm text-textMuted">Credit Note Date</label>
            <input className="input mt-2" type="date" value={form.creditNoteDate || ""} onChange={(e) => setForm({ ...form, creditNoteDate: e.target.value })} />
          </div>
          <div className="col-span-2">
            <label className="text-sm text-textMuted">Reason</label>
            <input className="input mt-2" value={form.reason || ""} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
        </div>

        <div>
          <div className="form-section-title">Credit Note Items</div>
          <div className="text-sm text-textMuted mt-1">
            {slabs.length === 1 && slabs[0].igstRate > 0 && (
              <>GST: {slabs[0].igstRate}% IGST (Inherited from Invoice)</>
            )}
            {slabs.length === 1 && slabs[0].igstRate === 0 && (
              <>GST: {slabs[0].cgstRate}% CGST + {slabs[0].sgstRate}% SGST (Inherited from Invoice)</>
            )}
            {slabs.length > 1 && (
              <>GST: Mixed slabs (Inherited from Invoice)</>
            )}
          </div>
          <div className="grid grid-cols-6 gap-2 mt-3">
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Item Description</label>
              <input className="input mt-2" value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Quantity</label>
              <input className="input mt-2" type="number" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: Number(e.target.value) })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Rate</label>
              <input className="input mt-2" type="number" value={item.rate} onChange={(e) => setItem({ ...item, rate: Number(e.target.value) })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">HSN/SAC</label>
              <input className="input mt-2" value={item.hsnSac} onChange={(e) => setItem({ ...item, hsnSac: e.target.value })} />
            </div>
          </div>
          <button className="btn mt-2" onClick={addItem} type="button">Add Item</button>
          <ul className="mt-2 text-sm text-textMuted">
            {(form.items || []).map((i: any, idx: number) => (
              <li key={idx}>{i.description} - {i.quantity} x {formatCurrency(i.rate || 0)} = {formatCurrency(i.amount || 0)}</li>
            ))}
          </ul>
          <div className="mt-3 text-sm text-textMuted">
            Estimated GST: {formatCurrency(totals.cgst)} CGST + {formatCurrency(totals.sgst)} SGST + {formatCurrency(totals.igst)} IGST | Estimated Total: {formatCurrency(totals.total)}
          </div>
          {missingSlab && (
            <div className="form-error mt-2">Invoice GST slab missing for one or more HSN/SAC.</div>
          )}
          {exceedsRemaining && (
            <div className="form-error mt-2">Exceeds invoice taxable balance</div>
          )}
        </div>

        <div className="flex gap-3">
          <button className="btn-icon" onClick={onCreate} disabled={saving || exceedsRemaining || missingSlab}>
            {saving ? <div className="spinner" /> : null}
            <span>{saving ? "Creating..." : "Create Credit Note"}</span>
          </button>
          <button className="btn-ghost" type="button" onClick={() => (window.location.href = "/credit-notes")}>Cancel</button>
        </div>
      </div>
    </AppShell>
  );
}
