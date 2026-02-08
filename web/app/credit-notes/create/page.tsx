"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency } from "../../../lib/formatCurrency";

export default function CreateCreditNotePage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ items: [] });
  const [item, setItem] = useState<any>({
    description: "",
    quantity: 1,
    rate: 0,
    hsnSac: "",
    cgstRate: 0,
    sgstRate: 0,
  });
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    apiFetch<any[]>("/invoices").then(setInvoices);
  }, []);

  function addItem() {
    const amount = Number(item.quantity) * Number(item.rate);
    setForm({ ...form, items: [...(form.items || []), { ...item, amount }] });
    setItem({ description: "", quantity: 1, rate: 0, hsnSac: "", cgstRate: 0, sgstRate: 0 });
  }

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
            <select className="input mt-2" value={form.invoiceId || ""} onChange={(e) => setForm({ ...form, invoiceId: e.target.value })}>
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
            <div>
              <label className="text-sm text-textMuted">CGST %</label>
              <input className="input mt-2" type="number" value={item.cgstRate} onChange={(e) => setItem({ ...item, cgstRate: Number(e.target.value) })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">SGST %</label>
              <input className="input mt-2" type="number" value={item.sgstRate} onChange={(e) => setItem({ ...item, sgstRate: Number(e.target.value) })} />
            </div>
          </div>
          <button className="btn mt-2" onClick={addItem} type="button">Add Item</button>
          <ul className="mt-2 text-sm text-textMuted">
            {(form.items || []).map((i: any, idx: number) => (
              <li key={idx}>{i.description} - {i.quantity} x {formatCurrency(i.rate || 0)} = {formatCurrency(i.amount || 0)}</li>
            ))}
          </ul>
        </div>

        <div className="flex gap-3">
          <button className="btn-icon" onClick={onCreate} disabled={saving}>
            {saving ? <div className="spinner" /> : null}
            <span>{saving ? "Creating..." : "Create Credit Note"}</span>
          </button>
          <button className="btn-ghost" type="button" onClick={() => (window.location.href = "/credit-notes")}>Cancel</button>
        </div>
      </div>
    </AppShell>
  );
}
