"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, ClipboardList, CalendarDays, Users as UsersIcon, BadgeCheck, Edit2, Trash2, FileText, RotateCcw, Clock, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { formatCurrency } from "../../lib/formatCurrency";
import { IconButton } from "../../components/ui/IconButton";

  const renderPOIndicators = (po: any) => {
    if (po.isAmended) {
      return <span className="badge badge-warning">Amended</span>;
    }
    return <span className="badge badge-dark">Original</span>;
  };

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

export default function PurchaseOrdersPage() {
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAmendmentModal, setShowAmendmentModal] = useState(false);
  const [amendTarget, setAmendTarget] = useState<any>(null);
  const [amendmentStartDate, setAmendmentStartDate] = useState("");
  const [newAmount, setNewAmount] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [amendLoading, setAmendLoading] = useState(false);
  const [amendError, setAmendError] = useState<string | null>(null);
  const toast = useToast();

  const formatDate = (value?: string) => {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("en-GB");
  };
  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/purchase-orders");
    setPos(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);


  async function onDelete(id: string) {
    if (!confirm("Delete this purchase order?")) return;
    try {
      await apiFetch(`/purchase-orders/${id}`, { method: "DELETE" });
      toast.push("Purchase order deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete PO.", "error");
    }
  }

  async function submitAmendment() {
    setAmendError(null);
    if (!amendTarget) return;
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
      const result = await apiFetch<any>(`/purchase-orders/${amendTarget.id}/amend`, {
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
        setAmendTarget(null);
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


  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title">PO List</h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search POs..." value={search} onChange={setSearch} />
              <button className="btn-icon" onClick={() => { window.location.href = "/purchase-orders/create"; }}>
                <Plus className="h-5 w-5" />
                <span>Create PO</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <div className="po-table">
            <DataTable
              columns={[
              {
                key: "poNumber",
                label: "PO Number",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" />
                    PO Number
                  </span>
                ),
                render: (po) => (
                  <div className="cell-stack">
                      <button
                        className="text-red-700 font-bold underline text-left hover:text-red-800"
                        type="button"
                        onClick={() => { window.location.href = `/purchase-orders/${po.id}`; }}
                      >
                      {highlight(po.poNumber, search)}
                    </button>
                    <span className="cell-subtle">{po.account?.companyName || "-"}</span>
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
                        {po.hasTravelAdvance && (
                          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] text-textMuted">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black text-white">
                              A
                            </span>
                            <span>Advance</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ),
                className: "align-top",
              },
              {
                key: "flags",
                label: "Flags",
                header: "Flags",
                render: (po) => renderPOIndicators(po),
                className: "align-top",
              },
              {
                key: "employee",
                label: "Employees",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <UsersIcon className="h-4 w-4" />
                    Employees
                  </span>
                ),
                render: (po) => (
                  <div className="space-y-0.5">
                    {(po.employees || []).length === 0 ? (
                      <div className="text-xs text-textMuted">-</div>
                    ) : (
                      (po.employees || []).map((pe: any) => (
                        <button
                          key={pe.employeeId}
                          className="text-xs leading-tight text-primary underline text-left"
                          type="button"
                          onClick={() => { window.location.href = `/employees/${pe.employeeId}`; }}
                        >
                          {highlight(pe.employee?.name || "-", search)}
                        </button>
                      ))
                    )}
                    <div className="text-[11px] text-textMuted">{(po.employees || []).length} selected</div>
                  </div>
                ),
                className: "align-top",
              },
              {
                key: "date",
                label: "PO Date",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    PO Date
                  </span>
                ),
                render: (po) => (
                  <div className="cell-stack">
                    <span className="cell-title">{po.poDate?.slice(0, 10) || "-"}</span>
                  </div>
                ),
                className: "align-top",
              },
              {
                key: "servicePeriod",
                label: "Service Period",
                header: "Service Period",
                render: (po) => (
                  <div className="cell-stack">
                    <span className="cell-title">
                      {formatDate(po.validFrom)} - {formatDate(po.validTo)}
                    </span>
                  </div>
                ),
                className: "align-top",
              },
              {
                key: "amounts",
                label: "PO Amount",
                header: <span className="amount-cell block w-full">PO Amount</span>,
                render: (po) => (
                  <div className="text-sm amount-cell">
                    <div>{formatCurrency(po.poAmount || 0)}</div>
                    <div className="text-xs text-textMuted">Invoiced: {formatCurrency(po.invoicedAmount || 0)}</div>
                  </div>
                ),
                className: "amount-cell align-top",
              },
              {
                key: "balance",
                label: "Balance Due",
                header: <span className="amount-cell block w-full">Balance Due</span>,
                render: (po) => (
                  <div className="cell-stack amount-cell">
                    <span className="cell-title">{formatCurrency(po.balanceAmount || 0)}</span>
                    <span className="cell-subtle">Invoiced: {formatCurrency(po.invoicedAmount || 0)}</span>
                  </div>
                ),
                className: "amount-cell align-top",
              },
              {
                key: "status",
                label: "Project Status",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <BadgeCheck className="h-4 w-4" />
                    Project Status
                  </span>
                ),
                render: (po) => {
                  const status = po.projectStatus || "ACTIVE";
                  const cls =
                    status === "CANCELLED"
                      ? "badge badge-danger"
                      : status === "COMPLETED"
                      ? "badge badge-muted"
                      : "badge badge-success";
                  return <span className={cls}>{status}</span>;
                },
                className: "align-top",
              },
              {
                key: "actions",
                label: "Actions",
                header: "Actions",
                render: (po) => (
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
                        setAmendTarget(po);
                        setAmendmentStartDate("");
                        setNewAmount("");
                        setReason("");
                        setAmendError(null);
                        setShowAmendmentModal(true);
                      }}
                      ariaLabel="Create Amendment"
                    />
                    <IconButton
                      icon={<Clock className="h-4 w-4" />}
                      tooltip="History"
                      onClick={() => {
                        window.location.href = `/purchase-orders/${po.id}/history`;
                      }}
                      ariaLabel="History"
                    />
                    <IconButton
                      icon={<Edit2 className="h-4 w-4" />}
                      tooltip={po.supersededByPoId ? "Superseded POs cannot be edited" : "Edit PO"}
                      onClick={() => { window.location.href = `/purchase-orders/${po.id}/edit`; }}
                      disabled={Boolean(po.supersededByPoId)}
                      ariaLabel="Edit PO"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip="Delete PO"
                      onClick={() => {
                        if ((po.invoices || []).length > 0) {
                          toast.push("Cannot delete PO because invoices are generated. Delete invoices first.", "error");
                          return;
                        }
                        if (po.parentPoId || po.supersededByPoId) {
                          toast.push("Cannot delete amended/superseded PO.", "error");
                          return;
                        }
                        if (po.projectStatus === "CANCELLED") {
                          toast.push("Cancelled projects cannot be deleted.", "error");
                          return;
                        }
                        onDelete(po.id);
                      }}
                      ariaLabel="Delete PO"
                    />
                  </div>
                ),
                className: "align-top",
              },
              ]}
              data={pos.filter((po) => {
              if (po.supersededByPoId) return false;
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [
                po.poNumber,
                po.account?.companyName || "",
                (po.employees || []).map((pe: any) => pe.employee?.name).join(" "),
              ].some((v: string) => v.toLowerCase().includes(q));
              })}
            />
          </div>
        </div>
      </div>
      {showAmendmentModal && amendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <div className="text-lg font-semibold">Create Amendment</div>
            <div className="mt-2 text-sm text-textMuted">
              {amendTarget.poNumber} - {amendTarget.account?.companyName || "-"}
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="text-sm text-textMuted">Amendment Start Date</label>
                <input
                  className="input mt-2"
                  type="date"
                  placeholder="e.g., 2026-02-15"
                  value={amendmentStartDate}
                  onChange={(e) => setAmendmentStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm text-textMuted">New Approved Amount</label>
                <input
                  className="input mt-2"
                  type="number"
                  placeholder="e.g., 500000"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value === "" ? "" : Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-sm text-textMuted">Reason</label>
                <textarea
                  className="input mt-2 h-24"
                  placeholder="e.g., Scope increased due to additional resources"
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
                  setAmendTarget(null);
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
    </AppShell>
  );
}



