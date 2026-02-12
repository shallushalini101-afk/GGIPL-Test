"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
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
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title">PO List</h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search POs..." value={search} onChange={setSearch} />
              <button className="btn-icon" onClick={() => { router.push("/purchase-orders/create"); }}>
                <Plus className="h-5 w-5" />
                <span>Create PO</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <div className="po-table po-list-table">
            <DataTable
              columns={[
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
                    <div className="cell-stack">
                      <button
                        className="text-red-700 font-bold underline text-left hover:text-red-800"
                        type="button"
                        onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
                      >
                        {highlight(po.poNumber, search)}
                      </button>
                      <span className="cell-subtle">{po.account?.companyName || "-"}</span>
                    </div>
                  ),
                  className: "align-top",
                },
                {
                  key: "account",
                  label: "Account",
                  sortable: true,
                  sortBy: (po) => po.account?.companyName || "",
                  header: "Account",
                  render: (po) => (
                    <div className="cell-subtle">{po.account?.companyName || "-"}</div>
                  ),
                  className: "align-top",
                },
                {
                  key: "employees",
                  label: "Employees",
                  sortable: true,
                  sortBy: (po) => (po.employees || []).map((pe: any) => pe.employee?.name).join(", ") || "",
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
                          ? (po.employees || []).map((pe: any) => pe.employee?.name || "Employee").join(", ")
                          : "-"}
                      </span>
                      <span className="cell-subtle">{po.account?.companyName || "-"}</span>
                    </div>
                  ),
                  className: "align-top",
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
                    <div className="cell-stack">
                      <span className="cell-title">{formatDate(po.poDate)}</span>
                    </div>
                  ),
                  className: "align-top",
                },
                {
                  key: "totalAmount",
                  label: "PO Amount",
                  sortable: true,
                  sortBy: (po) => Number(po.cumulativeAmount ?? po.poAmount ?? 0),
                  header: <span className="amount-cell block w-full text-right">PO Amount</span>,
                  render: (po) => (
                    <div className="text-sm amount-cell text-right font-medium">
                      {formatCurrency(po.cumulativeAmount ?? po.poAmount ?? 0)}
                    </div>
                  ),
                  className: "amount-cell align-top",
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
                ].some((v: string) => v.toLowerCase().includes(q));
              })}
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
