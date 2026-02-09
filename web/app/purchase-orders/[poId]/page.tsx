"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { formatCurrency } from "../../../lib/formatCurrency";
import { useToast } from "../../../components/ToastProvider";
import { CheckCircle, Clock, FileText, RotateCcw, Wallet } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [amendments, setAmendments] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAmendmentModal, setShowAmendmentModal] = useState(false);
  const [amendmentStartDate, setAmendmentStartDate] = useState("");
  const [newAmount, setNewAmount] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [amendLoading, setAmendLoading] = useState(false);
  const [amendError, setAmendError] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceEmployeeId, setAdvanceEmployeeId] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState<number | "">("");
  const [advanceReason, setAdvanceReason] = useState("");
  const [advanceLoading, setAdvanceLoading] = useState(false);
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [approveLoading, setApproveLoading] = useState(false);
  const toast = useToast();

  const canAmendPO = (po: any) =>
    po?.serviceType === "TRAVEL" &&
    ["APPROVED"].includes(po?.status);
  const canCreateInvoice = (po: any) =>
    ["APPROVED", "PARTIALLY_INVOICED"].includes(po?.status) && po?.status !== "SUPERSEDED";
  const canCreateAdvance = (po: any) =>
    po?.serviceType === "TRAVEL" &&
    po?.status !== "SUPERSEDED" &&
    po?.status !== "FULLY_INVOICED";

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    setPo(data);
    const inv = await apiFetch<any[]>(`/invoices?poId=${poId}`);
    setInvoices(inv || []);
    const amendmentData = await apiFetch<any[]>(`/purchase-orders/${poId}/amendments`);
    setAmendments(amendmentData || []);
    const advanceData = await apiFetch<any[]>(`/travel-advances?poId=${poId}`);
    setAdvances(advanceData || []);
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

  async function submitAmendment() {
    setAmendError(null);
    const today = new Date();
    const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const start = new Date(amendmentStartDate);
    if (!amendmentStartDate || Number.isNaN(start.getTime())) {
      setAmendError("Amendment start date is required.");
      return;
    }
    const startDateOnly = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    if (startDateOnly < todayDate) {
      setAmendError("Amendment start date cannot be in the past.");
      return;
    }
    if (newAmount === "" || Number(newAmount) <= 0) {
      setAmendError("New approved amount must be greater than 0.");
      return;
    }
    if (!reason.trim()) {
      setAmendError("Reason is required.");
      return;
    }
    try {
      setAmendLoading(true);
      const result = await apiFetch<any>(`/purchase-orders/${po.id}/amend`, {
        method: "POST",
        body: JSON.stringify({
          amendmentStartDate,
          newApprovedAmount: Number(newAmount),
          reason: reason.trim(),
        }),
      });
      const newPoId = result?.amended?.id;
      if (newPoId) {
        setShowAmendmentModal(false);
        window.location.href = `/purchase-orders/${newPoId}`;
        return;
      }
      setAmendError("Amendment created, but new PO could not be opened.");
    } catch (err: any) {
      setAmendError(err.message || "Failed to create amendment.");
    } finally {
      setAmendLoading(false);
    }
  }

  async function submitAdvance() {
    setAdvanceError(null);
    if (!advanceEmployeeId) {
      setAdvanceError("Employee is required.");
      return;
    }
    if (advanceAmount === "" || Number(advanceAmount) <= 0) {
      setAdvanceError("Amount must be greater than 0.");
      return;
    }
    try {
      setAdvanceLoading(true);
      await apiFetch(`/travel-advances`, {
        method: "POST",
        body: JSON.stringify({
          poId: po.id,
          employeeId: advanceEmployeeId,
          amount: Number(advanceAmount),
          reason: advanceReason.trim() || undefined,
        }),
      });
      setShowAdvanceModal(false);
      setAdvanceEmployeeId("");
      setAdvanceAmount("");
      setAdvanceReason("");
      const advanceData = await apiFetch<any[]>(`/travel-advances?poId=${po.id}`);
      setAdvances(advanceData || []);
    } catch (err: any) {
      setAdvanceError(err.message || "Failed to create travel advance.");
    } finally {
      setAdvanceLoading(false);
    }
  }

  async function approvePo() {
    if (!po || po.status !== "DRAFT") return;
    if (!confirm("Approving will lock this PO. Continue?")) return;
    try {
      setApproveLoading(true);
      await apiFetch(`/purchase-orders/${po.id}/approve`, { method: "POST" });
      await load();
      toast.push("PO Approved", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to approve PO", "error");
    } finally {
      setApproveLoading(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{po.poNumber}</h2>
              <div className="text-sm text-textMuted">{po.account?.companyName || "-"}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className={`badge ${
                  po.serviceType === "TRAVEL"
                    ? "badge-info"
                    : po.serviceType === "GOODS"
                    ? "badge-warning"
                    : "badge-muted"
                }`}>
                  {po.serviceType === "TRAVEL" ? "Travel" : po.serviceType === "GOODS" ? "Goods" : "Services"}
                </span>
                {po.isAmended && <span className="badge badge-warning">Amended</span>}
                <span
                  className={`badge ${
                    po.status === "SUPERSEDED"
                      ? "badge-danger"
                      : po.status === "FULLY_INVOICED"
                      ? "badge-muted"
                      : "badge-success"
                  }`}
                >
                  {po.status || "DRAFT"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <IconButton
                icon={<CheckCircle className="h-4 w-4" />}
                tooltip={po.status === "DRAFT" ? "Approve PO" : "Only DRAFT POs can be approved"}
                onClick={approvePo}
                disabled={po.status !== "DRAFT" || approveLoading}
                ariaLabel="Approve PO"
              />
              <IconButton
                icon={<RotateCcw className="h-4 w-4" />}
                tooltip={canAmendPO(po) ? "Create Amendment" : "Only approved Travel POs can be amended"}
                onClick={() => {
                  if (!canAmendPO(po)) return;
                  setShowAmendmentModal(true);
                }}
                disabled={!canAmendPO(po)}
                ariaLabel="Create Amendment"
              />
              {po.serviceType === "TRAVEL" && (
                <IconButton
                  icon={<Wallet className="h-4 w-4" />}
                  tooltip={
                    canCreateAdvance(po)
                      ? "Create Travel Advance"
                      : po.status === "SUPERSEDED"
                      ? "Cannot raise advance on superseded PO"
                      : "Advance not allowed for fully invoiced PO"
                  }
                  onClick={() => {
                    if (!canCreateAdvance(po)) return;
                    setShowAdvanceModal(true);
                  }}
                  disabled={!canCreateAdvance(po)}
                  ariaLabel="Create Travel Advance"
                />
              )}
              <IconButton
                icon={<Clock className="h-4 w-4" />}
                tooltip="History"
                onClick={() => timelineRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                ariaLabel="History"
              />
              <IconButton
                icon={<FileText className="h-4 w-4" />}
                tooltip={canCreateInvoice(po) ? "Create Invoice" : "Invoices cannot be created for superseded POs"}
                onClick={() => {
                  if (!canCreateInvoice(po)) return;
                  window.location.href = `/invoices?poId=${po.id}`;
                }}
                disabled={!canCreateInvoice(po)}
                ariaLabel="Create Invoice"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">PO Date</div>
              <div className="text-base">{po.poDate?.slice(0, 10) || "-"}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Service Period</div>
              <div className="text-base">
                {(po.validFrom?.slice(0, 10) || "-")} – {(po.validTo?.slice(0, 10) || "-")}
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

        {showAmendmentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
              <div className="text-lg font-semibold">Create Amendment</div>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="text-sm text-textMuted">Amendment Start Date</label>
                  <input
                    className="input mt-2"
                    type="date"
                    value={amendmentStartDate}
                    onChange={(e) => setAmendmentStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm text-textMuted">New Approved Amount</label>
                  <input
                    className="input mt-2"
                    type="number"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value === "" ? "" : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Reason</label>
                  <textarea
                    className="input mt-2 h-24"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
                {amendError && <div className="form-error">{amendError}</div>}
              </div>
              <div className="mt-6 flex gap-3">
                <button className="btn-icon" type="button" onClick={submitAmendment} disabled={amendLoading}>
                  {amendLoading ? <div className="spinner" /> : null}
                  <span>{amendLoading ? "Submitting..." : "Submit Amendment"}</span>
                </button>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => {
                    setShowAmendmentModal(false);
                    setAmendError(null);
                  }}
                  disabled={amendLoading}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {showAdvanceModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
              <div className="text-lg font-semibold">Create Travel Advance</div>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="text-sm text-textMuted">Employee</label>
                  <select
                    className="input mt-2"
                    value={advanceEmployeeId}
                    onChange={(e) => setAdvanceEmployeeId(e.target.value)}
                  >
                    <option value="">Select Employee</option>
                    {(po.employees || []).map((pe: any) => (
                      <option key={pe.employeeId} value={pe.employeeId}>{pe.employee?.name || "Employee"}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Amount</label>
                  <input
                    className="input mt-2"
                    type="number"
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(e.target.value === "" ? "" : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Reason</label>
                  <textarea
                    className="input mt-2 h-24"
                    value={advanceReason}
                    onChange={(e) => setAdvanceReason(e.target.value)}
                  />
                </div>
                {advanceError && <div className="form-error">{advanceError}</div>}
              </div>
              <div className="mt-6 flex gap-3">
                <button className="btn-icon" type="button" onClick={submitAdvance} disabled={advanceLoading}>
                  {advanceLoading ? <div className="spinner" /> : null}
                  <span>{advanceLoading ? "Submitting..." : "Submit Advance"}</span>
                </button>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => {
                    setShowAdvanceModal(false);
                    setAdvanceError(null);
                  }}
                  disabled={advanceLoading}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="section-card" ref={timelineRef}>
          <div className="section-title">Amendment Timeline</div>
          {amendments.length === 0 ? (
            <div className="text-sm text-textMuted mt-2">No amendments recorded.</div>
          ) : (
            <div className="mt-3 space-y-3">
              {amendments.map((entry) => {
                const statusClass =
                  entry.status === "SUPERSEDED"
                    ? "badge badge-danger"
                  : entry.status === "AMENDED_ACTIVE"
                    ? "badge badge-success"
                    : "badge badge-muted";
                const statusLabel =
                  entry.status === "SUPERSEDED"
                    ? "Superseded"
                  : entry.status === "AMENDED_ACTIVE"
                    ? "Active"
                    : entry.status;
                const nextAmendment = amendments.find((row: any) => row.type === "AMENDMENT");
                const supersededDate = entry.type === "ORIGINAL" && nextAmendment?.validFrom
                  ? String(nextAmendment.validFrom).slice(0, 10)
                  : null;
                return (
                  <div key={entry.poId} className="flex items-center justify-between border border-border rounded-md p-3">
                    <div>
                      <div className="text-xs text-textMuted">{entry.type === "ORIGINAL" ? "Original" : "Amendment"}</div>
                      <div className="text-sm">
                        {(entry.validFrom ? String(entry.validFrom).slice(0, 10) : "-")} â€“ {(entry.validTo ? String(entry.validTo).slice(0, 10) : "-")}
                      </div>
                      {entry.type === "ORIGINAL" && entry.status === "SUPERSEDED" && supersededDate && (
                        <div className="text-xs text-textMuted mt-1">Cancelled (Superseded on {supersededDate})</div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-sm">{formatCurrency(entry.totalAmount || 0)}</div>
                      <span className={statusClass}>{statusLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {po.serviceType === "TRAVEL" && (
          <div className="section-card">
            <div className="section-title">Travel Advances</div>
            {advances.length === 0 ? (
              <div className="text-sm text-textMuted mt-2">No advances recorded.</div>
            ) : (
              <div className="mt-3 table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th className="amount-cell">Amount</th>
                      <th className="amount-cell">Used Amount</th>
                      <th className="amount-cell">Remaining</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {advances.map((adv) => {
                      const remaining = Number(adv.amount || 0) - Number(adv.usedAmount || 0);
                      return (
                        <tr key={adv.id}>
                          <td>{adv.employee?.name || "-"}</td>
                          <td className="amount-cell">{formatCurrency(adv.amount || 0)}</td>
                          <td className="amount-cell">{formatCurrency(adv.usedAmount || 0)}</td>
                          <td className="amount-cell">{formatCurrency(remaining)}</td>
                          <td>{adv.status || "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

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
