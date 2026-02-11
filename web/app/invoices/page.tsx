"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { FileText, Trash2, Eye, Download, Send, Plus, Pencil } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { IconButton } from "../../components/ui/IconButton";

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/invoices");
    setInvoices(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function openPdf(id: string) {
    const token = getToken();
    const url = `${API_BASE_URL}/invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    window.location.href = `/invoices/${id}`;
  }

  function openPreview(id: string) {
    window.location.href = `/invoices/${id}/preview`;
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
      toast.push(err.message || "Failed to delete invoice.", "error");
    }
  }

  async function onSubmitIrn(inv: any) {
    if (inv.status !== "DRAFT" || inv.irnRecord) {
      toast.push("Only draft invoices can be submitted", "error");
      return;
    }
    if (!confirm("Generate IRN for this invoice?")) return;
    try {
      await apiFetch(`/invoices/${inv.id}/submit`, { method: "POST" });
      toast.push("IRN submitted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to submit IRN.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Invoice List
            </h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search invoices..." value={search} onChange={setSearch} />
              <button className="btn-icon" onClick={() => { window.location.href = "/invoices/create"; }}>
                <Plus className="h-5 w-5" />
                <span>Create Invoice</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <DataTable
            columns={[
              {
                key: "invoice",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Invoice
                  </span>
                ),
                render: (inv) => (
                  <div className="space-y-1">
                      <button
                        className="text-primary underline"
                        type="button"
                        onClick={() => openDetails(inv.id)}
                      >
                        {highlight(inv.invoiceNumber, search)}
                      </button>
                  </div>
                ),
              },
              {
                key: "po",
                header: "PO",
                render: (inv) => (
                  inv.purchaseOrder?.id ? (
                    <button
                      className="text-primary underline"
                      type="button"
                      onClick={() => { window.location.href = `/purchase-orders/${inv.purchaseOrder.id}`; }}
                    >
                      {highlight(inv.purchaseOrder?.poNumber || "-", search)}
                    </button>
                  ) : (
                    highlight(inv.purchaseOrder?.poNumber || "-", search)
                  )
                ),
              },
              { key: "date", header: "Date", render: (inv) => inv.invoiceDate?.slice(0, 10) },
              {
                key: "status",
                header: "Status",
                render: (inv) => {
                  const status = inv.status || "-";
                  const cls =
                    status === "IRN_GENERATED"
                      ? "badge badge-success"
                      : status === "SUBMITTED"
                      ? "badge badge-warning"
                      : status === "CANCELLED"
                      ? "badge badge-danger"
                      : "badge badge-muted";
                  return <span className={cls}>{status}</span>;
                },
              },
              {
                key: "creditNotes",
                header: "Credit Notes",
                render: (inv) =>
                  inv.creditNotes && inv.creditNotes.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {inv.creditNotes.map((c: any) => (
                        <button
                          key={c.id || c.creditNoteNumber}
                          className="text-primary underline"
                          type="button"
                          onClick={() => { window.location.href = `/credit-notes/${c.id}`; }}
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
                  const canSubmitIrn = inv.status === "DRAFT" && !inv.irnRecord;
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
                        icon={<Send className="h-4 w-4" />}
                        tooltip={canSubmitIrn ? "Generate IRN" : "Only draft invoices can be submitted"}
                        onClick={() => onSubmitIrn(inv)}
                        disabled={!canSubmitIrn}
                        ariaLabel="Generate IRN"
                      />
                      <IconButton
                        icon={<Download className="h-4 w-4" />}
                        tooltip={inv.status === "CANCELLED" ? "Cancelled invoices cannot be downloaded" : "Download PDF"}
                        onClick={() => openPdf(inv.id)}
                        disabled={inv.status === "CANCELLED"}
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
              if (!q) return true;
              return [inv.invoiceNumber, inv.purchaseOrder?.poNumber || "", inv.status || ""].some((v: string) => v.toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
