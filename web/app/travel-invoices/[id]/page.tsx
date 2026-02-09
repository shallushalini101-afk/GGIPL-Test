"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { Download, Send, XCircle } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function TravelInvoiceDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/travel-invoices/${id}`);
    setInvoice(data);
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

  async function onIssue() {
    if (!canIssue) {
      toast.push("Cannot issue: not in draft.", "error");
      return;
    }
    if (!confirm("Issue this travel invoice? This will generate IRN.")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      setInvoice(updated);
      toast.push("Travel invoice issued.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to issue travel invoice.", "error");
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

  if (loading || !invoice) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  const canIssue = invoice.status === "DRAFT" && !invoice.irn;
  const canCancel = invoice.status === "ISSUED" && invoice.irn;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{invoice.trNumber}</h2>
              <div className="text-sm text-textMuted">PO: {invoice.purchaseOrder?.poNumber || "-"}</div>
            </div>
            <span className={statusBadge(invoice.status)}>{invoice.status || "DRAFT"}</span>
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
          </div>

          {invoice.irn && (
            <div className="section-card bg-bgSubtle">
              <div className="text-sm text-textMuted">IRN Details</div>
              <div className="grid grid-cols-2 gap-4 mt-2">
                <div>
                  <div className="text-sm text-textMuted">IRN</div>
                  <div className="text-base break-all">{invoice.irn}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Signed QR</div>
                  <div className="text-base break-all">{invoice.signedQr || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack No</div>
                  <div className="text-base">{invoice.ackNo || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack Date</div>
                  <div className="text-base">{invoice.ackDate?.slice(0, 10) || "-"}</div>
                </div>
              </div>
            </div>
          )}

          <div className="table-actions">
            <IconButton
              icon={<Download className="h-4 w-4" />}
              tooltip={invoice.status === "CANCELLED" ? "Cancelled invoices cannot be downloaded" : "Download PDF"}
              onClick={openPdf}
              disabled={invoice.status === "CANCELLED"}
              ariaLabel="Download PDF"
            />
            <IconButton
              icon={<Send className="h-4 w-4" />}
              tooltip={canIssue ? "Issue Travel Invoice" : "Only draft invoices can be issued"}
              onClick={onIssue}
              disabled={!canIssue || saving}
              ariaLabel="Issue Travel Invoice"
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
          </div>
        </div>
      </div>
    </AppShell>
  );
}
