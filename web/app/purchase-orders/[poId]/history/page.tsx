"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { useToast } from "../../../../components/ToastProvider";
import { ArrowLeft, ChevronDown, ChevronUp, Clock } from "lucide-react";
import { formatDate } from "../../../../lib/dateUtils";

export default function PurchaseOrderHistoryPage() {
  const params = useParams();
  const router = useRouter();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [amendments, setAmendments] = useState<any[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    setPo(data);
    const amendmentData = await apiFetch<any[]>(`/purchase-orders/${poId}/amendments`);
    const sorted = (amendmentData || []).sort((a, b) => (a.amendmentNumber || 0) - (b.amendmentNumber || 0));
    setAmendments(sorted);
    if (sorted.length > 0) {
      setOpenId(sorted[sorted.length - 1].poId);
    }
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
        <div className="section-card">
          <div className="section-header">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-600">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <div className="text-xl font-semibold text-gray-900">Amendment History</div>
                <div className="text-sm text-textMuted">Timeline for PO: <span className="font-medium text-gray-900">{po.poNumber}</span></div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm text-textMuted">Vendor / Account</div>
              <div className="text-base font-semibold text-gray-900">{po.account?.companyName || "-"}</div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            className="btn-black"
            type="button"
            onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
          >
            <ArrowLeft className="h-4 w-4 text-white" />
            Back to PO
          </button>
        </div>

        <div className="section-card">
          <div className="section-title">Amendment Timeline</div>
          {amendments.length === 0 ? (
            <div className="text-sm text-textMuted mt-2">No amendments recorded.</div>
          ) : (
            <div className="mt-4 space-y-3">
              {amendments.map((entry, index) => {
                const isOpen = openId === entry.poId;
                const label = entry.amendmentNumber === 0 ? "Original" : `Amendment ${entry.amendmentNumber}`;
                const badgeClass = entry.amendmentNumber === 0 ? "badge badge-success" : "badge badge-primary";
                const cumulativeTotal = amendments
                  .slice(0, index + 1)
                  .reduce((sum, row) => sum + Number(row.totalAmount || 0), 0);
                return (
                  <div key={entry.poId} className="rounded-md border border-border">
                    <button
                      type="button"
                      className={`w-full px-4 py-3 flex items-center justify-between transition-colors ${isOpen ? "bg-accent/50" : "bg-white hover:bg-accent/30"}`}
                      onClick={() => setOpenId(isOpen ? null : entry.poId)}
                    >
                      <div className="flex items-center gap-4 text-left">
                        <span className={entry.amendmentNumber === 0 ? "badge-original" : "badge-amendment"}>
                          {label}
                        </span>
                        <span className="text-sm font-medium">
                          {formatDate(entry.validFrom)} → {formatDate(entry.validTo)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-primary">{formatCurrency(cumulativeTotal)}</span>
                        {isOpen ? <ChevronUp className="h-4 w-4 text-textMuted" /> : <ChevronDown className="h-4 w-4 text-textMuted" />}
                      </div>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4">
                        <div className="mt-3 text-sm text-textMuted flex items-center justify-between">
                          <span>This {label} Amount</span>
                          <span className="font-semibold text-textPrimary">{formatCurrency(entry.totalAmount || 0)}</span>
                        </div>
                        <div className="mt-4 table-wrap">
                          <table className="table table-auto">
                            <thead>
                              <tr>
                                <th>Service Type</th>
                                <th>Billing Type</th>
                                <th className="amount-cell">Rate</th>
                                <th>Qty</th>
                                <th className="amount-cell">Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(entry.items || []).length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="text-center text-sm text-textMuted">No services listed.</td>
                                </tr>
                              ) : (
                                (entry.items || []).map((item: any, idx: number) => (
                                  <tr key={`${entry.poId}-${idx}`}>
                                    <td>{item.serviceName}</td>
                                    <td>
                                      <span className={
                                        item.billingType === "MONTHLY_FEE"
                                          ? "badge badge-monthly"
                                          : item.billingType === "ONE_TIME"
                                            ? "badge badge-one-time"
                                            : item.billingType === "REIMBURSEMENT_LIMIT"
                                              ? "badge badge-limit"
                                              : "badge badge-muted"
                                      }>
                                        {item.billingType || "-"}
                                      </span>
                                    </td>
                                    <td className="amount-cell">{formatCurrency(item.unitPrice || 0)}</td>
                                    <td>{item.quantity}</td>
                                    <td className="amount-cell">{formatCurrency(item.total || 0)}</td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
