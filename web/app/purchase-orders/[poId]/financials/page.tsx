"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { useToast } from "../../../../components/ToastProvider";
import { FileText, Wallet, Plane, Plus, Eye, ArrowLeft } from "lucide-react";
import { IconButton } from "../../../../components/ui/IconButton";

function hasTravelService(po: any) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  return (po.items || []).some((item: any) => {
    const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
    return text.includes("travel");
  });
}

export default function PurchaseOrderFinancialsPage() {
  const params = useParams();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [travelInvoices, setTravelInvoices] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    setPo(data);
    const inv = await apiFetch<any[]>(`/invoices?poId=${poId}`);
    setInvoices(inv || []);
    const travelInv = await apiFetch<any[]>(`/travel-invoices`);
    setTravelInvoices((travelInv || []).filter((t) => t.poId === poId));
    const adv = await apiFetch<any[]>(`/travel-advances?poId=${poId}`);
    setAdvances(adv || []);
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

  const standardTotal = invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
  const travelTotal = travelInvoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
  const advanceTotal = advances.reduce((sum, adv) => sum + Number(adv.amount || 0), 0);
  const allowAdvance = hasTravelService(po);

  void toast;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="section-title text-primary">Financial Dashboard</div>
              <div className="text-sm text-textMuted">
                {po.poNumber} | {po.account?.companyName || "-"} | {(po.employees || []).map((pe: any) => pe.employee?.name).filter(Boolean).join(", ") || "-"}
              </div>
            </div>
            <div className="table-actions">
              <IconButton
                icon={<ArrowLeft className="h-4 w-4" />}
                tooltip="Back to PO"
                onClick={() => { window.location.href = `/purchase-orders/${po.id}`; }}
                ariaLabel="Back to PO"
                className="bg-black text-white border-black hover:bg-gray-900 hover:border-gray-900"
              />
              <IconButton
                icon={<Plus className="h-4 w-4" />}
                tooltip={!allowAdvance ? "Advance is available only for POs with Travel service items" : "Record Advance"}
                onClick={() => {
                  if (!allowAdvance) {
                    return;
                  }
                  window.location.href = `/purchase-orders/${po.id}/financials/advance`;
                }}
                disabled={!allowAdvance}
                ariaLabel="Record Advance"
                className="bg-amber-500 text-white border-amber-500 hover:bg-amber-600 hover:border-amber-600"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="section-card border-2 border-red-200">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-2 text-red-700 font-semibold">
                <FileText className="h-4 w-4" />
                Standard Invoices (ES)
              </div>
              <span className="badge badge-danger">Total: {formatCurrency(standardTotal)}</span>
            </div>
            <div className="mt-3 table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Date</th>
                    <th className="amount-cell">Amount</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-textMuted">No standard invoices found.</td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <button className="text-primary underline" type="button" onClick={() => { window.location.href = `/invoices/${inv.id}`; }}>
                            {inv.invoiceNumber}
                          </button>
                        </td>
                        <td>{inv.invoiceDate?.slice(0, 10) || "-"}</td>
                        <td className="amount-cell">{formatCurrency(inv.total || 0)}</td>
                        <td>
                          <div className="table-actions">
                            <IconButton
                              icon={<Eye className="h-4 w-4" />}
                              tooltip="View Invoice"
                              onClick={() => { window.location.href = `/invoices/${inv.id}/preview`; }}
                              ariaLabel="View Invoice"
                              className="icon-button-eye"
                            />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-6">
            <div className="section-card border-2 border-orange-200">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2 text-orange-700 font-semibold">
                  <Wallet className="h-4 w-4" />
                  Advances Given
                </div>
                <span className="badge badge-warning">Total: {formatCurrency(advanceTotal)}</span>
              </div>
              <div className="mt-3 table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Employee</th>
                      <th className="amount-cell">Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {advances.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center text-textMuted">No advances recorded.</td>
                      </tr>
                    ) : (
                      advances.map((adv) => (
                        <tr key={adv.id}>
                          <td>{adv.createdAt?.slice(0, 10) || "-"}</td>
                          <td>{adv.employee?.name || "-"}</td>
                          <td className="amount-cell">{formatCurrency(adv.amount || 0)}</td>
                          <td>{adv.status || "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="section-card border-2 border-sky-200">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2 text-sky-700 font-semibold">
                  <Plane className="h-4 w-4" />
                  Travel Invoices
                </div>
                <span className="badge badge-info">Total: {formatCurrency(travelTotal)}</span>
              </div>
              <div className="mt-3 table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Date</th>
                      <th className="amount-cell">Amount</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {travelInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center text-textMuted">No travel invoices found.</td>
                      </tr>
                    ) : (
                      travelInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td>
                            <button className="text-primary underline" type="button" onClick={() => { window.location.href = `/travel-invoices/${inv.id}`; }}>
                              {inv.trNumber}
                            </button>
                          </td>
                        <td>{inv.invoiceDate?.slice(0, 10) || "-"}</td>
                        <td className="amount-cell">{formatCurrency(inv.total || 0)}</td>
                        <td>
                          <div className="table-actions">
                            <IconButton
                              icon={<Eye className="h-4 w-4" />}
                              tooltip="View Travel Invoice"
                              onClick={() => { window.location.href = `/travel-invoices/${inv.id}/preview`; }}
                              ariaLabel="View Travel Invoice"
                              className="icon-button-eye"
                            />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

    </AppShell>
  );
}
