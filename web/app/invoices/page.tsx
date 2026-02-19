"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import { PageShell } from "../../components/PageShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { FileText, Trash2, Eye, Download, Send, Plus, Pencil } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { IconButton } from "../../components/ui/IconButton";
import { formatBillingMonth, formatDate } from "../../lib/dateUtils";

function withSPrefix(value: string | undefined) {
  const upper = String(value || "").toUpperCase().trim();
  if (!upper) return "";
  return upper.startsWith("S-") ? upper : `S-${upper.replace(/^S-?/i, "")}`;
}

export default function InvoicesPage() {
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
  ).sort((a, b) => b.localeCompare(a));

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any[]>("/invoices");
      setInvoices(Array.isArray(data) ? data : []);
    } catch {
      setInvoices([]);
      toast.push("Failed to load invoices.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Auto-refresh when page becomes visible (e.g., navigating back from create/edit)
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


  function openPdf(id: string) {
    if (!id) {
      toast.push("Invalid invoice record.", "error");
      return;
    }
    const token = getToken();
    const url = `${API_BASE_URL}/invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    if (!id) {
      toast.push("Invalid invoice record.", "error");
      return;
    }
    router.push(`/invoices/${id}`);
  }

  async function openPurchaseOrder(poId?: string) {
    if (!poId) return;
    try {
      let currentId = poId;
      const visited = new Set<string>();
      for (let i = 0; i < 8; i++) {
        if (!currentId || visited.has(currentId)) break;
        visited.add(currentId);
        const po = await apiFetch<any>(`/purchase-orders/${currentId}`);
        if (!po?.supersededByPoId) break;
        currentId = po.supersededByPoId;
      }
      router.push(`/purchase-orders/${currentId}`);
    } catch {
      router.push(`/purchase-orders/${poId}`);
    }
  }

  function openPreview(id: string) {
    if (!id) {
      toast.push("Invalid invoice record.", "error");
      return;
    }
    router.push(`/invoices/${id}/preview`);
  }

  async function onDelete(inv: any) {
    if (inv.status !== "DRAFT" || inv.irnRecord) {
      toast.push("Cannot delete invoice once IRN is issued or cancelled", "error");
      return;
    }
    if (!confirm("Delete this invoice?")) return;
    try {
      await apiFetch(`/invoices/${inv.id}`, { method: "DELETE" });
      toast.push("Invoice deleted.", "success");
      await load();
    } catch (err: any) {
      // toast handled by apiFetch
    }
  }

  const PageShellActions = (
    <div className="flex items-center gap-3 w-full sm:w-auto">
      <SearchInput className="w-full sm:max-w-xs" placeholder="Search Invoice #, PO #, Employee..." value={search} onChange={setSearch} />
      <select
        className="input w-full sm:w-44"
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
      <button className="btn-action btn-action-create flex-shrink-0" onClick={() => { router.push("/invoices/create"); }}>
        <Plus className="h-5 w-5" />
        <span className="hidden sm:inline">Create Invoice</span>
      </button>
      {loading && <LoadingSpinner />}
    </div>
  );

  return (
    <AppShell>
      <PageShell
        title="Invoices"
        actions={PageShellActions}
      >
        <div className="section-card">
          <DataTable
            columns={[
              {
                key: "sr",
                header: "#",
                sortable: false,
                render: (_inv, idx) => <span className="text-textMuted font-mono text-sm">{(idx + 1).toString().padStart(2, "0")}</span>,
              },
              {
                key: "invoice",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Invoice
                  </span>
                ),
                sortable: true,
                render: (inv) => (
                  <div className="space-y-1">
                    <span>{highlight(withSPrefix(inv.invoiceNumber), search)}</span>
                  </div>
                ),
              },
              {
                key: "po",
                header: "PO",
                sortable: true,
                sortBy: (inv) => inv.purchaseOrder?.poNumber || "",
                render: (inv) => (
                  inv.purchaseOrder?.id ? (
                    <button
                      className="text-primary underline"
                      type="button"
                      onClick={() => { openPurchaseOrder(inv.purchaseOrder.id); }}
                    >
                      {highlight(inv.purchaseOrder?.poNumber || "-", search)}
                    </button>
                  ) : (
                    highlight(inv.purchaseOrder?.poNumber || "-", search)
                  )
                ),
              },
              {
                key: "date",
                header: "Date",
                sortable: true,
                sortBy: (inv) => inv.invoiceDate,
                render: (inv) => formatDate(inv.invoiceDate),
              },
              {
                key: "billingMonth",
                header: "Billing Month",
                sortable: true,
                sortBy: (inv) => deriveBillingMonthKey(inv),
                render: (inv) => formatBillingMonth(deriveBillingMonthKey(inv)),
              },
              {
                key: "status",
                header: "Status",
                sortable: true,
                render: (inv) => {
                  const status = inv.status || "-";
                  let cls = "badge badge-muted";
                  if (status === "IRN_GENERATED") cls = "badge badge-irn-generated";
                  else if (status === "SUBMITTED") cls = "badge badge-success";
                  else if (status === "CANCELLED") cls = "badge badge-cancelled";
                  else if (status === "DRAFT") cls = "badge badge-muted";

                  return <span className={cls}>{status}</span>;
                },
              },
              {
                key: "creditNotes",
                header: "Credit Notes",
                render: (inv) =>
                  Array.isArray(inv.creditNotes) && inv.creditNotes.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {inv.creditNotes.map((c: any) => (
                        <button
                          key={c.id || c.creditNoteNumber}
                          className="text-primary underline"
                          type="button"
                          onClick={() => { router.push(`/credit-notes/${c.id}`); }}
                        >
                          {c.creditNoteNumber}
                        </button>
                      ))}
                    </div>
                  ) : (
                    "-"
                  ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (inv) => {
                  const canDelete = inv.status === "DRAFT" && !inv.irnRecord;
                  return (
                    <div className="table-actions">
                      <IconButton
                        icon={<Pencil className="h-4 w-4" />}
                        tooltip="Edit"
                        onClick={() => openDetails(inv.id)}
                        ariaLabel="Edit"
                      />
                      <IconButton
                        icon={<Eye className="h-4 w-4" />}
                        tooltip="Preview PDF"
                        onClick={() => openPreview(inv.id)}
                        ariaLabel="Preview PDF"
                        className="icon-button-eye"
                      />
                      <IconButton
                        icon={<Download className="h-4 w-4" />}
                        tooltip="Download PDF"
                        onClick={() => openPdf(inv.id)}
                        ariaLabel="Download PDF"
                      />
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Delete"
                        onClick={() => onDelete(inv)}
                        disabled={!canDelete}
                        ariaLabel="Delete"
                      />
                    </div>
                  );
                },
              },
            ]}
            data={invoices.filter((inv) => {
              const q = search.trim().toLowerCase();
              const billingMonthKey = deriveBillingMonthKey(inv);
              if (billingMonthFilter && billingMonthKey !== billingMonthFilter) return false;
              if (!q) return true;
              return [withSPrefix(inv.invoiceNumber), inv.purchaseOrder?.poNumber || "", inv.status || "", formatBillingMonth(billingMonthKey)]
                .some((v) => String(v || "").toLowerCase().includes(q));
            })}
          />
        </div>
      </PageShell>
    </AppShell>
  );
}
