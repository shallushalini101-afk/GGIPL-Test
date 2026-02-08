"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { FileText } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";

const statusBadge = (status: string) => {
  if (status === "IRN_GENERATED") return "badge badge-success";
  if (status === "SUBMITTED") return "badge badge-warning";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function InvoiceDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/invoices/${id}`);
    setInvoice(data);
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

  async function onCancel() {
    if (!confirm("Cancel IRN for this invoice?")) return;
    try {
      setSaving(true);
      await apiFetch(`/invoices/${id}/cancel`, { method: "POST" });
      await load();
      toast.push("IRN cancelled.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onSubmitIrn() {
    if (invoice?.status !== "DRAFT") {
      toast.push("Cannot issue: not in draft.", "error");
      return;
    }
    try {
      setSaving(true);
      const updated = await apiFetch(`/invoices/${id}/submit`, { method: "POST" });
      setInvoice(updated);
      toast.push("IRN submitted.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to submit IRN.", "error");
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

  const canCancel = invoice.status === "IRN_GENERATED" && invoice.irnRecord?.irnNumber;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{invoice.invoiceNumber}</h2>
              <div className="text-sm text-textMuted">PO: {invoice.purchaseOrder?.poNumber || "-"}</div>
            </div>
            <span className={statusBadge(invoice.status)}>{invoice.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">Invoice Date</div>
              <div className="text-base">{invoice.invoiceDate?.slice(0, 10)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Employee</div>
              <div className="text-base">{invoice.employee?.name || "-"}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Subtotal</div>
              <div className="text-base">{formatCurrency(invoice.subtotal || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total</div>
              <div className="text-base">{formatCurrency(invoice.total || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">CGST / SGST / IGST</div>
              <div className="text-base">
                {formatCurrency(invoice.cgst || 0)} / {formatCurrency(invoice.sgst || 0)} / {formatCurrency(invoice.igst || 0)}
              </div>
            </div>
          </div>

          {invoice.irnRecord && (
            <div className="section-card bg-bgSubtle">
              <div className="text-sm text-textMuted">IRN Details</div>
              <div className="grid grid-cols-2 gap-4 mt-2">
                <div>
                  <div className="text-sm text-textMuted">IRN</div>
                  <div className="text-base break-all">{invoice.irnRecord.irnNumber}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Signed QR</div>
                  <div className="text-base break-all">{invoice.irnRecord.signedQr || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack No</div>
                  <div className="text-base">{invoice.irnRecord.ackNumber || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack Date</div>
                  <div className="text-base">{invoice.irnRecord.ackDate?.slice(0, 10) || "-"}</div>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button className="btn-view" type="button" onClick={openPdf} disabled={invoice.status === "CANCELLED"}>
              <FileText className="h-4 w-4" />
              Download PDF
            </button>
            <button className="btn-save" type="button" onClick={onSubmitIrn} disabled={saving}>
              {saving ? <div className="spinner" /> : null}
              Submit IRN
            </button>
            {canCancel && (
              <button className="btn-warn" type="button" onClick={onCancel} disabled={saving}>
                {saving ? <div className="spinner" /> : null}
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
