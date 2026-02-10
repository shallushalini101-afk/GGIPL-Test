"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { formatCurrency } from "../../../lib/formatCurrency";
import { useToast } from "../../../components/ToastProvider";
import { Clock, FileText, RotateCcw, Wallet, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package, CircleDollarSign } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";

const getServiceIcon = (service?: any, fallbackText?: string) => {
  const text = `${service?.name || ""} ${service?.code || ""} ${service?.description || ""} ${fallbackText || ""}`.toLowerCase();
  if (text.includes("travel") || text.includes("flight") || text.includes("air")) return Plane;
  if (text.includes("laptop") || text.includes("desktop") || text.includes("computer") || text.includes("it")) return Laptop;
  if (text.includes("construction") || text.includes("building") || text.includes("civil")) return Building2;
  if (text.includes("engineering") || text.includes("engineer") || text.includes("maintenance") || text.includes("repair")) return Wrench;
  if (text.includes("consult") || text.includes("professional") || text.includes("advisory")) return Briefcase;
  if (text.includes("software") || text.includes("development") || text.includes("code")) return Code2;
  if (text.includes("transport") || text.includes("logistics") || text.includes("delivery") || text.includes("truck")) return Truck;
  return Package;
};

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [amendments, setAmendments] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [travelInvoices, setTravelInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAmendmentModal, setShowAmendmentModal] = useState(false);
  const [amendmentStartDate, setAmendmentStartDate] = useState("");
  const [newAmount, setNewAmount] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [amendLoading, setAmendLoading] = useState(false);
  const [amendError, setAmendError] = useState<string | null>(null);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceEmployeeId, setAdvanceEmployeeId] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState<number | "">("");
  const [advanceReason, setAdvanceReason] = useState("");
  const [advanceLoading, setAdvanceLoading] = useState(false);
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "invoices" | "claims">("overview");
  const toast = useToast();

  const canAmendPO = (po: any) =>
    ["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status) &&
    po?.projectStatus !== "CANCELLED" &&
    !po?.supersededByPoId;
  const canCreateInvoice = (po: any) =>
    ["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status) &&
    po?.projectStatus !== "CANCELLED";
  const hasTravelService = (po: any) => {
    if (!po) return false;
    if (po.serviceType === "TRAVEL") return true;
    return (po.items || []).some((item: any) => {
      const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
      return text.includes("travel");
    });
  };
  const canCreateAdvance = (po: any) =>
    hasTravelService(po) &&
    po?.projectStatus !== "CANCELLED" &&
    !po?.supersededByPoId;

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
    const travelInv = await apiFetch<any[]>(`/travel-invoices`);
    setTravelInvoices((travelInv || []).filter((t) => t.poId === poId));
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

  const submittedTravelInvoices = travelInvoices.filter((t) =>
    ["SUBMITTED", "ISSUED"].includes(t.status)
  );
  const paidTravelInvoices = travelInvoices.filter((t) => t.status === "PAID");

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

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title text-red-700 font-bold">{po.poNumber}</h2>
              <div className="text-sm text-textMuted">{po.account?.companyName || "-"}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(po.items || []).length === 0 ? (
                  <span className="text-[11px] text-textMuted">No services</span>
                ) : (
                  Array.from(
                    new Map(
                      (po.items || []).map((item: any) => {
                        const label = item?.service?.name || item?.description || "Service";
                        const Icon = getServiceIcon(item?.service, label);
                        return [label, { label, Icon }];
                      })
                    ).values()
                  ).map((svc: any) => (
                    <span key={svc.label} className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] text-textMuted">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--accent)] text-textPrimary">
                        <svc.Icon className="h-3 w-3" />
                      </span>
                      <span>{svc.label}</span>
                    </span>
                  ))
                )}
              </div>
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
                    po.projectStatus === "CANCELLED"
                      ? "badge-danger"
                      : po.projectStatus === "COMPLETED"
                      ? "badge-muted"
                      : "badge-success"
                  }`}
                >
                  {po.projectStatus || "ACTIVE"}
                </span>
              </div>
            </div>
            <div className="table-actions">
              <IconButton
                icon={<RotateCcw className="h-4 w-4" />}
                tooltip="Create Amendment"
                onClick={() => {
                  if (po.projectStatus === "CANCELLED") {
                    toast.push("Project is cancelled.", "error");
                    return;
                  }
                  if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status)) {
                    toast.push("Only ORIGINAL or AMENDED_ACTIVE POs can be amended.", "error");
                    return;
                  }
                  if (po.supersededByPoId) {
                    toast.push("This PO is superseded. Amend the latest PO.", "error");
                    return;
                  }
                  setShowAmendmentModal(true);
                }}
                ariaLabel="Create Amendment"
              />
              {po.serviceType === "TRAVEL" && (
                <IconButton
                  icon={<Wallet className="h-4 w-4" />}
                  tooltip={
                    canCreateAdvance(po)
                      ? "Create Travel Advance"
                      : po.projectStatus === "CANCELLED"
                      ? "Project is cancelled"
                      : "Cannot raise advance on superseded PO"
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
                onClick={() => { window.location.href = `/purchase-orders/${po.id}/history`; }}
                ariaLabel="History"
              />
              <IconButton
                icon={<FileText className="h-4 w-4" />}
                tooltip="Create Invoice"
                onClick={() => {
                  if (po.projectStatus === "CANCELLED") {
                    toast.push("Project is cancelled.", "error");
                    return;
                  }
                  if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status)) {
                    toast.push("Only ORIGINAL or AMENDED_ACTIVE POs can be invoiced.", "error");
                    return;
                  }
                  window.location.href = `/invoices?poId=${po.id}`;
                }}
                ariaLabel="Create Invoice"
              />
              <IconButton
                icon={<CircleDollarSign className="h-4 w-4" />}
                tooltip="Financials"
                onClick={() => { window.location.href = `/purchase-orders/${po.id}/financials`; }}
                ariaLabel="Financials"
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

        <div className="section-card">
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
            {[
              { id: "overview", label: "Overview & Items" },
              { id: "invoices", label: "Generated Invoices" },
              { id: "claims", label: "Expense Claims (Bills)" },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`px-4 py-2 text-sm rounded-md border ${
                  activeTab === tab.id
                    ? "bg-red-50 text-primary border-primary"
                    : "bg-white text-textMuted border-border hover:text-primary hover:border-primary/40"
                }`}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "overview" && (
            <div className="mt-4 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <div className="text-sm text-textMuted">Assignment</div>
                  {(po.employees || []).length === 0 ? (
                    <div className="mt-2 text-sm text-textMuted">No employees assigned.</div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {(po.employees || []).map((pe: any) => (
                        <div key={pe.employeeId} className="flex items-center gap-3 rounded-md border border-border bg-white px-3 py-2">
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--accent)] text-textPrimary">
                            {(pe.employee?.name || "E").slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <button
                              className="text-sm font-medium text-primary underline text-left"
                              type="button"
                              onClick={() => { window.location.href = `/employees/${pe.employeeId}`; }}
                            >
                              {pe.employee?.name || "Employee"}
                            </button>
                            <div className="text-xs text-textMuted">{(po.validFrom?.slice(0, 10) || "-")} – {(po.validTo?.slice(0, 10) || "-")}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-sm text-textMuted">Contract Terms</div>
                  <div className="mt-3 space-y-2 text-sm">
                    <div><span className="text-textMuted">Start Date:</span> {po.validFrom?.slice(0, 10) || "-"}</div>
                    <div><span className="text-textMuted">End Date:</span> {po.validTo?.slice(0, 10) || "-"}</div>
                    <div><span className="text-textMuted">Billing Type:</span> {po.billingType || "-"}</div>
                    <div><span className="text-textMuted">Current Version:</span> Amendment {Math.max(0, (amendments || []).length - 1)}</div>
                  </div>
                </div>
              </div>

              <div className="section-card">
                <div className="section-title text-primary">Budget Utilization</div>
                {(() => {
                  const allocated = Number(po.poAmount ?? po.totalAmount ?? 0);
                  const invoiced = Number(po.invoicedAmount ?? 0);
                  const remaining = Math.max(0, allocated - invoiced);
                  const utilization = allocated > 0 ? Math.min(100, (invoiced / allocated) * 100) : 0;
                  return (
                    <div className="mt-4 space-y-3">
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <div className="text-textMuted">Allocated Budget</div>
                          <div className="text-base font-semibold">{formatCurrency(allocated)}</div>
                        </div>
                        <div>
                          <div className="text-textMuted">Invoiced</div>
                          <div className="text-base font-semibold">{formatCurrency(invoiced)}</div>
                        </div>
                        <div>
                          <div className="text-textMuted">Remaining</div>
                          <div className="text-base font-semibold">{formatCurrency(remaining)}</div>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-textMuted">Utilization</span>
                          <span className="font-semibold">{utilization.toFixed(1)}%</span>
                        </div>
                        <div className="mt-2 h-2 w-full rounded-full bg-gray-100">
                          <div
                            className="h-2 rounded-full bg-primary"
                            style={{ width: `${utilization}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <div className="section-title">Service Items</div>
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
                          <td>
                            <div className="flex items-center gap-3">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[color:var(--accent)] text-textPrimary">
                                {(() => {
                                  const Icon = getServiceIcon(item?.service, item?.description);
                                  return <Icon className="h-3.5 w-3.5" />;
                                })()}
                              </span>
                              <span>{item.description}</span>
                            </div>
                          </td>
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
            </div>
          )}

          {activeTab === "invoices" && (
            <div className="mt-4">
              <div className="section-title">Invoices Generated</div>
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
              <div className="mt-6">
                <div className="section-title">Travel Invoices (Submitted)</div>
                {submittedTravelInvoices.length === 0 ? (
                  <div className="text-sm text-textMuted mt-2">No submitted travel invoices.</div>
                ) : (
                  <div className="mt-3 table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>TR No</th>
                          <th>Employee</th>
                          <th>Date</th>
                          <th className="amount-cell">Total</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {submittedTravelInvoices.map((ti: any) => (
                          <tr key={ti.id}>
                            <td>
                              <button
                                className="text-primary underline"
                                type="button"
                                onClick={() => { window.location.href = `/travel-invoices/${ti.id}`; }}
                              >
                                {ti.trNumber}
                              </button>
                            </td>
                            <td>{ti.employee?.name || "-"}</td>
                            <td>{ti.invoiceDate?.slice(0, 10) || "-"}</td>
                            <td className="amount-cell">{formatCurrency(ti.total || 0)}</td>
                            <td>{ti.status || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "claims" && (
            <div className="mt-4 space-y-6">
              {!hasTravelService(po) ? (
                <div className="text-sm text-textMuted">Expense claims are available only for Travel POs.</div>
              ) : (
                <>
                  <div>
                    <div className="section-title">Expense Claims (Travel Invoices)</div>
                    {paidTravelInvoices.length === 0 ? (
                      <div className="text-sm text-textMuted mt-2">No paid travel invoices found.</div>
                    ) : (
                      <div className="mt-3 table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>TR No</th>
                              <th>Employee</th>
                              <th>Date</th>
                              <th className="amount-cell">Bills Submitted</th>
                              <th className="amount-cell">Bills Pending</th>
                              <th className="amount-cell">Bills Not Invoiced</th>
                              <th className="amount-cell">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paidTravelInvoices.map((ti: any) => (
                              <tr key={ti.id}>
                                <td>
                                  <button
                                    className="text-primary underline"
                                    type="button"
                                    onClick={() => { window.location.href = `/travel-invoices/${ti.id}`; }}
                                  >
                                    {ti.trNumber}
                                  </button>
                                </td>
                                <td>
                                  {ti.employeeId ? (
                                    <button
                                      className="text-primary underline text-left"
                                      type="button"
                                      onClick={() => { window.location.href = `/employees/${ti.employeeId}`; }}
                                    >
                                      {ti.employee?.name || "-"}
                                    </button>
                                  ) : (
                                    ti.employee?.name || "-"
                                  )}
                                </td>
                                <td>{ti.invoiceDate?.slice(0, 10) || "-"}</td>
                                <td className="amount-cell">{formatCurrency(ti.billsSubmitted || 0)}</td>
                                <td className="amount-cell">{formatCurrency(ti.billsPendingSubmission || 0)}</td>
                                <td className="amount-cell">{formatCurrency(ti.billsNotYetInvoiced || 0)}</td>
                                <td className="amount-cell">{formatCurrency(ti.total || 0)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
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
                                  <td>
                                    {adv.employeeId ? (
                                      <button
                                        className="text-primary underline text-left"
                                        type="button"
                                        onClick={() => { window.location.href = `/employees/${adv.employeeId}`; }}
                                      >
                                        {adv.employee?.name || "-"}
                                      </button>
                                    ) : (
                                      adv.employee?.name || "-"
                                    )}
                                  </td>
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
                </>
              )}
            </div>
          )}
        </div>

      </div>
    </AppShell>
  );
}
