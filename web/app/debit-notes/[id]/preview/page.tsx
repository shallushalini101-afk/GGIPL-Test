"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { ArrowLeft, Download, FileSpreadsheet, Pencil, Send, Trash2, XCircle } from "lucide-react";
import { CancellationModal } from "../../../../components/CancellationModal";

export default function DebitNotePreviewPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const toast = useToast();

  const buildPdfUrl = () => {
    const token = getToken();
    const base = `${API_BASE_URL}/debit-notes/${id}/pdf?ts=${Date.now()}`;
    return token ? `${base}&token=${encodeURIComponent(token)}` : base;
  };

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/debit-notes/${id}`);
    setNote(data);
    setPreviewUrl(buildPdfUrl());
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/debit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function downloadExcel() {
    const token = getToken();
    const url = `${API_BASE_URL}/debit-notes/${id}/excel`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
    if (note?.status !== "DRAFT") {
      toast.push("Invoice already issued, cannot delete", "error");
      return;
    }
    if (!confirm("Delete this debit note?")) return;
    try {
      await apiFetch(`/debit-notes/${id}`, { method: "DELETE" });
      toast.push("Debit note deleted.", "success");
      router.push("/debit-notes");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete debit note.", "error");
    }
  }

  async function onSubmitIrn() {
    if (!note || note.status !== "DRAFT" || note.irnRecord) {
      toast.push("Only draft notes can be submitted", "error");
      return;
    }
    if (!confirm("Generate IRN for this debit note?")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/debit-notes/${id}/submit-irn`, { method: "POST" });
      setNote(updated);
      setPreviewUrl(buildPdfUrl()); // Refresh preview
      toast.push("IRN generated successfully.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to submit IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  function onCancelClick() {
    setShowCancelModal(true);
  }

  async function handleCancelSubmit(reason: string) {
    try {
      setSaving(true);
      await apiFetch(`/debit-notes/${id}/cancel-irn`, {
        method: "POST",
        body: JSON.stringify({ reasonCode: "1", remark: reason })
      });
      await load();
      setPreviewUrl(buildPdfUrl()); // Refresh preview
      toast.push("IRN cancelled successfully.", "success");
      setShowCancelModal(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  const getCancelWindowInfo = () => {
    if (!note?.irnRecord || note.irnRecord.status !== "ACTIVE") return { isOpen: false, message: "Active IRN not found" };
    if (!note.irnRecord.ackDate) return { isOpen: true, message: "Ready for cancellation" };

    const ackDate = new Date(note.irnRecord.ackDate);
    const diffHours = (Date.now() - ackDate.getTime()) / (1000 * 60 * 60);
    const remaining = Math.max(0, 24 - diffHours);

    if (diffHours > 24) return { isOpen: false, message: "Cancellation window expired (24h)" };
    return { isOpen: true, message: `Window open (${Math.floor(remaining)}h remaining)` };
  };

  const cancelInfo = getCancelWindowInfo();

  if (loading || !note) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="text-lg font-semibold">Debit Note Preview</div>
              <div className="text-sm text-textMuted">{note.debitNoteNumber}</div>
              {(() => {
                const status = note.status || "-";
                let cls = "badge badge-muted";
                if (status === "ISSUED" || status === "IRN_GENERATED") cls = "badge badge-irn-generated";
                else if (status === "CANCELLED") cls = "badge badge-cancelled";
                return (
                  <div className="flex items-center gap-2">
                    <span className={cls}>{status}</span>
                    {cancelInfo.isOpen && (status === "ISSUED" || status === "IRN_GENERATED") && (
                      <span className="text-[10px] text-textMuted flex items-center gap-1">
                        <XCircle className="h-3 w-3 text-danger" />
                        {cancelInfo.message}
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="table-actions flex-wrap">
              <button className="btn-black" type="button" onClick={() => { router.push("/debit-notes"); }}>
                <ArrowLeft className="h-4 w-4" />
                Back to List
              </button>
              <button className="btn-action btn-action-edit" type="button" onClick={() => { router.push(`/debit-notes/${id}`); }}>
                <Pencil className="h-4 w-4" />
                Edit Debit Note
              </button>
              <button
                className="btn-action btn-action-irn"
                type="button"
                onClick={onSubmitIrn}
                disabled={saving || note.irnRecord?.status === "ACTIVE" || note.status === "CANCELLED"}
                title={note.irnRecord?.status === "ACTIVE" ? "IRN already generated" : "Generate e-Invoice"}
              >
                <Send className="h-4 w-4" />
                Generate e-Invoice
              </button>
              <button
                className="btn-action btn-action-delete"
                type="button"
                onClick={onCancelClick}
                disabled={saving || !cancelInfo.isOpen || note.status === "CANCELLED"}
                title={note.status === "CANCELLED" ? "Note is cancelled" : cancelInfo.message}
              >
                <XCircle className="h-4 w-4" />
                Cancel IRN
              </button>
              <button className="btn-action btn-action-create" type="button" onClick={openPdf}>
                <Download className="h-4 w-4" />
                Print / Save as PDF
              </button>
              <button className="btn-action btn-action-excel" type="button" onClick={downloadExcel}>
                <FileSpreadsheet className="h-4 w-4" />
                Export to Excel
              </button>
              <button
                className="btn-action btn-action-delete"
                type="button"
                onClick={onDelete}
                disabled={note.status !== "DRAFT"}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </div>
          </div>
          <div className="mt-4">
            <iframe
              title="Debit Note Preview"
              src={previewUrl}
              className="h-[78vh] w-full rounded-md border border-border bg-white"
            />
          </div>
        </div>
      </div>
      <CancellationModal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        onSubmit={handleCancelSubmit}
        isProcessing={saving}
        title="Cancel Debit Note IRN"
        description="Are you sure you want to cancel this e-Invoice? This will mark the IRN as cancelled on the government portal. This action cannot be undone."
      />
    </AppShell>
  );
}
