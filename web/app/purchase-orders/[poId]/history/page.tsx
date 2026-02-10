"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { useToast } from "../../../../components/ToastProvider";

export default function PurchaseOrderHistoryPage() {
  const params = useParams();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [amendments, setAmendments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    setPo(data);
    const amendmentData = await apiFetch<any[]>(`/purchase-orders/${poId}/amendments`);
    setAmendments(amendmentData || []);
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
        <div className="section-card space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="section-title">PO History</div>
              <div className="text-sm text-textMuted">{po.poNumber} • {po.account?.companyName || "-"}</div>
            </div>
            <button
              className="btn-ghost"
              type="button"
              onClick={() => { window.location.href = `/purchase-orders/${po.id}`; }}
            >
              Back to PO
            </button>
          </div>
        </div>

        <div className="section-card">
          <div className="section-title">Amendment Timeline</div>
          {amendments.length === 0 ? (
            <div className="text-sm text-textMuted mt-2">No amendments recorded.</div>
          ) : (
            <div className="mt-3 space-y-3">
              {amendments.map((entry) => {
                const statusClass =
                  entry.status === "AMENDED_ACTIVE"
                    ? "badge badge-success"
                    : "badge badge-muted";
                const statusLabel =
                  entry.status === "AMENDED_ACTIVE"
                    ? "Active"
                    : "Original";
                return (
                  <div key={entry.poId} className="flex items-center justify-between border border-border rounded-md p-3">
                    <div>
                      <div className="text-xs text-textMuted">{entry.type === "ORIGINAL" ? "Original" : "Amendment"}</div>
                      <div className="text-sm">
                        {(entry.validFrom ? String(entry.validFrom).slice(0, 10) : "-")} – {(entry.validTo ? String(entry.validTo).slice(0, 10) : "-")}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        className="btn-ghost"
                        type="button"
                        onClick={() => {
                          if (po.projectStatus === "CANCELLED") {
                            toast.push("Project is cancelled.", "error");
                            return;
                          }
                          if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(entry.status)) {
                            toast.push("Only ORIGINAL or AMENDED_ACTIVE POs can be invoiced.", "error");
                            return;
                          }
                          window.location.href = `/invoices?poId=${entry.poId}`;
                        }}
                      >
                        Create Invoice
                      </button>
                      <div className="text-right">
                        <div className="text-sm">{formatCurrency(entry.totalAmount || 0)}</div>
                        <span className={statusClass}>{statusLabel}</span>
                      </div>
                    </div>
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
