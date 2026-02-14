"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { useParams, useRouter } from "next/navigation";
import { Download, Send, XCircle, Trash2, Eye } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "CANCELLED") return "badge badge-danger";
  if (status === "ADJUSTED") return "badge badge-muted";
  return "badge badge-muted";
};

export default function CreditNoteDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [invoice, setInvoice] = useState<any | null>(null);
  const [form, setForm] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/credit-notes/${id}`);
    setNote(data);
    const taxableAmount = Number(data.taxableAmount || 0);
    const gstType = Number(data.igst || 0) > 0 ? "IGST" : "CGST_SGST";
    const gstRate = taxableAmount > 0
      ? Number((((Number(data.cgst || 0) + Number(data.sgst || 0) + Number(data.igst || 0)) / taxableAmount) * 100).toFixed(2))
      : 0;
    setForm({
      invoiceId: data.invoiceId,
      poNumber: data.poNumber,
      poDate: data.poDate?.slice(0, 10),
      creditNoteDate: data.creditNoteDate?.slice(0, 10),
      baseAmount: taxableAmount,
      gstType,
      gstRate,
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

  async function onSave() {
    try {
      setFieldErrors({});
      setSaving(true);
      const updated = await apiFetch(`/credit-notes/${id}`, { method: "PUT", body: JSON.stringify(form) });
      setNote(updated);
      toast.push("Credit note updated.", "success");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return;
      }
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
      const updated = await apiFetch(`/credit-notes/${id}/submit-irn`, { method: "POST" });
      setNote(updated);
      toast.push("Credit note issued.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to issue credit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onCancelIrn() {
    const reasonCode = prompt("Enter Cancellation Reason Code (1: Duplicate, 2: Data Entry Mistake, 3: Order Cancelled, 4: Others):", "3");
    if (!reasonCode) return;
    const remark = prompt("Enter Cancellation Remark:", "Cancelled by user");
    if (!remark) return;

    try {
      setSaving(true);
      const updated = await apiFetch(`/credit-notes/${id}/cancel-irn`, {
        method: "POST",
        body: JSON.stringify({ reasonCode, remark })
      });
      setNote(updated);
      toast.push("IRN cancelled.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  function openPdf() {
    if (note?.status === "CANCELLED") {
      toast.push("This credit note is cancelled and cannot be modified", "error");
      return;
    }
    const token = getToken();
    const url = `${API_BASE_URL}/credit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openPreview() {
    if (note?.status === "CANCELLED") {
      toast.push("This credit note is cancelled and cannot be modified", "error");
      return;
    }
    router.push(`/credit-notes/${id}/preview`);
  }

  function formatPoNumber(value: string | null | undefined) {
    if (!value) return "-";
    return value.toUpperCase().startsWith("PO-") ? value : `PO-${value}`;
  }

  function formatInvNumber(value: string | null | undefined) {
    if (!value) return "-";
    return value.toUpperCase().startsWith("INV-") ? value : `Inv-${value}`;
  }

  async function onDelete() {
    if (note?.status !== "DRAFT") {
      toast.push("Cannot delete after IRN submission", "error");
      return;
    }
    if (!confirm("Delete this credit note?")) return;
    try {
      setSaving(true);
      await apiFetch(`/credit-notes/${id}`, { method: "DELETE" });
      toast.push("Credit note deleted.", "success");
      router.push("/credit-notes");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete credit note.", "error");
    } finally {
      setSaving(false);
    }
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

  const usedTaxable = (invoice?.creditNotes || [])
    .filter((n: any) => n.status !== "CANCELLED")
    .reduce((sum: number, n: any) => sum + Number(n.taxableAmount || 0), 0);
  const remainingTaxable = invoice ? Math.max(0, Number(invoice.subtotal || 0) - usedTaxable) : null;
  const formTaxable = Number(form.baseAmount || 0);
  const exceedsRemaining = remainingTaxable != null && formTaxable > remainingTaxable;
  const remainingTotal =
    Number(note.remainingTaxable || 0) +
    Number(note.remainingCgst || 0) +
    Number(note.remainingSgst || 0) +
    Number(note.remainingIgst || 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <div>
              <h1 className="section-title">{note.creditNoteNumber}</h1>
              <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
                Ref: {formatPoNumber(note.poNumber || "-")} | {invoice?.id ? (
                  <button
                    className="text-primary underline font-medium"
                    type="button"
                    onClick={() => { router.push(`/invoices/${invoice.id}`); }}
                  >
                    {formatInvNumber(invoice?.invoiceNumber || note.invoiceNumber || "-")}
                  </button>
                ) : (
                  formatInvNumber(invoice?.invoiceNumber || note.invoiceNumber || "-")
                )}
              </div>
            </div>
            <span className={statusBadge(note.status)}>{note.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">Credit Note Date</div>
              <div className="text-base">{formatDate(note.creditNoteDate)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">PO Date</div>
              <div className="text-base">{formatDate(note.poDate)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">PO Number</div>
              <div className="text-base">{note.poNumber || "-"}</div>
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
              <div className="text-sm text-textMuted">Available Credit</div>
              <div className="text-base">{formatCurrency(remainingTotal)}</div>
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
              <div className="text-sm font-bold text-textPrimary">Electronic Invoice Details (TaxPro)</div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <div className="text-xs text-textMuted uppercase font-semibold">IRN Number</div>
                  <div className="text-sm font-mono break-all mt-1">{note.irnRecord.irnNumber}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase font-semibold">Status</div>
                  <div className={`text-sm font-bold mt-1 ${note.irnRecord.status === "ACTIVE" ? "text-success" : "text-danger"}`}>
                    {note.irnRecord.status}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase font-semibold">Ack No & Date</div>
                  <div className="text-sm mt-1">{note.irnRecord.ackNumber} ({formatDate(note.irnRecord.ackDate)})</div>
                </div>
                {note.irnRecord.signedInvoice && (
                  <div className="col-span-2">
                    <div className="text-xs text-textMuted uppercase font-semibold">Signed Invoice</div>
                    <div className="text-[10px] bg-white p-2 border border-border mt-1 font-mono break-all max-h-20 overflow-y-auto">
                      {note.irnRecord.signedInvoice}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="table-actions">
            <IconButton
              icon={<Eye className="h-4 w-4" />}
              tooltip="Preview PDF"
              onClick={openPreview}
              disabled={isCancelled}
              ariaLabel="Preview PDF"
              className="icon-button-eye"
            />
            <IconButton
              icon={<Download className="h-4 w-4" />}
              tooltip={isCancelled ? "Cancelled notes cannot be downloaded" : "Download PDF"}
              onClick={openPdf}
              disabled={isCancelled}
              ariaLabel="Download PDF"
            />
            <IconButton
              icon={<Send className="h-4 w-4" />}
              tooltip={canIssue ? "Issue Credit Note" : "Only draft notes can be issued"}
              onClick={onIssue}
              disabled={!canIssue || saving}
              ariaLabel="Issue Credit Note"
            />
            {canCancel && (
              <IconButton
                icon={<XCircle className="h-4 w-4" />}
                tooltip="Cancel IRN"
                onClick={onCancelIrn}
                disabled={saving}
                ariaLabel="Cancel IRN"
              />
            )}
            {isDraft && (
              <IconButton
                icon={<Trash2 className="h-4 w-4" />}
                tooltip="Delete"
                onClick={onDelete}
                disabled={saving}
                ariaLabel="Delete"
              />
            )}
          </div>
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
                    <input className="input mt-2" type="date" placeholder="e.g., 2026-02-11" value={form.creditNoteDate || ""} onChange={(e) => setForm({ ...form, creditNoteDate: e.target.value })} />
                    {fieldErrors.creditNoteDate && <div className="form-error mt-1">{fieldErrors.creditNoteDate}</div>}
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">PO Number</label>
                    <input className="input mt-2" placeholder="e.g., PO-2026-001" value={form.poNumber || ""} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} />
                    {fieldErrors.poNumber && <div className="form-error mt-1">{fieldErrors.poNumber}</div>}
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">PO Date</label>
                    <input className="input mt-2" type="date" placeholder="e.g., 2026-02-11" value={form.poDate || ""} onChange={(e) => setForm({ ...form, poDate: e.target.value })} />
                    {fieldErrors.poDate && <div className="form-error mt-1">{fieldErrors.poDate}</div>}
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Base Amount</label>
                    <input className="input mt-2" type="number" placeholder="e.g., 50000" value={form.baseAmount || 0} onChange={(e) => setForm({ ...form, baseAmount: Number(e.target.value) })} />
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
                    <input className="input mt-2" type="number" placeholder="e.g., 18" value={form.gstRate || 0} onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })} />
                    {fieldErrors.gstRate && <div className="form-error mt-1">{fieldErrors.gstRate}</div>}
                  </div>
                </div>
                {exceedsRemaining && (
                  <div className="form-error mt-2">Exceeds invoice taxable balance</div>
                )}

                <div className="flex gap-3">
                  <button className="btn-save" onClick={onSave} disabled={saving || exceedsRemaining}>
                    {saving ? <div className="spinner" /> : null}
                    Save Draft
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <div className="section-card">
          <div className="section-header">
            <h3 className="section-title text-sm">Adjustment History</h3>
            <div className="text-[10px] text-textMuted uppercase tracking-widest">Applied to Invoices</div>
          </div>
          {(note.adjustments || []).length === 0 ? (
            <div className="mt-4 text-center py-8 bg-gray-50/50 rounded-lg border border-dashed border-border">
              <div className="text-sm text-textMuted">No adjustments applied yet.</div>
            </div>
          ) : (
            <div className="table-responsive mt-4">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice Number</th>
                    <th className="w-32">Date</th>
                    <th className="w-40 text-right">Taxable Adjusted</th>
                    <th className="w-40 text-right">GST Adjusted</th>
                  </tr>
                </thead>
                <tbody>
                  {note.adjustments.map((adj: any, idx: number) => (
                    <tr key={`${adj.invoiceId}-${idx}`}>
                      <td className="font-medium text-textPrimary">{adj.invoiceNumber}</td>
                      <td>{adj.invoiceDate}</td>
                      <td className="text-right font-medium">{formatCurrency(adj.appliedTaxable || 0)}</td>
                      <td className="text-right font-bold text-red-600">{formatCurrency(Number(adj.appliedCgst || 0) + Number(adj.appliedSgst || 0) + Number(adj.appliedIgst || 0))}</td>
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
