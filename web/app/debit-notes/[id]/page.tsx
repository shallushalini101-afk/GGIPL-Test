"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { Download, Send, XCircle, Trash2, Eye } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function DebitNoteDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [form, setForm] = useState<any>({ taxableAmount: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/debit-notes/${id}`);
      setNote(data);
      setForm({ taxableAmount: Number(data.taxableAmount || 0) });
      if (data.status === "DRAFT") {
        setShowEdit(false);
      }
    } catch (err: any) {
      toast.push(err.message || "This debit note is cancelled and cannot be opened or deleted", "error");
      router.push("/debit-notes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  async function onIssue() {
    if (note?.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    if (!isDraft) {
      toast.push("Cannot issue: not in draft.", "error");
      return;
    }
    if (!confirm("Issue this debit note? This will generate IRN.")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/debit-notes/${id}/issue`, { method: "POST" });
      setNote(updated);
      toast.push("Debit note issued.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to issue debit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onCancel() {
    if (note?.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    if (!confirm("Cancel IRN for this debit note?")) return;
    try {
      setSaving(true);
      await apiFetch(`/debit-notes/${id}/cancel`, { method: "POST" });
      await load();
      toast.push("IRN cancelled.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onSaveDraft() {
    if (note?.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    try {
      setFieldErrors({});
      setSaving(true);
      const updated = await apiFetch(`/debit-notes/${id}`, { method: "PUT", body: JSON.stringify({ taxableAmount: Number(form.taxableAmount || 0) }) });
      setNote(updated);
      toast.push("Debit note updated.", "success");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return;
      }
      toast.push(err.message || "Failed to update debit note.", "error");
    } finally {
      setSaving(false);
    }
  }

  function openPdf() {
    if (note?.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    const token = getToken();
    const url = `${API_BASE_URL}/debit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openPreview() {
    if (note?.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    router.push(`/debit-notes/${id}/preview`);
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
    if (note?.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    if (note?.status !== "DRAFT") {
      toast.push("Cannot delete after IRN submission", "error");
      return;
    }
    if (!confirm("Delete this debit note?")) return;
    try {
      setSaving(true);
      await apiFetch(`/debit-notes/${id}`, { method: "DELETE" });
      toast.push("Debit note deleted.", "success");
      router.push("/debit-notes");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete debit note.", "error");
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
  const canCancel = note.status === "ISSUED" && note.irn;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{note.debitNoteNumber}</h2>
              <div className="text-sm text-textMuted">
                {formatPoNumber(note.referenceInvoice?.purchaseOrder?.poNumber || note.poNumber || "-")} (
                {note.referenceInvoice?.id ? (
                  <button
                    className="text-primary underline"
                    type="button"
                    onClick={() => { router.push(`/invoices/${note.referenceInvoice.id}`); }}
                  >
                    {formatInvNumber(note.referenceInvoice?.invoiceNumber || note.referenceInvoiceNumber || "-")}
                  </button>
                ) : (
                  formatInvNumber(note.referenceInvoice?.invoiceNumber || note.referenceInvoiceNumber || "-")
                )}
                )
              </div>
            </div>
            <span className={statusBadge(note.status)}>{note.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">Created Date</div>
              <div className="text-base">{note.createdAt?.slice(0, 10)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Invoice IRN</div>
              <div className="text-base">{note.referenceInvoice?.irnRecord?.irnNumber || note.referenceInvoiceIrn || "-"}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Taxable Amount</div>
              <div className="text-base">{formatCurrency(note.taxableAmount || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Available Debit</div>
              <div className="text-base">{formatCurrency(note.total || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total</div>
              <div className="text-base">{formatCurrency(note.total || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">CGST / SGST</div>
              <div className="text-base">
                {formatCurrency(note.cgst || 0)} / {formatCurrency(note.sgst || 0)}
              </div>
            </div>
            <div>
              <div className="text-sm text-textMuted">IGST</div>
              <div className="text-base">{formatCurrency(note.igst || 0)}</div>
            </div>
          </div>

          {note.irn && (
            <div className="section-card bg-bgSubtle">
              <div className="text-sm text-textMuted">IRN Details</div>
              <div className="grid grid-cols-2 gap-4 mt-2">
                <div>
                  <div className="text-sm text-textMuted">IRN</div>
                  <div className="text-base break-all">{note.irn}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Signed QR</div>
                  <div className="text-base break-all">{note.signedQr || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack No</div>
                  <div className="text-base">{note.ackNo || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack Date</div>
                  <div className="text-base">{formatDate(note.ackDate)}</div>
                </div>
              </div>
            </div>
          )}

          <div className="table-actions">
            <IconButton
              icon={<Eye className="h-4 w-4" />}
              tooltip="Preview PDF"
              onClick={openPreview}
              disabled={note.status === "CANCELLED"}
              ariaLabel="Preview PDF"
              className="icon-button-eye"
            />
            <IconButton
              icon={<Download className="h-4 w-4" />}
              tooltip={note.status === "CANCELLED" ? "Cancelled notes cannot be downloaded" : "Download PDF"}
              onClick={openPdf}
              disabled={note.status === "CANCELLED"}
              ariaLabel="Download PDF"
            />
            <IconButton
              icon={<Send className="h-4 w-4" />}
              tooltip={isDraft ? "Issue Debit Note" : "Only draft notes can be issued"}
              onClick={onIssue}
              disabled={!isDraft || saving}
              ariaLabel="Issue Debit Note"
            />
            {canCancel && (
              <IconButton
                icon={<XCircle className="h-4 w-4" />}
                tooltip="Cancel IRN"
                onClick={onCancel}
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

        {isDraft && (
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
                    <label className="text-sm text-textMuted">Taxable Amount</label>
                    <input
                      className="input mt-2"
                      type="number"
                      placeholder="e.g., 25000"
                      value={form.taxableAmount || 0}
                      onChange={(e) => setForm({ ...form, taxableAmount: Number(e.target.value) })}
                    />
                    {fieldErrors.taxableAmount && <div className="form-error mt-1">{fieldErrors.taxableAmount}</div>}
                  </div>
                </div>
                <div className="flex gap-3">
                  <button className="btn-save" type="button" onClick={onSaveDraft} disabled={saving}>
                    {saving ? <div className="spinner" /> : null}
                    Save Draft
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
