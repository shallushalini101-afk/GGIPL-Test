"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { IconButton } from "../../../../components/ui/IconButton";
import { ArrowLeft, Download, Pencil, RotateCcw, Send, Trash2, XCircle } from "lucide-react";
import { formatDate } from "../../../../lib/dateUtils";

export default function TravelInvoicePreviewPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const buildPdfUrl = () => {
    const token = getToken();
    const base = `${API_BASE_URL}/travel-invoices/${id}/pdf?ts=${Date.now()}`;
    return token ? `${base}&token=${encodeURIComponent(token)}` : base;
  };

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/travel-invoices/${id}`);
    setInvoice(data);
    setPreviewUrl(buildPdfUrl());
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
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
    if (!confirm("Generate IRN for this travel invoice?")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      setInvoice(updated);
      toast.push("IRN generated.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to generate IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onCancel() {
    if (!confirm("Cancel IRN for this travel invoice?")) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-invoices/${id}/cancel`, { method: "POST" });
      await load();
      toast.push("IRN cancelled.", "success");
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
              <div className="text-sm text-textMuted">{invoice.trNumber}</div>
              {(() => {
                const status = invoice.status || "-";
                let cls = "badge badge-muted";
                if (status === "SUBMITTED" || status === "IRN_GENERATED") cls = "badge badge-irn-generated";
                else if (status === "CANCELLED") cls = "badge badge-cancelled";
                return (
                  <div className="flex items-center gap-2">
                    <span className={cls}>{status}</span>
                    {cancelInfo.isOpen && (status === "SUBMITTED" || status === "IRN_GENERATED") && (
                      <span className="text-[10px] text-textMuted flex items-center gap-1">
                        <XCircle className="h-3 w-3 text-danger" />
                        {cancelInfo.message}
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="table-actions">
              <IconButton
                icon={<ArrowLeft className="h-4 w-4" />}
                tooltip="Back to List"
                onClick={() => router.push("/tr-invoices")}
                ariaLabel="Back to List"
              />
              <IconButton
                icon={<Pencil className="h-4 w-4" />}
                tooltip="Edit Invoice"
                onClick={() => router.push(`/travel-invoices/${id}?edit=1`)}
                ariaLabel="Edit Invoice"
              />
              {/* <IconButton
                icon={<RotateCcw className="h-4 w-4" />}
                tooltip="Refresh Preview"
                onClick={() => setPreviewUrl(buildPdfUrl())}
                ariaLabel="Refresh Preview"
              /> */}
              <IconButton
                icon={<Send className="h-4 w-4" />}
                tooltip={invoice.irnRecord?.status === "ACTIVE" ? "IRN already generated" : "Generate e-Invoice"}
                onClick={onIssueIrn}
                ariaLabel="Generate e-Invoice"
                disabled={saving || invoice.irnRecord?.status === "ACTIVE" || invoice.status === "CANCELLED"}
              />
              <IconButton
                icon={<XCircle className="h-4 w-4" />}
                tooltip={invoice.status === "CANCELLED" ? "Invoice is cancelled" : cancelInfo.message}
                onClick={onCancel}
                ariaLabel="Cancel IRN"
                disabled={saving || !cancelInfo.isOpen || invoice.status === "CANCELLED"}
              />
              <IconButton
                icon={<Download className="h-4 w-4" />}
                tooltip="Print / Save as PDF"
                onClick={openPdf}
                ariaLabel="Print / Save as PDF"
              />
              <IconButton
                icon={<Trash2 className="h-4 w-4" />}
                tooltip="Delete"
                onClick={onDelete}
                ariaLabel="Delete"
                disabled={invoice.status !== "DRAFT" || !!invoice.irn}
              />
            </div>
          </div>
          {invoice.irnRecord && (
            <div className="mt-4 p-4 border border-border rounded-md bg-bgSubtle">
              <div className="text-sm font-semibold text-textMuted mb-2">IRN Details</div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-textMuted uppercase">IRN</div>
                  <div className="text-sm break-all font-mono">{invoice.irnRecord.irnNumber}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase">Signed QR</div>
                  <div className="text-sm break-all font-mono truncate">{invoice.irnRecord.signedQr || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase">Ack No</div>
                  <div className="text-sm">{invoice.irnRecord.ackNumber || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase">Ack Date</div>
                  <div className="text-sm">{invoice.irnRecord.ackDate ? formatDate(invoice.irnRecord.ackDate) : "-"}</div>
                </div>
              </div>
            </div>
          )}
          <div className="mt-4">
            <iframe
              title="Travel Invoice Preview"
              src={previewUrl}
              className="h-[78vh] w-full rounded-md border border-border bg-white"
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
