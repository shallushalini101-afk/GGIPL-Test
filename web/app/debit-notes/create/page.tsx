"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { Plus, AlertTriangle } from "lucide-react";
import { SearchableSelect } from "../../../components/ui/SearchableSelect";

export default function CreateDebitNotePage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ taxableAmount: 0 });
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    const data = await apiFetch<any[]>("/invoices");
    setInvoices(data);
    const poData = await apiFetch<any[]>("/purchase-orders");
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

  function onPoChange(poId: string) {
    setForm((prev: any) => ({
      ...prev,
      poId,
      referenceInvoiceId: "",
    }));
    setSelectedInvoice(null);
  }

  const availableInvoices = invoices.filter((inv) => {
    if (!form.poId) return false;
    const selectedPo = pos.find((po) => po.id === form.poId);
    const selectedPoNumber = String(selectedPo?.poNumber || "").trim().toUpperCase();
    const invoicePoNumber = String(inv.purchaseOrder?.poNumber || "").trim().toUpperCase();
    const matchesPo =
      inv.purchaseOrder?.id === form.poId ||
      inv.poId === form.poId ||
      (selectedPoNumber && invoicePoNumber === selectedPoNumber);
    if (!matchesPo) return false;
    if (!inv.irnRecord) return false;
    return inv.status !== "DRAFT";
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

  const poOptions = pos.map((po) => ({ value: po.id, label: poLabel(po) }));
  const invoiceOptions = availableInvoices.map((inv) => ({
    value: inv.id,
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
      const { poId, ...payload } = form || {};
      await apiFetch("/debit-notes", { method: "POST", body: JSON.stringify(payload) });
      toast.push("Debit note created.", "success");
      router.push("/debit-notes");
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
              <label className="text-sm text-textMuted">Purchase Order</label>
              <div className="mt-2">
                <SearchableSelect
                  options={poOptions}
                  value={form.poId || ""}
                  onChange={onPoChange}
                  placeholder="Search and select PO..."
                  error={!!fieldErrors.poId}
                />
              </div>
              {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Reference Invoice</label>
              <div className="mt-2">
                <SearchableSelect
                  options={invoiceOptions}
                  value={form.referenceInvoiceId || ""}
                  onChange={onInvoiceChange}
                  placeholder={form.poId ? "Search and select invoice..." : "Select PO first"}
                  disabled={!form.poId}
                  error={!!fieldErrors.referenceInvoiceId}
                />
              </div>
              {fieldErrors.referenceInvoiceId && <div className="form-error mt-1">{fieldErrors.referenceInvoiceId}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Taxable Amount</label>
              <input className="input mt-2" type="number" placeholder="e.g., 25000" value={form.taxableAmount ?? ""} onChange={(e) => setForm({ ...form, taxableAmount: e.target.value === "" ? undefined : Number(e.target.value) })} />
              {fieldErrors.taxableAmount && <div className="form-error mt-1">{fieldErrors.taxableAmount}</div>}
            </div>
          </div>
          <div className="mt-3 text-sm text-textMuted">
            {slab && slab.igstRate > 0 && <>GST: {slab.igstRate}% IGST (Inherited from Invoice)</>}
            {slab && slab.igstRate === 0 && <>GST: {slab.cgstRate}% CGST + {slab.sgstRate}% SGST (Inherited from Invoice)</>}
            {!slab && <>GST: Mixed slabs (Inherited from Invoice)</>}
          </div>
          <div className="mt-1 text-sm text-textMuted">
            Estimated GST: {derived.cgst} CGST + {derived.sgst} SGST + {derived.igst} IGST
          </div>
          {slabInvalid && <div className="form-error mt-2">Invoice has multiple GST slabs. Debit note requires a single slab.</div>}
          {message && <div className="form-error mt-3">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-action btn-action-create" onClick={onCreate} disabled={saving || slabInvalid}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Creating..." : "Create Debit Note"}</span>
            </button>
            <button className="btn-black" type="button" onClick={() => router.back()}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
