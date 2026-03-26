"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency } from "../../../lib/formatCurrency";
import { SearchableSelect } from "../../../components/ui/SearchableSelect";

export default function CreateCreditNotePage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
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
    apiFetch<any[]>("/purchase-orders").then(setPos);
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
      poNumber,
      poDate,
      creditNoteDate: invoiceDate,
      gstType,
      gstRate: Number(gstRate.toFixed(2)),
    }));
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

  function onPoChange(poId: string) {
    setForm((prev: any) => ({
      ...prev,
      poId,
      invoiceId: "",
      poNumber: "",
      poDate: "",
    }));
    setSelectedInvoice(null);
  }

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
      const { poId, ...payload } = form || {};
      await apiFetch("/credit-notes", { method: "POST", body: JSON.stringify(payload) });
      toast.push("Credit note created.", "success");
      router.push("/credit-notes");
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
                value={form.invoiceId || ""}
                onChange={onInvoiceChange}
                placeholder={form.poId ? "Search and select invoice..." : "Select PO first"}
                disabled={!form.poId}
                error={!!fieldErrors.invoiceId}
              />
            </div>
            {fieldErrors.invoiceId && <div className="form-error mt-1">{fieldErrors.invoiceId}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">Credit Note Date</label>
            <input
              className="input mt-2"
              type="date"
              placeholder="e.g., 2026-02-11"
              min={selectedInvoice?.invoiceDate?.slice(0, 10) || undefined}
              value={form.creditNoteDate || ""}
              onChange={(e) => setForm({ ...form, creditNoteDate: e.target.value })}
            />
            {fieldErrors.creditNoteDate && <div className="form-error mt-1">{fieldErrors.creditNoteDate}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">PO Number (optional)</label>
            <input className="input mt-2" placeholder="e.g., PO-2026-001" value={form.poNumber || ""} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} />
            {fieldErrors.poNumber && <div className="form-error mt-1">{fieldErrors.poNumber}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">PO Date (optional)</label>
            <input className="input mt-2" type="date" placeholder="e.g., 2026-02-11" value={form.poDate || ""} onChange={(e) => setForm({ ...form, poDate: e.target.value })} />
            {fieldErrors.poDate && <div className="form-error mt-1">{fieldErrors.poDate}</div>}
          </div>
        </div>

        <div>
          <div className="form-section-title">Credit Note Amount</div>
          <div className="grid grid-cols-3 gap-4 mt-3">
            <div>
              <label className="text-sm text-textMuted">Base Amount</label>
              <input className="input mt-2" type="number" placeholder="e.g., 50000" value={form.baseAmount ?? ""} onChange={(e) => setForm({ ...form, baseAmount: e.target.value === "" ? undefined : Number(e.target.value) })} />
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
              <input className="input mt-2" type="number" placeholder="e.g., 18" value={form.gstRate ?? ""} onChange={(e) => setForm({ ...form, gstRate: e.target.value === "" ? undefined : Number(e.target.value) })} />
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
          <button className="btn-action btn-action-create" onClick={onCreate} disabled={saving || exceedsRemaining}>
            {saving ? <div className="spinner" /> : null}
            <span>{saving ? "Creating..." : "Create Credit Note"}</span>
          </button>
          <button className="btn-black" type="button" onClick={() => (router.back())}>Cancel</button>
        </div>
      </div>
    </AppShell>
  );
}
