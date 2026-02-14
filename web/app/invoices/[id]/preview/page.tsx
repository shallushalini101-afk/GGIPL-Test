"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { IconButton } from "../../../../components/ui/IconButton";
import { ArrowLeft, Download, Eye, Pencil, RotateCcw, Send, Trash2, XCircle } from "lucide-react";

export default function InvoicePreviewPage() {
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
    const base = `${API_BASE_URL}/invoices/${id}/pdf?ts=${Date.now()}`;
    return token ? `${base}&token=${encodeURIComponent(token)}` : base;
  };

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/invoices/${id}`);
    setInvoice(data);
    setPreviewUrl(buildPdfUrl());
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
    if (!invoice) return;
    const canDelete = invoice.status === "DRAFT" && !invoice.irnRecord;
    if (!canDelete) {
      toast.push("Cannot delete invoice once IRN is issued or cancelled", "error");
      return;
    }
    if (!confirm("Delete this invoice?")) return;
    try {
      await apiFetch(`/invoices/${id}`, { method: "DELETE" });
      toast.push("Invoice deleted.", "success");
      router.push("/invoices");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete invoice.", "error");
    }
  }

  async function onSubmitIrn() {
    if (!invoice || invoice.status !== "DRAFT" || invoice.irnRecord) {
      toast.push("Only draft invoices can be submitted", "error");
      return;
    }
    if (!confirm("Generate IRN for this invoice?")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/invoices/${id}/submit-irn`, { method: "POST" });
      setInvoice(updated);
      setPreviewUrl(buildPdfUrl()); // Refresh preview
      toast.push("IRN generated successfully.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to Submit IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onCancel() {
    const reason = prompt("Enter cancellation reason:");
    if (!reason) return;

    if (!confirm("Are you sure you want to cancel this IRN? This action cannot be undone.")) return;
    try {
      setSaving(true);
      await apiFetch(`/invoices/${id}/cancel-irn`, {
        method: "POST",
        body: JSON.stringify({ reasonCode: "1", remark: reason })
      });
      await load();
      setPreviewUrl(buildPdfUrl()); // Refresh preview
      toast.push("IRN cancelled successfully.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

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
              <div className="text-lg font-semibold">Invoice Preview</div>
              <div className="text-sm text-textMuted">{invoice.invoiceNumber}</div>
              {(() => {
                const status = invoice.status || "-";
                let cls = "badge badge-muted";
                if (status === "IRN_GENERATED") cls = "badge badge-irn-generated";
                else if (status === "SUBMITTED") cls = "badge badge-success";
                else if (status === "CANCELLED") cls = "badge badge-cancelled";
                return <span className={cls}>{status}</span>;
              })()}
            </div>
            <div className="table-actions">
              <IconButton
                icon={<ArrowLeft className="h-4 w-4" />}
                tooltip="Back to List"
                onClick={() => router.push("/invoices")}
                ariaLabel="Back to List"
              />
              <IconButton
                icon={<Pencil className="h-4 w-4" />}
                tooltip="Edit Invoice"
                onClick={() => router.push(`/invoices/${id}`)}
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
                onClick={onSubmitIrn}
                ariaLabel="Generate e-Invoice"
                disabled={saving || invoice.irnRecord?.status === "ACTIVE" || invoice.status === "CANCELLED"}
              />
              <IconButton
                icon={<XCircle className="h-4 w-4" />}
                tooltip="Cancel IRN"
                onClick={onCancel}
                ariaLabel="Cancel IRN"
                disabled={saving || invoice.irnRecord?.status !== "ACTIVE" || invoice.status === "CANCELLED"}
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
                disabled={invoice.status !== "DRAFT" || invoice.irnRecord}
              />
            </div>
          </div>
          <div className="mt-4">
            <iframe
              title="Invoice Preview"
              src={previewUrl}
              className="h-[78vh] w-full rounded-md border border-border bg-white"
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
