"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { PageShell } from "../../../../components/PageShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { useToast } from "../../../../components/ToastProvider";
import { 
  ArrowLeft, 
  Download, 
  Trash2, 
  Eye, 
  History,
  CheckCircle2,
  Clock,
  ExternalLink,
  Save
} from "lucide-react";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { formatDate } from "../../../../lib/dateUtils";
import { DateInput } from "../../../../components/ui/DateInput";

const DOC_PREFIX = "DN-";

function withDNPrefix(value: string) {
  const upper = String(value || "").toUpperCase().trim();
  const suffix = upper.replace(/^DN-?/i, "");
  return `${DOC_PREFIX}${suffix}`;
}

function getSuffix(value: string) {
  return String(value || "").toUpperCase().replace(/^DN-/i, "");
}

const statusBadge = (status: string) => {
  switch (status) {
    case "ISSUED": return "badge badge-success";
    case "CANCELLED": return "badge badge-danger";
    default: return "badge badge-muted";
  }
};

export default function DebitNoteDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/debit-notes/${id}`);
      setNote(data);
      setForm({
        debitNoteNumber: data.debitNoteNumber,
        taxableAmount: Number(data.taxableAmount || 0),
        referenceInvoiceId: data.referenceInvoiceId
      });
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to load debit note", "error");
      router.push("/settings/debit-notes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  async function onSaveDraft() {
    try {
      setFieldErrors({});
      setSaving(true);
      const updated = await apiFetch(`/debit-notes/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...form,
          debitNoteNumber: withDNPrefix(form.debitNoteNumber),
          taxableAmount: Number(form.taxableAmount || 0)
        })
      });
      setNote(updated);
      setDirty(false);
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
    const token = getToken();
    const url = `${API_BASE_URL}/debit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
    if (!confirm("Are you sure you want to delete this draft?")) return;
    try {
      setSaving(true);
      await apiFetch(`/debit-notes/${id}`, { method: "DELETE" });
      toast.push("Debit note deleted.", "success");
      router.push("/settings/debit-notes");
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
  const isCancelled = note.status === "CANCELLED";
  const isEditable = isDraft;

  return (
    <AppShell>
      <PageShell title={note.debitNoteNumber}>
        <div className="space-y-6">
          <div className="section-card">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  {note.debitNoteNumber}
                  {dirty && <span className="ml-2 text-xs font-normal text-amber-600 bg-amber-50 px-1 rounded border border-amber-200">Unsaved Changes</span>}
                </h2>
                <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
                  Linked Invoice: {note.referenceInvoice?.invoiceNumber || "-"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={statusBadge(note.status)}>{note.status}</span>
                {note.irnRecord && (
                  <span className="badge badge-success flex items-center gap-1">
                     <CheckCircle2 className="h-3 w-3" />
                     IRN Generated
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-6">
              <div>
                <label className="text-sm text-textMuted font-medium">Original Invoice</label>
                <div className="mt-2 text-sm">
                  <button 
                    className="input font-bold text-primary hover:underline text-left block w-full px-3 py-2 bg-bgSubtle/50"
                    onClick={() => router.push(`/invoices/${note.referenceInvoiceId}`)}
                  >
                    {note.referenceInvoice?.invoiceNumber || "Linked Invoice"}
                    <ExternalLink className="h-3 w-3 inline ml-2" />
                  </button>
                </div>
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium">Debit Note Number</label>
                <div className="mt-2 flex items-center gap-0">
                  <span className="input inline-flex h-10 min-w-[3.5rem] px-2 items-center justify-center rounded-r-none border-r-0 font-bold bg-bgSubtle text-textMuted">{DOC_PREFIX}</span>
                  <input
                    className="input rounded-l-none uppercase font-semibold"
                    title="Debit Note Number"
                    disabled={!isEditable}
                    value={getSuffix(form.debitNoteNumber || "")}
                    onChange={(e) => { setForm({ ...form, debitNoteNumber: withDNPrefix(e.target.value) }); setDirty(true); }}
                  />
                </div>
                {fieldErrors.debitNoteNumber && <div className="form-error mt-1">{fieldErrors.debitNoteNumber}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium">Document Date</label>
                <DateInput
                  placeholder="e.g., 11-FEB-2026"
                  value={note.createdAt?.slice(0, 10) || ""}
                  disabled={true} 
                  onChange={() => {}}
                />
              </div>
              <div>
                 <label className="text-sm text-textMuted font-medium">Base Taxable Amount Adjustment</label>
                 <input
                   className="input mt-2 font-bold"
                   title="Taxable Amount"
                   type="number"
                   disabled={!isEditable}
                   value={form.taxableAmount ?? ""}
                   onChange={(e) => { setForm({ ...form, taxableAmount: Number(e.target.value) }); setDirty(true); }}
                 />
              </div>
            </div>

            <div className="flex justify-end mt-8">
              <div className="w-full max-w-md p-4 bg-bgSubtle border border-border rounded-xl space-y-2">
                 <div className="flex items-center justify-between text-sm">
                   <span className="text-textMuted">Taxable Adjustment</span>
                   <span className="font-semibold">{formatCurrency(form.taxableAmount || 0)}</span>
                 </div>
                 <div className="flex items-center justify-between text-sm">
                   <span className="text-textMuted">GST Output Liability</span>
                   <span className="font-semibold">{formatCurrency((note.cgst || 0) + (note.sgst || 0) + (note.igst || 0))}</span>
                 </div>
                 <div className="border-t border-border pt-2 flex items-center justify-between text-base font-bold text-primary">
                   <span>Total Debit Amount</span>
                   <span>{formatCurrency(Number(note.taxableAmount || 0) + Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0))}</span>
                 </div>
              </div>
            </div>

            <div className="mt-12">
              <div className="form-section-title">Application History</div>
              <div className="mt-2 mb-4 text-xs text-textMuted">
                 Detailed tracking of where this debit note was adjusted in the system.
              </div>
              
              {note.adjustments && note.adjustments.length > 0 ? (
                 <div className="table-wrap border border-border rounded-xl">
                  <table className="table">
                    <thead className="bg-bgSubtle">
                      <tr>
                        <th className="text-xs uppercase w-12 text-center">#</th>
                        <th className="text-xs uppercase">Invoice Number</th>
                        <th className="text-xs uppercase">Timestamp</th>
                        <th className="text-xs uppercase text-right">Taxable Applied</th>
                        <th className="text-xs uppercase text-right">GST Applied</th>
                        <th className="text-xs uppercase text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {note.adjustments.map((adj: any, idx: number) => (
                        <tr key={idx} className="hover:bg-bgSubtle/50 transition-colors">
                          <td className="text-center font-mono text-xs text-textMuted">{idx + 1}</td>
                          <td>
                            <button 
                              className="text-primary font-bold hover:underline flex items-center gap-1 text-sm" 
                              onClick={() => router.push(`/invoices/${adj.invoiceId}`)}
                            >
                              {adj.invoiceNumber}
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          </td>
                          <td className="text-sm">{new Date(adj.timestamp).toLocaleDateString()}</td>
                          <td className="text-right text-sm font-bold">{formatCurrency(adj.appliedTaxable)}</td>
                          <td className="text-right text-sm font-bold">{formatCurrency(Number(adj.appliedCgst || 0) + Number(adj.appliedSgst || 0) + Number(adj.appliedIgst || 0))}</td>
                          <td className="text-right text-xs text-textMuted">Integrated</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 border border-dashed border-border rounded-xl flex flex-col items-center justify-center text-center bg-bgMuted/5">
                  <Clock className="h-8 w-8 text-textMuted/40 mb-2" />
                  <p className="text-sm text-textMuted font-medium">No application records found.</p>
                  <p className="text-[10px] text-textMuted mt-1">This debit note has not been adjusted against any invoices.</p>
                </div>
              )}
            </div>

            <div className="table-actions mt-12 pt-6 border-t border-border">
              <button className="btn-black" onClick={() => router.push("/settings/debit-notes")}>
                <ArrowLeft className="h-4 w-4" />
                Back to List
              </button>
              <button className="btn-action btn-action-view" onClick={() => router.push(`/settings/debit-notes/${id}/preview`)} disabled={isCancelled}>
                <Eye className="h-4 w-4" />
                Preview State
              </button>
              <button className="btn-action btn-action-create" onClick={openPdf} disabled={isCancelled}>
                <Download className="h-4 w-4" />
                Download PDF
              </button>
              {isDraft && (
                <>
                  <button className="btn-action btn-action-delete" onClick={onDelete} disabled={saving}>
                    <Trash2 className="h-4 w-4" />
                    Delete Draft
                  </button>
                  <button className="btn-action btn-action-save" onClick={onSaveDraft} disabled={saving || !dirty}>
                    <Save className="h-4 w-4" />
                    {saving ? "Updating..." : "Update Draft"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </PageShell>
    </AppShell>
  );
}
