"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { ArrowLeft, Download, FileSpreadsheet, Pencil, Send, Trash2, XCircle } from "lucide-react";
import { formatDate } from "../../../../lib/dateUtils";

import { CancellationModal } from "../../../../components/CancellationModal";

function withSPrefix(value: string | undefined) {
  const upper = String(value || "").toUpperCase().trim();
  if (!upper) return "";
  return upper.startsWith("S-") ? upper : `S-${upper.replace(/^S-?/i, "")}`;
}

function normalizeWorkflowStatus(status: string | undefined) {
  if (status === "DRAFT" || status === "SUBMITTED" || status === "PAID" || status === "REJECTED" || status === "CANCELLED") return status;
  return "DRAFT";
}

export default function TravelInvoicePreviewPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const toast = useToast();

  const buildPdfUrl = () => {
    const token = getToken();
    const base = `${API_BASE_URL}/travel-invoices/${id}/pdf?ts=${Date.now()}`;
    return token ? `${base}&token=${encodeURIComponent(token)}` : base;
  };

  async function load() {
    if (!id) {
      toast.push("Invalid travel invoice id.", "error");
      router.replace("/tr-invoices");
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/travel-invoices/${id}`);
      setInvoice(data);
      setPreviewUrl(buildPdfUrl());
    } catch (err: any) {
      toast.push(err?.message || "Failed to load travel invoice preview.", "error");
      router.replace("/tr-invoices");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && id) {
        load();
      }
    };
    const onFocus = () => {
      if (id) load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", onFocus);
    };
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function downloadExcel() {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/excel`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openEdit() {
    const targetId = invoice?.id || id;
    router.push(`/tr-invoices/${targetId}?edit=1`);
  }

  async function onDelete() {
    const canDeleteDraft = String(invoice?.irnStatus || "IRN_DRAFT") === "IRN_DRAFT" && !invoice?.irnRecord;
    if (!canDeleteDraft) {
      toast.push("Cannot delete travel invoice once IRN is issued or cancelled", "error");
      return;
    }
    if (!confirm("Delete this travel invoice?")) return;
    try {
      await apiFetch(`/travel-invoices/${id}`, { method: "DELETE" });
      toast.push("Travel invoice deleted.", "success");
      router.push("/tr-invoices");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete travel invoice.", "error");
    }
  }

  async function onIssueIrn() {
    if (String(invoice?.irnStatus || "IRN_DRAFT") !== "IRN_DRAFT") {
      toast.push(`IRN already ${String(invoice?.irnStatus || "").toLowerCase()}. Generation is not allowed again.`, "error");
      return;
    }
    if (!confirm("Generate IRN for this travel invoice?")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      setInvoice(updated);
      toast.push("IRN generated.", "success");
      setPreviewUrl(buildPdfUrl());
    } catch (err: any) {
      toast.push(err.message || "Failed to generate IRN.", "error");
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
      await apiFetch(`/travel-invoices/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reasonCode: "1", remark: reason }),
      });
      await load();
      toast.push("IRN cancelled.", "success");
      setShowCancelModal(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  const getCancelWindowInfo = () => {
    if (!invoice?.irnRecord || invoice.irnRecord.status !== "ACTIVE") return { isOpen: false, message: "Active IRN not found" };
    if (!invoice.irnRecord.ackDate) return { isOpen: true, message: "Ready for cancellation" };

    const ackDate = new Date(invoice.irnRecord.ackDate);
    const diffHours = (Date.now() - ackDate.getTime()) / (1000 * 60 * 60);
    const remaining = Math.max(0, 24 - diffHours);

    if (diffHours > 24) return { isOpen: false, message: "Cancellation window expired (24h)" };
    return { isOpen: true, message: `Window open (${Math.floor(remaining)}h remaining)` };
  };

  const cancelInfo = getCancelWindowInfo();
  const workflowStatus = normalizeWorkflowStatus(invoice?.internalStatus ?? invoice?.status);
  const canGenerateIrn = String(invoice?.irnStatus || "IRN_DRAFT") === "IRN_DRAFT";

  if (loading || !invoice) {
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
              <div className="text-lg font-semibold">Travel Invoice Preview</div>
              <div className="text-sm text-textMuted">{withSPrefix(invoice.trNumber)}</div>
              {(() => {
                const status = workflowStatus || "-";
                let cls = "badge badge-muted";
                if (status === "SUBMITTED") cls = "badge badge-warning";
                else if (status === "PAID") cls = "badge badge-success";
                else if (status === "REJECTED" || status === "CANCELLED") cls = "badge badge-danger";
                return (
                  <div className="flex items-center gap-2">
                    <span className={cls}>{status}</span>
                    {cancelInfo.isOpen && status === "SUBMITTED" && (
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
              <button className="btn-black" type="button" onClick={() => router.push("/tr-invoices")}>
                <ArrowLeft className="h-4 w-4" />
                Back to List
              </button>
              <button className="btn-action btn-action-edit" type="button" onClick={openEdit}>
                <Pencil className="h-4 w-4" />
                Edit Invoice
              </button>
              <button
                className="btn-action btn-action-irn"
                type="button"
                onClick={onIssueIrn}
                disabled={saving || !canGenerateIrn}
                title={canGenerateIrn ? "Generate e-Invoice" : `IRN already ${String(invoice?.irnStatus || "").toLowerCase()}`}
              >
                <Send className="h-4 w-4" />
                Generate e-Invoice
              </button>
              <button
                className="btn-action btn-action-delete"
                type="button"
                onClick={onCancelClick}
                disabled={saving || !cancelInfo.isOpen}
                title={cancelInfo.message}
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
                disabled={String(invoice?.irnStatus || "IRN_DRAFT") !== "IRN_DRAFT" || Boolean(invoice?.irnRecord)}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </div>
          </div>
          <div className="mt-4">
            <iframe
              title="Travel Invoice Preview"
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
        title="Cancel Travel Invoice IRN"
        description="Are you sure you want to cancel this e-Invoice? This will mark the IRN as cancelled on the government portal. This action cannot be undone."
      />
    </AppShell>
  );
}
