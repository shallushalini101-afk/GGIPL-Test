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
  Save,
  Plus
} from "lucide-react";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { formatDate } from "../../../../lib/dateUtils";
import { DateInput } from "../../../../components/ui/DateInput";
import { Autocomplete } from "../../../../components/ui/Autocomplete";

const DOC_PREFIX = "CN-";

function withCNPrefix(value: string) {
  const upper = String(value || "").toUpperCase().trim();
  const suffix = upper.replace(/^CN-?/i, "");
  return `${DOC_PREFIX}${suffix}`;
}

function getSuffix(value: string) {
  return String(value || "").toUpperCase().replace(/^CN-/i, "");
}

const statusBadge = (status: string) => {
  switch (status) {
    case "ISSUED": return "badge badge-success";
    case "CANCELLED": return "badge badge-danger";
    default: return "badge badge-muted";
  }
};

export default function CreditNoteDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const [data, posData] = await Promise.all([
        apiFetch<any>(`/credit-notes/${id}`),
        apiFetch<any[]>("/purchase-orders")
      ]);
      setNote(data);
      setPos(posData);
      setForm({
        creditNoteNumber: data.creditNoteNumber,
        creditNoteDate: data.creditNoteDate?.slice(0, 10),
        poNumber: data.poNumber,
        baseAmount: Number(data.taxableAmount || 0),
        gstType: Number(data.igst || 0) > 0 ? "IGST" : "CGST_SGST",
        gstRate: Number(data.taxableAmount) > 0 
          ? ((Number(data.cgst || 0) + Number(data.sgst || 0) + Number(data.igst || 0)) / Number(data.taxableAmount)) * 100 
          : 0,
        reason: data.reason || "",
        items: data.items || []
      });
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to load credit note", "error");
      router.push("/settings/credit-notes");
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
      const updated = await apiFetch(`/credit-notes/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...form,
          creditNoteNumber: withCNPrefix(form.creditNoteNumber),
          baseAmount: Number(form.baseAmount || 0),
          gstRate: Number(form.gstRate || 0)
        })
      });
      setNote(updated);
      setDirty(false);
      toast.push("Credit note updated successfully.", "success");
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

  const poLabel = (po: any) => {
    const project = po.projectName || (po.poTitles || [])[0] || "";
    const employees = (po.employees || [])
      .map((pe: any) => pe.employee?.name || pe.employeeId)
      .filter(Boolean)
      .join(", ");
    const parts = [po.poNumber, project, employees].filter(Boolean);
    return parts.join(" - ");
  };

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/credit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
    if (!confirm("Are you sure you want to delete this draft credit note?")) return;
    try {
      setSaving(true);
      await apiFetch(`/credit-notes/${id}`, { method: "DELETE" });
      toast.push("Credit note deleted.", "success");
      router.push("/settings/credit-notes");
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
  const isEditable = isDraft;

  return (
    <AppShell>
      <PageShell 
        title={note.creditNoteNumber} 
      >
        <div className="space-y-6">
          <div className="section-card">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  {note.creditNoteNumber}
                  {dirty && <span className="ml-2 text-xs font-normal text-amber-600 bg-amber-50 px-1 rounded border border-amber-200">Unsaved Changes</span>}
                </h2>
                <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
                  Linked Invoice: {note.invoice?.invoiceNumber || "-"}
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
                <label className="text-sm text-textMuted font-medium">Original PO Number</label>
                <div className="mt-2 text-sm">
                  <Autocomplete
                    options={pos.map(p => ({
                      id: p.poNumber,
                      label: poLabel(p),
                      subLabel: p.totalAmount ? `Total: ${formatCurrency(p.totalAmount)}` : undefined
                    }))}
                    value={form.poNumber || ""}
                    onChange={(val) => {
                      setForm({ ...form, poNumber: val });
                      setDirty(true);
                    }}
                    onInputChange={(val) => {
                      setForm({ ...form, poNumber: val });
                      setDirty(true);
                    }}
                    placeholder="Type to search or paste and enter PO number..."
                    freeText
                    disabled={!isEditable}
                  />
                </div>
              </div>
              <div>
                <label className="text-sm text-textMuted">Credit Note Number</label>
                <div className="mt-2 flex items-center gap-0">
                  <span className="input inline-flex h-10 min-w-[3.5rem] px-2 items-center justify-center rounded-r-none border-r-0 font-bold bg-bgSubtle text-textMuted">{DOC_PREFIX}</span>
                  <input
                    className="input rounded-l-none uppercase font-semibold"
                    title="Credit Note Number"
                    disabled={!isEditable}
                    value={getSuffix(form.creditNoteNumber || "")}
                    onChange={(e) => { setForm({ ...form, creditNoteNumber: withCNPrefix(e.target.value) }); setDirty(true); }}
                  />
                </div>
                {fieldErrors.creditNoteNumber && <div className="form-error mt-1">{fieldErrors.creditNoteNumber}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted font-medium">Credit Note Date</label>
                <DateInput
                  placeholder="e.g., 11-FEB-2026"
                  value={form.creditNoteDate || ""}
                  disabled={!isEditable}
                  onChange={(val) => { setForm({ ...form, creditNoteDate: val }); setDirty(true); }}
                />
                {fieldErrors.creditNoteDate && <div className="form-error mt-1">{fieldErrors.creditNoteDate}</div>}
              </div>
              <div>
                 <label className="text-sm text-textMuted">Reason for Issuance</label>
                 <input
                   className="input mt-2"
                   title="Reason"
                   placeholder="e.g. Sales return, rate correction..."
                   disabled={!isEditable}
                   value={form.reason || ""}
                   onChange={(e) => { setForm({ ...form, reason: e.target.value }); setDirty(true); }}
                 />
              </div>
            </div>

            <div className="mt-8">
              <div className="section-header border-b pb-2 mb-4">
                <h3 className="section-title text-sm">Amount & Tax</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 <div>
                    <label className="text-sm text-textMuted">Base Taxable Amount</label>
                    <input
                      className="input mt-2 font-bold"
                      title="Base Amount"
                      type="number"
                      disabled={!isEditable}
                      value={form.baseAmount ?? ""}
                      onChange={(e) => { setForm({ ...form, baseAmount: Number(e.target.value) }); setDirty(true); }}
                    />
                 </div>
                 <div>
                    <label className="text-sm text-textMuted">Tax Type</label>
                    <select
                      className="input mt-2"
                      title="Select Tax Type"
                      disabled={!isEditable}
                      value={form.gstType}
                      onChange={(e) => { setForm({ ...form, gstType: e.target.value }); setDirty(true); }}
                    >
                      <option value="CGST_SGST">CGST + SGST</option>
                      <option value="IGST">IGST</option>
                    </select>
                 </div>
                 <div>
                    <label className="text-sm text-textMuted">GST Rate (%)</label>
                    <input
                      className="input mt-2"
                      title="GST Rate"
                      type="number"
                      disabled={!isEditable}
                      value={form.gstRate}
                      onChange={(e) => { setForm({ ...form, gstRate: Number(e.target.value) }); setDirty(true); }}
                    />
                 </div>
              </div>
            </div>

            <div className="flex justify-end mt-8">
              <div className="w-full max-w-md p-4 bg-bgSubtle border border-border rounded-xl space-y-2">
                 <div className="flex items-center justify-between text-sm">
                   <span className="text-textMuted">Taxable Value</span>
                   <span className="font-semibold">{formatCurrency(form.baseAmount || 0)}</span>
                 </div>
                 <div className="flex items-center justify-between text-sm">
                   <span className="text-textMuted">GST Output Adjustment</span>
                   <span className="font-semibold">{formatCurrency((note.cgst || 0) + (note.sgst || 0) + (note.igst || 0))}</span>
                 </div>
                 <div className="border-t border-border pt-2 flex items-center justify-between text-base font-bold text-primary">
                   <span>Total Credit Amount</span>
                   <span>{formatCurrency(note.total || 0)}</span>
                 </div>
              </div>
            </div>

            <div className="mt-12">
              <div className="form-section-title">Application History</div>
              <div className="mt-2 mb-4 text-xs text-textMuted">
                 Detailed utilization of this credit note against standard invoices.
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
                        <th className="text-xs uppercase text-right">Balance After</th>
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
                            <div className="text-[10px] text-textMuted">{adj.invoiceDate}</div>
                          </td>
                          <td className="text-sm">{new Date(adj.timestamp).toLocaleDateString()}</td>
                          <td className="text-right text-sm font-bold">{formatCurrency(adj.appliedTaxable)}</td>
                          <td className="text-right text-sm font-bold">{formatCurrency(Number(adj.appliedCgst || 0) + Number(adj.appliedSgst || 0) + Number(adj.appliedIgst || 0))}</td>
                          <td className="text-right text-xs text-textMuted">Tracking enabled</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-bgSubtle/30 font-bold">
                      <tr>
                         <td colSpan={3} className="text-right text-sm">Totals Used</td>
                         <td className="text-right text-sm text-primary">{formatCurrency(note.adjustedTaxableAmount || 0)}</td>
                         <td className="text-right text-sm text-primary">{formatCurrency((note.adjustedCgst || 0) + (note.adjustedSgst || 0) + (note.adjustedIgst || 0))}</td>
                         <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <div className="p-8 border border-dashed border-border rounded-xl flex flex-col items-center justify-center text-center bg-bgMuted/5">
                  <Clock className="h-8 w-8 text-textMuted/40 mb-2" />
                  <p className="text-sm text-textMuted font-medium">No application records found.</p>
                  <p className="text-[10px] text-textMuted mt-1">This credit note has not been utilized against any invoices.</p>
                </div>
              )}
            </div>

            <div className="table-actions mt-12 pt-6 border-t border-border">
              <button className="btn-black" onClick={() => router.push("/settings/credit-notes")}>
                <ArrowLeft className="h-4 w-4" />
                Back to List
              </button>
              <button className="btn-action btn-action-view" onClick={() => router.push(`/settings/credit-notes/${id}/preview`)} disabled={isCancelled}>
                <Eye className="h-4 w-4" />
                Preview PDF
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
                    {saving ? "Saving..." : "Save Changes"}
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
