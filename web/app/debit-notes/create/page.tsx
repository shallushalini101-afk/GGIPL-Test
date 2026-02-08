"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { Plus, AlertTriangle } from "lucide-react";

export default function CreateDebitNotePage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ taxableAmount: 0, cgst: 0, sgst: 0, igst: 0 });
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    const data = await apiFetch<any[]>("/invoices");
    setInvoices(data);
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate() {
    setMessage(null);
    try {
      setSaving(true);
      await apiFetch("/debit-notes", { method: "POST", body: JSON.stringify(form) });
      toast.push("Debit note created.", "success");
      window.location.href = "/debit-notes";
    } catch (err: any) {
      setMessage(err.message);
      toast.push(err.message || "Failed to create debit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Create Debit Note
            </h2>
          </div>

          <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Debit Notes increase tax liability. Use only for underbilling or rate correction.
            </div>
          </div>

          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Reference Invoice</label>
              <select
                className="input mt-2"
                value={form.referenceInvoiceId || ""}
                onChange={(e) => setForm({ ...form, referenceInvoiceId: e.target.value })}
              >
                <option value="">Select Invoice</option>
                {invoices
                  .filter((inv) => inv.status === "SUBMITTED" || inv.status === "IRN_GENERATED")
                  .map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-textMuted">Taxable Amount</label>
              <input className="input mt-2" type="number" value={form.taxableAmount || 0} onChange={(e) => setForm({ ...form, taxableAmount: Number(e.target.value) })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">CGST</label>
              <input className="input mt-2" type="number" value={form.cgst || 0} onChange={(e) => setForm({ ...form, cgst: Number(e.target.value) })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">SGST</label>
              <input className="input mt-2" type="number" value={form.sgst || 0} onChange={(e) => setForm({ ...form, sgst: Number(e.target.value) })} />
            </div>
            <div>
              <label className="text-sm text-textMuted">IGST</label>
              <input className="input mt-2" type="number" value={form.igst || 0} onChange={(e) => setForm({ ...form, igst: Number(e.target.value) })} />
            </div>
          </div>
          {message && <div className="form-error mt-3">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-icon" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Creating..." : "Create Debit Note"}</span>
            </button>
            <button className="btn-ghost" type="button" onClick={() => (window.location.href = "/debit-notes")}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
