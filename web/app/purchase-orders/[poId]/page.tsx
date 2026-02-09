"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { formatCurrency } from "../../../lib/formatCurrency";

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    setPo(data);
    const inv = await apiFetch<any[]>(`/invoices?poId=${poId}`);
    setInvoices(inv || []);
    setLoading(false);
  }

  useEffect(() => {
    if (poId) load();
  }, [poId]);

  if (loading || !po) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{po.poNumber}</h2>
              <div className="text-sm text-textMuted">{po.account?.companyName || "-"}</div>
            </div>
            <span className={`badge ${po.status === "CLOSED" ? "badge-muted" : "badge-success"}`}>{po.status || "DRAFT"}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">PO Date</div>
              <div className="text-base">{po.poDate?.slice(0, 10) || "-"}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Service Period</div>
              <div className="text-base">
                {(po.startDate?.slice(0, 10) || "-")} – {(po.endDate?.slice(0, 10) || "-")}
              </div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Billing Type</div>
              <div className="text-base">{po.billingType || "-"}</div>
            </div>
            {po.billingType === "REIMBURSEMENT_LIMIT" && (
              <div>
                <div className="text-sm text-textMuted">Reimbursement Limit</div>
                <div className="text-base">{formatCurrency(po.reimbursementLimit || 0)}</div>
              </div>
            )}
            <div>
              <div className="text-sm text-textMuted">PO Amount</div>
              <div className="text-base">{formatCurrency(po.poAmount || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Balance Due</div>
              <div className="text-base">{formatCurrency(po.balanceAmount || 0)}</div>
            </div>
          </div>
        </div>

        <div className="section-card">
          <div className="section-title">PO Items</div>
          <div className="mt-3 table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>HSN/SAC</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>GST %</th>
                  <th className="amount-cell">Total</th>
                </tr>
              </thead>
              <tbody>
                {(po.items || []).map((item: any) => (
                  <tr key={item.id}>
                    <td>{item.description}</td>
                    <td>{item.hsnSac}</td>
                    <td>{item.quantity}</td>
                    <td>{formatCurrency(item.unitPrice || 0)}</td>
                    <td>{Number(item.gstRate || 0)}</td>
                    <td className="amount-cell">{formatCurrency(item.total || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="section-card">
          <div className="section-title">Invoices Generated From This PO</div>
          {invoices.length === 0 ? (
            <div className="text-sm text-textMuted mt-2">No invoices yet.</div>
          ) : (
            <div className="mt-3 table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice Number</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="amount-cell">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <button
                          className="text-primary underline"
                          type="button"
                          onClick={() => { window.location.href = `/invoices/${inv.id}`; }}
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td>{inv.invoiceDate?.slice(0, 10) || "-"}</td>
                      <td>{inv.status || "-"}</td>
                      <td className="amount-cell">{formatCurrency(inv.total || 0)}</td>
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
