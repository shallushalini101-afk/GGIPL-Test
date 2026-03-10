"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, Trash2, Eye, Download, Pencil, Send } from "lucide-react";
import { SearchInput } from "../../components/SearchInput";
import { highlight } from "../../lib/search";
import { IconButton } from "../../components/ui/IconButton";
import { formatBillingMonth, formatDate } from "../../lib/dateUtils";
import { formatRoundedTotalCurrency } from "../../lib/formatCurrency";

function withSPrefix(value: string | undefined) {
  const upper = String(value || "").toUpperCase().trim();
  if (!upper) return "";
  return upper.startsWith("S-") ? upper : `S-${upper.replace(/^S-?/i, "")}`;
}

function normalizeWorkflowStatus(status: string | undefined) {
  if (status === "DRAFT" || status === "SUBMITTED" || status === "PAID" || status === "REJECTED" || status === "CANCELLED") return status;
  return "DRAFT";
}

export default function TravelInvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [billingMonthFilter, setBillingMonthFilter] = useState("");
  const toast = useToast();
  const deriveBillingMonthKey = (inv: any) => {
    const explicit = String(inv?.billingMonth || "").trim();
    if (explicit) return explicit;
    const invoiceDate = String(inv?.invoiceDate || "");
    return /^\d{4}-\d{2}-\d{2}/.test(invoiceDate) ? invoiceDate.slice(0, 7) : "";
  };

  const billingMonthOptions = Array.from(
    new Set(
      (invoices || [])
        .map((inv) => deriveBillingMonthKey(inv))
        .filter(Boolean)
    )
  ).sort((a, b) => b.localeCompare(a) as any) as string[];

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any[]>("/travel-invoices");
      setInvoices(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setInvoices([]);
      toast.push(err?.message || "Failed to load travel invoices.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Auto-refresh when page becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') load();
    };
    const handleFocus = () => load();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  function openPdf(id: string) {
    if (!id) {
      toast.push("Invalid travel invoice record.", "error");
      return;
    }
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    if (!id) {
      toast.push("Invalid travel invoice record.", "error");
      return;
    }
    router.push(`/tr-invoices/${id}`);
  }

  function openEdit(id: string) {
    if (!id) {
      toast.push("Invalid travel invoice record.", "error");
      return;
    }
    router.push(`/tr-invoices/${id}?edit=1`);
  }

  function openPreview(id: string) {
    if (!id) {
      toast.push("Invalid travel invoice record.", "error");
      return;
    }
    router.push(`/tr-invoices/${id}/preview`);
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this travel invoice?")) return;
    try {
      await apiFetch(`/travel-invoices/${id}`, { method: "DELETE" });
      toast.push("Travel invoice deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete travel invoice.", "error");
    }
  }

  async function onIssueIrn(id: string) {
    if (!confirm("Generate IRN for this travel invoice?")) return;
    try {
      await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      toast.push("IRN generated.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to generate IRN.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title">Travel Invoice List</h2>
            <div className="flex items-center gap-3">
              <SearchInput className="w-full sm:max-w-xs" placeholder="Search Invoice #, PO #, Employee..." value={search} onChange={setSearch} />
              <select
                className="input w-44"
                value={billingMonthFilter}
                onChange={(e) => setBillingMonthFilter(e.target.value)}
              >
                <option value="">All Months</option>
                {billingMonthOptions.map((month) => (
                  <option key={month} value={month}>
                    {formatBillingMonth(month)}
                  </option>
                ))}
              </select>
              <button className="btn-action btn-action-create" onClick={() => { router.push("/tr-invoices/create"); }}>
                <Plus className="h-5 w-5" />
                <span>Create Travel Invoice</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <DataTable
            columns={[
              {
                key: "sr",
                header: "#",
                sortable: false,
                render: (_inv, idx) => <span className="text-textMuted font-mono text-sm">{(idx + 1).toString().padStart(2, "0")}</span>,
              },
              {
                key: "tr",
                header: "Invoices",
                sortable: true,
                render: (inv) => <span>{highlight(withSPrefix(inv.trNumber), search)}</span>,
              },
              {
                key: "po",
                header: "PO Number",
                sortable: true,
                sortBy: (inv) => inv.customPoNumber || inv.purchaseOrder?.poNumber,
                render: (inv) => {
                  const displayPo = inv.customPoNumber || inv.purchaseOrder?.poNumber || "-";
                  return inv.purchaseOrder?.id ? (
                    <button
                      className="text-primary underline"
                      type="button"
                      onClick={() => { router.push(`/purchase-orders/${inv.purchaseOrder.id}`); }}
                    >
                      {highlight(displayPo, search)}
                    </button>
                  ) : (
                    highlight(displayPo, search)
                  );
                },
              },
              {
                key: "employee",
                header: "Employee",
                sortable: true,
                sortBy: (inv) => inv.employee?.name,
                render: (inv) =>
                  inv.employeeId ? (
                    <button
                      className="text-primary underline text-left"
                      type="button"
                      onClick={() => { router.push(`/employees/${inv.employeeId}`); }}
                    >
                      {highlight(inv.employee?.name || "-", search)}
                    </button>
                  ) : (
                    highlight(inv.employee?.name || "-", search)
                  ),
              },
              { key: "date", header: "Date", sortable: true, render: (inv) => formatDate(inv.invoiceDate) },
              { key: "billingMonth", header: "Billing Month", sortable: true, sortBy: (inv) => deriveBillingMonthKey(inv), render: (inv) => formatBillingMonth(deriveBillingMonthKey(inv)) },
              { key: "total", header: "Total", sortable: true, render: (inv) => formatRoundedTotalCurrency(inv.total) },
              {
                key: "status",
                header: "Status",
                sortable: true,
                sortBy: (inv) => inv.internalStatus ?? inv.status,
                render: (inv) => {
                  const workflowStatus = normalizeWorkflowStatus(inv.internalStatus ?? inv.status);
                  const workflowCls =
                    workflowStatus === "PAID"
                      ? "badge badge-success"
                      : workflowStatus === "SUBMITTED"
                        ? "badge badge-warning"
                        : workflowStatus === "REJECTED" || workflowStatus === "CANCELLED"
                          ? "badge badge-danger"
                          : "badge badge-muted";
                  const irnStatus = String(inv.irnStatus || "IRN_DRAFT");
                  const irnLabel = irnStatus === "IRN_GENERATED" ? "IRN GENERATED" : irnStatus === "IRN_CANCELLED" ? "IRN CANCELLED" : "IRN DRAFT";
                  const irnCls = irnStatus === "IRN_GENERATED" ? "badge badge-success" : irnStatus === "IRN_CANCELLED" ? "badge badge-danger" : "badge badge-muted";
                  return (
                    <div className="flex flex-col gap-1 items-start">
                      <span className={workflowCls}>{highlight(workflowStatus, search)}</span>
                      <span className={irnCls}>{highlight(irnLabel, search)}</span>
                    </div>
                  );
                },
              },
              {
                key: "actions",
                header: "Actions",
                render: (inv) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Pencil className="h-4 w-4" />}
                      tooltip="Edit"
                      onClick={() => openEdit(inv.id)}
                      ariaLabel="Edit"
                    />
                    <IconButton
                      icon={<Eye className="h-4 w-4" />}
                      tooltip="Preview PDF"
                      onClick={() => openPreview(inv.id)}
                      ariaLabel="Preview PDF"
                      className="icon-button-eye"
                    />
                    {/* <IconButton
                      icon={<Send className="h-4 w-4" />}
                      tooltip="Generate IRN"
                      onClick={() => onIssueIrn(inv.id)}
                      ariaLabel="Generate IRN"
                      disabled={(inv.internalStatus ?? inv.status) !== "DRAFT" || (inv.irnStatus && inv.irnStatus !== "IRN_DRAFT")}
                    /> */}
                    <IconButton
                      icon={<Download className="h-4 w-4" />}
                      tooltip="Download PDF"
                      onClick={() => openPdf(inv.id)}
                      // disabled={inv.status === "CANCELLED"} // Enabled
                      ariaLabel="Download PDF"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip="Delete"
                      onClick={() => onDelete(inv.id)}
                      ariaLabel="Delete"
                      disabled={String(inv.irnStatus || "IRN_DRAFT") !== "IRN_DRAFT" || Boolean(inv.irnRecord)}
                    />
                  </div>
                ),
              },
            ]}
            data={invoices.filter((inv) => {
              const q = search.trim().toLowerCase();
              const billingMonthKey = deriveBillingMonthKey(inv);
              if (billingMonthFilter && billingMonthKey !== billingMonthFilter) return false;
              if (!q) return true;

              const workflowStatus = normalizeWorkflowStatus(inv.internalStatus ?? inv.status);
              const irnStatus = String(inv.irnStatus || "IRN_DRAFT");
              const irnLabel = irnStatus === "IRN_GENERATED" ? "IRN GENERATED" : irnStatus === "IRN_CANCELLED" ? "IRN CANCELLED" : "IRN DRAFT";

              return [
                withSPrefix(inv.trNumber),
                inv.customPoNumber || "",
                inv.purchaseOrder?.poNumber || "",
                inv.employee?.name || "",
                workflowStatus,
                irnLabel
              ].some((v) => String(v || "").toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
