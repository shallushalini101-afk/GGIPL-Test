"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { PageShell } from "../../../components/PageShell";
import { apiFetch } from "../../../lib/api";
import { formatCurrency } from "../../../lib/formatCurrency";
import { useToast } from "../../../components/ToastProvider";
import { Clock, RotateCcw, Wallet, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package, CircleDollarSign, Edit2, Pencil, Trash2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";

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
  const router = useRouter();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [amendments, setAmendments] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [travelInvoices, setTravelInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceEmployeeId, setAdvanceEmployeeId] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState<number | "">("");
  const [advanceReason, setAdvanceReason] = useState("");
  const [advanceLoading, setAdvanceLoading] = useState(false);
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [formStatus, setFormStatus] = useState<"OPEN" | "CLOSED">("OPEN");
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
  const billingBadge = (value?: string) => {
    const type = (value || "").toUpperCase();
    if (type === "MONTHLY_FEE") return "badge badge-monthly";
    if (type === "ONE_TIME") return "badge badge-one-time";
    if (type === "REIMBURSEMENT_LIMIT") return "badge badge-limit";
    return "badge badge-muted";
  };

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

  const totalContractValue = Number(po.cumulativeAmount ?? po.poAmount ?? po.totalAmount ?? 0);
  const projectTitle = po.projectName || (po.poTitles && po.poTitles[0]) || "";
  const serviceItemsTotal = (po.items || []).reduce((sum: number, item: any) => sum + Number(item.total || 0), 0);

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
      const isEdit = Boolean(editingAdvanceId);
      await apiFetch(isEdit ? `/travel-advances/${editingAdvanceId}` : "/travel-advances", {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify({
          poId: po.id,
          employeeId: advanceEmployeeId,
          amount: Number(advanceAmount),
          status: formStatus,
          reason: advanceReason.trim() || undefined,
        }),
      });
      setShowAdvanceModal(false);
      setEditingAdvanceId(null);
      setAdvanceEmployeeId("");
      setAdvanceAmount("");
      setAdvanceReason("");
      const advanceData = await apiFetch<any[]>(`/travel-advances?poId=${po.id}`);
      setAdvances(advanceData || []);
      toast.push(isEdit ? "Advance updated." : "Advance recorded.", "success");
    } catch (err: any) {
      setAdvanceError(err.message || "Failed to save travel advance.");
    } finally {
      setAdvanceLoading(false);
    }
  }

  function openEditAdvance(adv: any) {
    setEditingAdvanceId(adv.id);
    setAdvanceEmployeeId(adv.employeeId || "");
    setAdvanceAmount(Number(adv.amount || 0));
    setAdvanceReason(adv.remarks || "");
    setFormStatus(adv.status || "OPEN");
    setAdvanceError(null);
    setShowAdvanceModal(true);
  }

  async function deleteAdvance(adv: any) {
    if (!confirm(`Delete advance of ${formatCurrency(adv.amount || 0)} for ${adv.employee?.name || "employee"}?`)) return;
    try {
      await apiFetch(`/travel-advances/${adv.id}`, { method: "DELETE" });
      toast.push("Advance deleted.", "success");
      const advanceData = await apiFetch<any[]>(`/travel-advances?poId=${po.id}`);
      setAdvances(advanceData || []);
    } catch (err: any) {
      toast.push(err.message || "Failed to delete advance.", "error");
    }
  }

  return (
    <AppShell>
      <PageShell
        title={<span className="text-red-700">{po.poNumber}</span>}
        actions={
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <div className="text-xl font-semibold">{formatCurrency(totalContractValue)}</div>
              <div className="text-[10px] text-textMuted uppercase tracking-wide">Total Value</div>
            </div>
            <div className="flex items-center gap-2">
              <IconButton
                icon={<Edit2 className="h-4 w-4" />}
                tooltip={po.supersededByPoId ? "Superseded POs cannot be edited" : "Edit PO"}
                onClick={() => { router.push(`/purchase-orders/${po.id}/edit`); }}
                disabled={Boolean(po.supersededByPoId)}
                ariaLabel="Edit PO"
              />
              <IconButton
                icon={<Clock className="h-4 w-4" />}
                tooltip="History"
                onClick={() => { router.push(`/purchase-orders/${po.id}/history`); }}
                ariaLabel="History"
              />
              <IconButton
                icon={<CircleDollarSign className="h-4 w-4" />}
                tooltip="Financials"
                className="!bg-emerald-600 hover:!bg-emerald-700 !text-white !border-emerald-600 hover:!border-emerald-700"
                onClick={() => { router.push(`/purchase-orders/${po.id}/financials`); }}
                ariaLabel="Financials"
              />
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
                  router.push(`/purchase-orders/${po.id}/edit?amend=1`);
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
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="bg-white rounded-md border border-border p-4 sm:p-5 space-y-4">
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  {projectTitle && <div className="text-base font-medium">{projectTitle}</div>}
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {po.account?.companyName && (
                      <span className="inline-flex items-center rounded-full bg-black px-2.5 py-1 text-xs font-semibold text-white">
                        {po.account.companyName}
                      </span>
                    )}
                    <span
                      className={`badge ${po.projectStatus === "CANCELLED"
                        ? "badge-danger"
                        : po.projectStatus === "COMPLETED"
                          ? "badge-muted"
                          : "badge-success"
                        }`}
                    >
                      {po.projectStatus || "ACTIVE"}
                    </span>
                    {po.amendmentNumber && Number(po.amendmentNumber) > 0 ? (
                      <span className="badge-amendment">Amendment {po.amendmentNumber}</span>
                    ) : (
                      po.status === "ORIGINAL" ? (
                        <span className="badge-original">Original</span>
                      ) : po.isAmended && <span className="badge-amendment">Amended</span>
                    )}
                  </div>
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
                </div>

                <div className="sm:hidden border-t border-border pt-3">
                  <div className="text-xl font-semibold">{formatCurrency(totalContractValue)}</div>
                  <div className="text-[10px] text-textMuted uppercase tracking-wide">Total Value</div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-3 border-t border-border">
                <div>
                  <div className="text-sm text-textMuted">PO Date</div>
                  <div className="text-base">{formatDate(po.poDate)}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Service Period</div>
                  <div className="text-base">
                    {formatDate(po.validFrom)} – {formatDate(po.validTo)}
                  </div>
                </div>
              </div>
            </div>
            {(po.items || []).some((i: any) => i.billingType === "REIMBURSEMENT_LIMIT") ? (
              <div>
                <div className="text-sm text-textMuted">Reimbursement Limit</div>
                <div className="text-base">{formatCurrency(po.reimbursementLimit || 0)}</div>
              </div>
            ) : (
              <div>
                <div className="text-sm text-textMuted">Balance Due</div>
                <div className="text-base">{formatCurrency(po.balanceAmount || 0)}</div>
              </div>
            )}
          </div>
        </div>


        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-1">
            {[
              { id: "overview", label: "Overview & Items" },
              { id: "invoices", label: "Generated Invoices" },
              { id: "claims", label: "Expense Claims (Bills)" },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`px-4 py-2 text-sm rounded-t-md border-b-2 font-medium transition-colors ${activeTab === tab.id
                  ? "border-primary text-primary"
                  : "border-transparent text-textMuted hover:text-textPrimary"
                  }`}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="section-card">
                  <div className="text-sm font-semibold tracking-wide text-textMuted mb-3">ASSIGNMENT</div>
                  {(po.employees || []).length === 0 ? (
                    <div className="text-sm text-textMuted">No employees assigned.</div>
                  ) : (
                    <div className="space-y-3">
                      {(po.employees || []).map((pe: any) => (
                        <div key={pe.employeeId} className="flex items-center gap-3 rounded-md border border-border bg-white px-3 py-2">
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--accent)] text-textPrimary">
                            {(pe.employee?.name || "E").slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <button
                              className="text-sm font-medium text-primary underline text-left"
                              type="button"
                              onClick={() => { router.push(`/employees/${pe.employeeId}`); }}
                            >
                              {pe.employee?.name || "Employee"}
                            </button>
                            <div className="text-xs text-textMuted">{formatDate(po.validFrom)} – {formatDate(po.validTo)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="section-card border border-blue-200 bg-blue-50/40">
                  <div className="section-title text-primary">Travel Budget Utilization</div>
                  {(() => {
                    const allocated = Number(po.cumulativeAmount ?? po.poAmount ?? po.totalAmount ?? 0);
                    const esInvoiced = Number(po.cumulativeInvoicedAmount || po.invoicedAmount || 0);
                    const advPaid = Number(po.cumulativeAdvanceIssued || po.advanceIssued || 0);
                    const trInvoiced = Number(po.cumulativeTravelInvoicedAmount || po.travelInvoicedAmount || 0);
                    
                    const totalUtilized = esInvoiced + advPaid + trInvoiced;
                    const remaining = Math.max(0, allocated - totalUtilized);
                    const utilization = allocated > 0 ? Math.min(100, (totalUtilized / allocated) * 100) : 0;
                    
                    return (
                      <div className="mt-4 space-y-3">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                          <div className="rounded-md bg-white px-3 py-2 border border-gray-100 shadow-sm">
                            <div className="text-textMuted text-[10px] uppercase font-bold tracking-tight">Allocated</div>
                            <div className="text-sm font-bold text-gray-900">{formatCurrency(allocated)}</div>
                          </div>
                          <div className="rounded-md bg-white px-3 py-2 border border-gray-100 shadow-sm">
                            <div className="text-textMuted text-[10px] uppercase font-bold tracking-tight">Utilized</div>
                            <div className="text-sm font-bold text-red-600">{formatCurrency(totalUtilized)}</div>
                          </div>
                          <div className="rounded-md bg-white px-3 py-2 border border-gray-100 shadow-sm">
                            <div className="text-textMuted text-[10px] uppercase font-bold tracking-tight">Advances</div>
                            <div className="text-sm font-bold text-purple-600">{formatCurrency(advPaid)}</div>
                          </div>
                          <div className="rounded-md bg-white px-3 py-2 border border-gray-100 shadow-sm">
                            <div className="text-textMuted text-[10px] uppercase font-bold tracking-tight">Remaining</div>
                            <div className="text-sm font-bold text-emerald-600">{formatCurrency(remaining)}</div>
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-textMuted font-medium italic">Total Budget Utilization</span>
                            <span className="font-bold text-primary">{utilization.toFixed(1)}%</span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full rounded-full bg-gray-100 overflow-hidden border border-gray-200">
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-500 ease-out shadow-sm"
                              style={{ width: `${utilization}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="section-card">
                <div className="section-title">Service Items</div>
                <div className="mt-3 table-wrap table-wrap-fit">
                  <table className="table table-auto table-fit">
                    <thead>
                      <tr>
                        <th>Service No</th>
                        <th>Service / Item</th>
                        <th>Billing Type</th>
                        <th>Rate</th>
                        <th>Qty</th>
                        <th className="amount-cell">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(po.items || []).map((item: any, index: number) => (
                        <tr key={item.id}>
                          <td className="text-xs text-textMuted font-mono">{String(index + 1).padStart(4, "0")}</td>
                          <td>
                            <div className="flex items-center gap-3">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[color:var(--accent)] text-textPrimary">
                                {(() => {
                                  const Icon = getServiceIcon(item?.service, item?.description);
                                  return <Icon className="h-3.5 w-3.5" />;
                                })()}
                              </span>
                              <span>{item.description || item?.service?.name || "Service"}</span>
                            </div>
                          </td>
                          <td>
                            <span className={billingBadge(item.billingType)}>
                              {item.billingType === "MONTHLY_FEE" ? "Monthly Fee" :
                                item.billingType === "ONE_TIME" ? "One Time" :
                                  item.billingType === "REIMBURSEMENT_LIMIT" ? "Reimbursement Limit" :
                                    (item.billingType || "Monthly")}
                            </span>
                          </td>
                          <td>{formatCurrency(item.unitPrice || 0)}</td>
                          <td>{item.quantity}</td>
                          <td className="amount-cell">{formatCurrency(item.total || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5} className="text-right font-semibold">Total</td>
                        <td className="amount-cell font-semibold">{formatCurrency(serviceItemsTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "invoices" && (
            <div className="section-card">
              <div className="section-header">
                <h2 className="section-title">Generated Invoices</h2>
              </div>
              {invoices.length === 0 ? (
                <div className="text-sm text-textMuted p-4 text-center border border-dashed border-border rounded-md">No invoices generated for this PO yet.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Invoice Number</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th className="text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="font-semibold">
                            <button
                              className="text-primary hover:underline"
                              type="button"
                              onClick={() => { router.push(`/invoices/${inv.id}`); }}
                            >
                              {inv.invoiceNumber}
                            </button>
                          </td>
                          <td className="text-textMuted">{formatDate(inv.invoiceDate)}</td>
                          <td>
                            <span className={`badge ${(inv.internalStatus ?? inv.status) === "PAID" ? "badge-success" : "badge-muted"}`}>
                              {inv.internalStatus ?? inv.status ?? "DRAFT"}
                            </span>
                          </td>
                          <td className="text-right font-bold text-textPrimary">{formatCurrency(inv.total || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "claims" && (
            <div className="space-y-6">
              {!hasTravelService(po) ? (
                <div className="section-card text-sm text-textMuted">Expense claims are available only for Travel POs.</div>
              ) : (
                <>
                  <div className="section-card">
                    <div className="section-header">
                      <h2 className="section-title">Expense Claims</h2>
                    </div>
                    {travelInvoices.length === 0 ? (
                      <div className="text-sm text-textMuted p-4 text-center border border-dashed border-border rounded-md">No expense claims found.</div>
                    ) : (
                      <div className="table-responsive">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>TR No</th>
                              <th>Employee</th>
                              <th>Date</th>
                              <th className="text-right">Total Bills</th>
                              <th className="text-right">Grand Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {travelInvoices.map((ti: any) => (
                              <tr key={ti.id}>
                                <td className="font-semibold">
                                  <button
                                    className="text-primary hover:underline"
                                    type="button"
                                    onClick={() => { router.push(`/tr-invoices/${ti.id}`); }}
                                  >
                                    {ti.trNumber}
                                  </button>
                                </td>
                                <td>
                                  <span className="font-medium text-textPrimary">{ti.employee?.name || "-"}</span>
                                </td>
                                <td className="text-textMuted">{ti.invoiceDate?.slice(0, 10) || "-"}</td>
                                <td className="text-right text-emerald-600 font-medium">{formatCurrency(ti.billsSubmitted || 0)}</td>
                                <td className="text-right font-bold text-textPrimary">{formatCurrency(ti.total || 0)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="section-card">
                    <div className="section-header">
                      <h2 className="section-title">Travel Advances</h2>
                    </div>
                    {advances.length === 0 ? (
                      <div className="text-sm text-textMuted p-4 text-center border border-dashed border-border rounded-md">No advances recorded.</div>
                    ) : (
                      <div className="table-responsive">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Employee</th>
                              <th>Amount</th>
                              <th className="text-right">Used</th>
                              <th className="text-right">Remaining</th>
                              <th className="text-center w-24">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {advances.map((adv) => {
                              const remaining = Number(adv.amount || 0) - Number(adv.usedAmount || 0);
                              return (
                                <tr key={adv.id}>
                                  <td className="text-textMuted">{formatDate(adv.createdAt)}</td>
                                  <td className="font-medium text-textPrimary">{adv.employee?.name || "-"}</td>
                                  <td className="text-right font-semibold text-emerald-600">{formatCurrency(adv.amount || 0)}</td>
                                  <td className="text-right text-textMuted">{formatCurrency(adv.usedAmount || 0)}</td>
                                  <td className="text-right font-bold text-red-600">{formatCurrency(remaining)}</td>
                                  <td>
                                    <div className="flex items-center justify-center gap-1">
                                      <IconButton icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEditAdvance(adv)} tooltip="Edit" ariaLabel="Edit" />
                                      <IconButton icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => deleteAdvance(adv)} tooltip="Delete" ariaLabel="Delete" />
                                    </div>
                                  </td>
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
      </PageShell>

      {showAdvanceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { setShowAdvanceModal(false); setEditingAdvanceId(null); }}>
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="text-xl font-bold flex items-center gap-2 mb-4">
              <Wallet className="h-6 w-6 text-primary" />
              {editingAdvanceId ? "Edit Advance" : "Record Advance"}
            </div>
            <div className="mt-2 text-sm text-textMuted mb-4">
              {po?.poNumber} | {po?.account?.companyName}
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-textMuted">Employee *</label>
                <select className="input mt-1" title="Select Employee" value={advanceEmployeeId} onChange={e => setAdvanceEmployeeId(e.target.value)}>
                  <option value="">Select employee</option>
                  {(po?.employees || []).map((pe: any) => (
                    <option key={pe.employeeId} value={pe.employeeId}>{pe.employee?.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-textMuted">Amount *</label>
                <input
                  type="number"
                  className="input mt-1"
                  placeholder="e.g. 15000"
                  value={advanceAmount}
                  onChange={e => setAdvanceAmount(e.target.value === "" ? "" : Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-sm font-medium text-textMuted">Status</label>
                <select className="input mt-1" title="Select Status" value={formStatus} onChange={e => setFormStatus(e.target.value as any)}>
                  <option value="OPEN">OPEN</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
            </div>

            {advanceError && <div className="mt-4 text-sm text-red-600 bg-red-50 p-2 rounded">{advanceError}</div>}

            <div className="mt-8 flex gap-3">
              <button className="btn-black flex-1" onClick={() => { setShowAdvanceModal(false); setEditingAdvanceId(null); }} disabled={advanceLoading}>
                Cancel
              </button>
              <button className="btn-icon flex-1" onClick={submitAdvance} disabled={advanceLoading}>
                {advanceLoading && <div className="spinner" />}
                <span>{advanceLoading ? "Saving..." : "Save Record"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
