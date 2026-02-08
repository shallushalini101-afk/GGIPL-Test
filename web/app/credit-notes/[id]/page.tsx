"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { useParams } from "next/navigation";
import { FileText } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "CANCELLED") return "badge badge-danger";
  if (status === "ADJUSTED") return "badge badge-muted";
  return "badge badge-muted";
};

export default function CreditNoteDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [invoice, setInvoice] = useState<any | null>(null);
  const [form, setForm] = useState<any>({ items: [] });
  const [item, setItem] = useState<any>({ description: "", quantity: 1, rate: 0, hsnSac: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/credit-notes/${id}`);
    setNote(data);
    setForm({
      invoiceId: data.invoiceId,
      creditNoteDate: data.creditNoteDate?.slice(0, 10),
      reason: data.reason,
      items: (data.items || []).map((i: any) => ({
        description: i.description,
        quantity: i.quantity,
        rate: i.rate,
        hsnSac: i.hsnSac,
        amount: i.amount,
      })),
    });
    const invoiceData = await apiFetch<any>(`/invoices/${data.invoiceId}`);
    setInvoice(invoiceData);
    setLoading(false);
    if (data.status === "DRAFT") {
      setShowEdit(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function addItem() {
    const amount = Number(item.quantity) * Number(item.rate);
    setForm({ ...form, items: [...(form.items || []), { ...item, amount }] });
    setItem({ description: "", quantity: 1, rate: 0, hsnSac: "" });
  }

  function removeItem(idx: number) {
    setForm({ ...form, items: (form.items || []).filter((_: any, i: number) => i !== idx) });
  }

  async function onSave() {
    try {
      setSaving(true);
      const updated = await apiFetch(`/credit-notes/${id}`, { method: "PUT", body: JSON.stringify(form) });
      setNote(updated);
      toast.push("Credit note updated.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to update credit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onIssue() {
    if (!canIssue) {
      toast.push("Cannot issue: not in draft.", "error");
      return;
    }
    try {
      setSaving(true);
      const updated = await apiFetch(`/credit-notes/${id}/issue`, { method: "POST" });
      setNote(updated);
      toast.push("Credit note issued.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to issue credit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onCancelIrn() {
    if (!confirm("Cancel IRN for this credit note?")) return;
    try {
      setSaving(true);
      await apiFetch(`/credit-notes/${id}/cancel`, { method: "POST" });
      await load();
      toast.push("IRN cancelled.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/credit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  if (loading || !note) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  const isDraft = note.status === "DRAFT";
  const isCancelled = note.status === "CANCELLED";
  const canEdit = isDraft && !note.irnRecord;
  const canIssue = isDraft && !note.irnRecord;
  const canCancel = note.status === "ISSUED" && note.irnRecord;

  const invoiceItems = invoice?.items || [];
  const slabSet = new Map<string, string>();
  for (const it of invoiceItems) {
    const key = `${Number(it.cgstRate || 0)}|${Number(it.sgstRate || 0)}|${Number(it.igstRate || 0)}`;
    slabSet.set(key, key);
  }
  const slabs = Array.from(slabSet.keys()).map((key) => {
    const [cgstRate, sgstRate, igstRate] = key.split("|").map((v) => Number(v));
    return { cgstRate, sgstRate, igstRate };
  });
  const usedTaxable = (invoice?.creditNotes || [])
    .filter((n: any) => n.status !== "CANCELLED")
    .reduce((sum: number, n: any) => sum + Number(n.taxableAmount || 0), 0);
  const remainingTaxable = invoice ? Math.max(0, Number(invoice.subtotal || 0) - usedTaxable) : null;
  const formTaxable = (form.items || []).reduce((sum: number, i: any) => sum + Number(i.amount || (Number(i.quantity) * Number(i.rate))), 0);
  const exceedsRemaining = remainingTaxable != null && formTaxable > remainingTaxable;
  const missingSlab = (form.items || []).some((it: any) => {
    if (!it.hsnSac) return true;
    const matched = invoiceItems.filter((inv: any) => inv.hsnSac === it.hsnSac);
    const slabSet = new Set(matched.map((m: any) => `${Number(m.cgstRate || 0)}|${Number(m.sgstRate || 0)}|${Number(m.igstRate || 0)}`));
    return slabSet.size !== 1;
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{note.creditNoteNumber}</h2>
              <div className="text-sm text-textMuted">Invoice: {note.invoice?.invoiceNumber || "-"}</div>
            </div>
            <span className={statusBadge(note.status)}>{note.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">Credit Note Date</div>
              <div className="text-base">{note.creditNoteDate?.slice(0, 10)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Invoice IRN</div>
              <div className="text-base">{note.invoice?.irnRecord?.irnNumber || "-"}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Taxable Amount</div>
              <div className="text-base">{formatCurrency(note.taxableAmount || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total</div>
              <div className="text-base">{formatCurrency(note.total || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Adjusted Taxable</div>
              <div className="text-base">{formatCurrency(note.adjustedTaxableAmount || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Remaining Taxable</div>
              <div className="text-base">{formatCurrency(note.remainingTaxable || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">CGST / SGST</div>
              <div className="text-base">
                {formatCurrency(note.cgst || 0)} / {formatCurrency(note.sgst || 0)}
              </div>
            </div>
            {Number(note.igst || 0) > 0 && (
              <div>
                <div className="text-sm text-textMuted">IGST</div>
                <div className="text-base">{formatCurrency(note.igst || 0)}</div>
              </div>
            )}
            <div>
              <div className="text-sm text-textMuted">Adjusted GST</div>
              <div className="text-base">
                {formatCurrency(note.adjustedCgst || 0)} / {formatCurrency(note.adjustedSgst || 0)}
              </div>
            </div>
            {Number(note.adjustedIgst || 0) > 0 && (
              <div>
                <div className="text-sm text-textMuted">Adjusted IGST</div>
                <div className="text-base">{formatCurrency(note.adjustedIgst || 0)}</div>
              </div>
            )}
            <div>
              <div className="text-sm text-textMuted">Remaining GST</div>
              <div className="text-base">
                {formatCurrency(note.remainingCgst || 0)} / {formatCurrency(note.remainingSgst || 0)}
              </div>
            </div>
            {Number(note.remainingIgst || 0) > 0 && (
              <div>
                <div className="text-sm text-textMuted">Remaining IGST</div>
                <div className="text-base">{formatCurrency(note.remainingIgst || 0)}</div>
              </div>
            )}
          </div>

          {note.irnRecord && (
            <div className="section-card bg-bgSubtle">
              <div className="text-sm text-textMuted">IRN Details</div>
              <div className="grid grid-cols-2 gap-4 mt-2">
                <div>
                  <div className="text-sm text-textMuted">IRN</div>
                  <div className="text-base break-all">{note.irnRecord.irnNumber}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Signed QR</div>
                  <div className="text-base break-all">{note.irnRecord.signedQr || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack No</div>
                  <div className="text-base">{note.irnRecord.ackNumber || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack Date</div>
                  <div className="text-base">{note.irnRecord.ackDate?.slice(0, 10) || "-"}</div>
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="text-sm text-textMuted">Reason</div>
            <div className="text-base">{note.reason}</div>
          </div>

          <div className="flex gap-3">
            <button className="btn-view" type="button" onClick={openPdf} disabled={isCancelled}>
              <FileText className="h-4 w-4" />
              Download PDF
            </button>
            <button className="btn-save" type="button" onClick={onIssue} disabled={saving}>
              {saving ? <div className="spinner" /> : null}
              Issue
            </button>
            {canCancel && (
              <button className="btn-warn" type="button" onClick={onCancelIrn} disabled={saving}>
                Cancel IRN
              </button>
            )}
          </div>
        </div>

        <div className="section-card space-y-4">
          <div className="form-section-title">Items</div>
          <ul className="text-sm text-textMuted">
            {(note.items || []).map((i: any, idx: number) => (
              <li key={idx}>{i.description} - {i.quantity} x {formatCurrency(i.rate || 0)} = {formatCurrency(i.amount || 0)}</li>
            ))}
          </ul>
        </div>

        {canEdit && (
          <div className="section-card space-y-4">
            <div className="flex items-center justify-between">
              <div className="form-section-title">Edit Draft</div>
              <button className="btn-ghost" type="button" onClick={() => setShowEdit((v) => !v)}>
                {showEdit ? "Hide" : "Edit"}
              </button>
            </div>
            {showEdit && (
              <>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">Credit Note Date</label>
                <input className="input mt-2" type="date" value={form.creditNoteDate || ""} onChange={(e) => setForm({ ...form, creditNoteDate: e.target.value })} />
              </div>
              <div>
                <label className="text-sm text-textMuted">Reason</label>
                <input className="input mt-2" value={form.reason || ""} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              </div>
            </div>

            <div>
              <div className="form-section-title">Update Items</div>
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
                  <li key={idx} className="flex items-center justify-between">
                    <span>{i.description} - {i.quantity} x {formatCurrency(i.rate || 0)} = {formatCurrency(i.amount || 0)}</span>
                    <button className="btn-ghost" type="button" onClick={() => removeItem(idx)}>Remove</button>
                  </li>
                ))}
              </ul>
              {missingSlab && (
                <div className="form-error mt-2">Invoice GST slab missing for one or more HSN/SAC.</div>
              )}
              {exceedsRemaining && (
                <div className="form-error mt-2">Exceeds invoice taxable balance</div>
              )}
            </div>

            <div className="flex gap-3">
              <button className="btn-save" onClick={onSave} disabled={saving || exceedsRemaining || missingSlab}>
                {saving ? <div className="spinner" /> : null}
                Save Draft
              </button>
            </div>
              </>
            )}
          </div>
        )}

        <div className="section-card space-y-4">
          <div className="form-section-title">Adjustment History</div>
          {(note.adjustments || []).length === 0 && (
            <div className="text-sm text-textMuted">No adjustments applied yet.</div>
          )}
          {(note.adjustments || []).length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Date</th>
                    <th className="amount-cell">Taxable Adjusted</th>
                    <th className="amount-cell">GST Adjusted</th>
                  </tr>
                </thead>
                <tbody>
                  {note.adjustments.map((adj: any, idx: number) => (
                    <tr key={`${adj.invoiceId}-${idx}`}>
                      <td>{adj.invoiceNumber}</td>
                      <td>{adj.invoiceDate}</td>
                      <td className="amount-cell">{formatCurrency(adj.appliedTaxable || 0)}</td>
                      <td className="amount-cell">{formatCurrency(Number(adj.appliedCgst || 0) + Number(adj.appliedSgst || 0) + Number(adj.appliedIgst || 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
