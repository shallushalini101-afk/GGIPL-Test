"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import { PageShell } from "../../components/PageShell";
import { apiFetch } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, ClipboardList, CalendarDays, Users as UsersIcon, BadgeCheck, Edit2, Trash2, FileText, RotateCcw, Clock, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package, Hotel, Car } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { formatCurrency } from "../../lib/formatCurrency";
import { IconButton } from "../../components/ui/IconButton";


import { formatDate } from "../../lib/dateUtils";

function getServiceIcon(service: any) {
  const name = service?.name?.toLowerCase() || "";
  if (name.includes("travel") || name.includes("flight") || name.includes("air")) return Plane;
  if (name.includes("hotel") || name.includes("stay") || name.includes("accommodation")) return Hotel;
  if (name.includes("cab") || name.includes("taxi") || name.includes("transport")) return Car;
  if (name.includes("consult") || name.includes("manpower") || name.includes("staff")) return UsersIcon;
  if (name.includes("office") || name.includes("rent")) return Building2;
  return Briefcase;
}

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/purchase-orders");
    setPos(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  // Auto-refresh when page becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        load();
      }
    };

    const handleFocus = () => {
      load();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);


  async function onDelete(id: string) {
    if (!confirm("Delete this purchase order?")) return;
    try {
      await apiFetch(`/purchase-orders/${id}`, { method: "DELETE" });
      toast.push("Purchase order deleted.", "success");
      await load();
    } catch (err: any) {
      // toast handled by apiFetch
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageShell
          title="PO List"
          actions={
            <>
              <SearchInput className="w-full sm:w-auto sm:max-w-xs" placeholder="Search PO #, Company, Employee..." value={search} onChange={setSearch} />
              <div className="flex items-center gap-2">
                <button className="btn-action btn-action-create w-full sm:w-auto justify-center" onClick={() => { router.push("/purchase-orders/create"); }}>
                  <Plus className="h-5 w-5" />
                  <span className="hidden sm:inline">Create PO</span>
                  <span className="inline sm:hidden">Create</span>
                </button>
                {loading && <LoadingSpinner />}
              </div>
            </>
          }
        >
          <div className="bg-white rounded-md border border-border">
            <div className="po-table po-list-table">
              <DataTable
                columns={[

                  {
                    key: "slNo",
                    label: "#",
                    header: "#",
                    render: (_, idx) => <span className="text-textMuted font-mono text-sm">{(idx + 1).toString().padStart(2, "0")}</span>,
                    className: "w-14 text-center align-middle",
                  },
                  {
                    key: "poNumber",
                    label: "PO Number",
                    sortable: true,
                    header: (
                      <span className="inline-flex items-center gap-2">
                        <ClipboardList className="h-4 w-4" />
                        PO Number
                      </span>
                    ),
                    render: (po) => (
                      <div className="flex flex-col justify-center h-full py-1">
                        <button
                          className="text-red-700 font-bold underline text-left hover:text-red-800 text-base"
                          type="button"
                          onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
                        >
                          {highlight(po.poNumber, search)}
                        </button>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          {(po.items || []).slice(0, 4).map((item: any, idx: number) => {
                            const Icon = getServiceIcon(item.service);
                            return (
                              <div key={idx} className="bg-gray-100 p-1.5 rounded-md text-gray-700 border border-gray-200" title={item.service?.name}>
                                <Icon className="h-5 w-5" />
                              </div>
                            );
                          })}
                          {(po.items || []).length > 4 && (
                            <span className="text-xs bg-gray-100 px-2 py-1 rounded-md text-gray-600 font-medium border border-gray-200">
                              +{(po.items?.length || 0) - 4}
                            </span>
                          )}
                        </div>
                      </div>
                    ),
                    className: "align-middle",
                  },

                  {
                    key: "employees",
                    label: "Employees",
                    sortable: true,
                    sortBy: (po) => (po.employees || []).map((pe: any) => pe.employee?.name || pe.employeeId).join(", ") || "",
                    header: (
                      <span className="inline-flex items-center gap-2">
                        <UsersIcon className="h-4 w-4" />
                        Employees
                      </span>
                    ),
                    render: (po) => (
                      <div className="cell-stack">
                        <span className="cell-title">
                          {(po.employees || []).length > 0
                            ? (po.employees || []).map((pe: any, idx: number) => (
                              <div key={idx} className="flex flex-col mb-1.5 last:mb-0">
                                <span className="font-bold text-gray-900">{pe.employee?.name || pe.employeeId || "Employee"}</span>
                                <span className="text-xs text-textMuted">{pe.account?.companyName || po.account?.companyName || "-"}</span>
                              </div>
                            ))
                            : "-"}
                        </span>

                      </div>
                    ),
                    className: "align-middle",
                  },
                  {
                    key: "poDate",
                    label: "PO Date",
                    sortable: true,
                    header: (
                      <span className="inline-flex items-center gap-2">
                        <CalendarDays className="h-4 w-4" />
                        PO Date
                      </span>
                    ),
                    render: (po) => (
                      <div className="flex flex-col items-start gap-0.5">
                        <span className="text-base font-bold text-gray-900">{formatDate(po.poDate)}</span>
                        {(po.validFrom || po.validTo) && (
                          <span className="text-xs text-textMuted block">
                            {po.validFrom ? formatDate(po.validFrom) : "N/A"} - {po.validTo ? formatDate(po.validTo) : "N/A"}
                          </span>
                        )}
                      </div>
                    ),
                    className: "align-middle",
                  },
                  {
                    key: "totalAmount",
                    label: "PO Amount",
                    sortable: true,
                    sortBy: (po) => Number(po.cumulativeAmount ?? po.poAmount ?? 0),
                    header: <span className="amount-cell block w-full text-right">PO Amount</span>,
                    render: (po) => (
                      <div className="text-right flex flex-col justify-center h-full gap-0.5">
                        {po.cumulativeBreakdown && po.cumulativeBreakdown.length > 0 ? (
                          [...po.cumulativeBreakdown].reverse().map((entry: any, idx: number) => {
                            const isCurrent = idx === 0;
                            return (
                              <div key={entry.amendmentNumber} className={`flex items-center justify-end gap-2 ${isCurrent ? "" : "opacity-60"}`}>
                                <span className={entry.amendmentNumber === 0 ? "badge-original" : "badge-amendment"}>
                                  {entry.amendmentNumber === 0 ? "Original" : `Amd ${entry.amendmentNumber}`}
                                </span>
                                <div className={`font-bold text-gray-900 ${isCurrent ? "text-sm" : "text-xs"}`}>
                                  {formatCurrency(entry.totalAmount || 0)}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <span className={po.status === "ORIGINAL" ? "badge-original" : "badge-amendment"}>
                              {po.status === "ORIGINAL" ? "Original" : `Amd ${po.amendmentNumber}`}
                            </span>
                            <div className="text-sm font-bold text-gray-900">
                              {formatCurrency(po.cumulativeAmount ?? po.poAmount ?? 0)}
                            </div>
                          </div>
                        )}
                        <div className="text-[11px] text-textMuted mt-1 uppercase font-medium border-t border-dashed border-gray-200 pt-1">
                          Utilized: <span className="text-red-600 font-bold">{formatCurrency((Number(po.cumulativeInvoicedAmount || 0) + Number(po.cumulativeAdvanceIssued || 0) + Number(po.cumulativeTravelInvoicedAmount || 0)))}</span>
                        </div>
                      </div>
                    ),
                    className: "amount-cell align-middle",
                  },
                  {
                    key: "utilization",
                    label: "Utilization",
                    header: (
                      <span className="inline-flex items-center gap-2">
                        <Package className="h-4 w-4" />
                        Utilization
                      </span>
                    ),
                    render: (po) => {
                      const esInv = Number(po.cumulativeInvoicedAmount || 0);
                      const adv = Number(po.cumulativeAdvanceIssued || 0);
                      const trInv = Number(po.cumulativeTravelInvoicedAmount || 0);
                      const total = Number(po.cumulativeAmount || 0);
                      const balance = total - (esInv + adv + trInv);

                      return (
                        <div className="flex flex-col gap-1 text-[11px] leading-tight min-w-[150px] p-2 border border-gray-200 rounded-md bg-gray-50/30">
                          <div className="flex justify-between items-center border-b border-gray-100 pb-1">
                            <span className="text-gray-500 uppercase font-medium">ES Inv:</span>
                            <span className="font-bold text-red-600">{formatCurrency(esInv).replace("₹", "₹ ")}</span>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-100 pb-1">
                            <span className="text-gray-500 uppercase font-medium">Travel Inv:</span>
                            <span className="font-bold text-blue-600">{formatCurrency(trInv).replace("₹", "₹ ")}</span>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-100 pb-1">
                            <span className="text-gray-500 uppercase font-medium">Advance:</span>
                            <span className="font-bold text-purple-600">{formatCurrency(adv).replace("₹", "₹ ")}</span>
                          </div>
                          <div className="flex justify-between items-center pt-1 border-t border-dashed border-gray-200 mt-1">
                            <span className="text-gray-600 font-semibold uppercase">Total Util:</span>
                            <span className="font-bold text-red-600">{formatCurrency(esInv + adv + trInv).replace("₹", "₹ ")}</span>
                          </div>
                          <div className="flex justify-between items-center pt-1">
                            <span className="text-gray-600 font-bold uppercase">Balance:</span>
                            <span className="font-bold text-green-600">{formatCurrency(balance).replace("₹", "₹ ")}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => router.push(`/purchase-orders/${po.id}/financials`)}
                            className="mt-2 btn-action text-xs py-1 px-2 w-full justify-center group bg-gray-200 text-gray-800 border-gray-300 hover:bg-gray-300 hover:border-gray-400"
                          >
                            View Details
                            <span className="group-hover:translate-x-0.5 transition-transform">→</span>
                          </button>
                        </div>
                      );
                    },
                    className: "align-middle py-3",
                  },
                  {
                    key: "projectStatus",
                    label: "Project Status",
                    sortable: true,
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
                            router.push(`/purchase-orders/${po.id}/edit?amend=1`);
                          }}
                          ariaLabel="Create Amendment"
                        />
                        <IconButton
                          icon={<Clock className="h-4 w-4" />}
                          tooltip="History"
                          onClick={() => {
                            router.push(`/purchase-orders/${po.id}/history`);
                          }}
                          ariaLabel="History"
                        />
                        <IconButton
                          icon={<Edit2 className="h-4 w-4" />}
                          tooltip={po.supersededByPoId ? "Superseded POs cannot be edited" : "Edit PO"}
                          onClick={() => { router.push(`/purchase-orders/${po.id}/edit`); }}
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
                  ].some((v) => String(v || "").toLowerCase().includes(q));
                })}
              />
            </div>
          </div>
        </PageShell>
      </div>
    </AppShell>
  );
}
