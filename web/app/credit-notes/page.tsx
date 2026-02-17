"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { SearchInput } from "../../components/SearchInput";
import { Plus, Receipt, Trash2, Eye, Download, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { highlight } from "../../lib/search";
import { formatCurrency } from "../../lib/formatCurrency";
import { useToast } from "../../components/ToastProvider";
import { IconButton } from "../../components/ui/IconButton";
import { formatDate } from "../../lib/dateUtils";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "ADJUSTED") return "badge badge-warning";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function CreditNotesPage() {
  const router = useRouter();
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any[]>("/credit-notes");
      setNotes(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setNotes([]);
      toast.push(err?.message || "Failed to load credit notes.", "error");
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
    const token = getToken();
    const url = `${API_BASE_URL}/credit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    router.push(`/credit-notes/${id}`);
  }

  function openPreview(id: string) {
    router.push(`/credit-notes/${id}/preview`);
  }

  function formatPoNumber(value: string | null | undefined) {
    if (!value) return "-";
    return value.toUpperCase().startsWith("PO-") ? value : `PO-${value}`;
  }

  function formatInvNumber(value: string | null | undefined) {
    if (!value) return "-";
    return value.toUpperCase().startsWith("INV-") ? value : `Inv-${value}`;
  }

  async function onDelete(note: any) {
    if (note.status !== "DRAFT") {
      toast.push("Invoice already issued, cannot delete", "error");
      return;
    }
    if (!confirm("Delete this credit note?")) return;
    try {
      await apiFetch(`/credit-notes/${note.id}`, { method: "DELETE" });
      toast.push("Credit note deleted.", "success");
      await load();
    } catch (err: any) {
      // toast handled by apiFetch
    }
  }

  async function onIssue(note: any) {
    if (note.status !== "DRAFT" || note.irnRecord) {
      toast.push("Only draft notes can be issued", "error");
      return;
    }
    if (!confirm("Generate IRN for this credit note?")) return;
    try {
      await apiFetch(`/credit-notes/${note.id}/issue`, { method: "POST" });
      toast.push("IRN generated.", "success");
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
            <h2 className="section-title flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Credit Notes
            </h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search credit notes..." value={search} onChange={setSearch} />
              <button className="btn-action btn-action-create" onClick={() => { router.push("/credit-notes/create"); }}>
                <Plus className="h-5 w-5" />
                <span>Create</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <div className="mb-4 text-sm text-textMuted font-medium">
            Total Available Credit:{" "}
            {formatCurrency(
              notes.reduce((sum, note) => {
                const remainingTaxable = Number(note.remainingTaxable || 0);
                const remainingGst =
                  Number(note.remainingCgst || 0) +
                  Number(note.remainingSgst || 0) +
                  Number(note.remainingIgst || 0);
                return sum + remainingTaxable + remainingGst;
              }, 0)
            )}
          </div>
          <DataTable
            columns={[
              {
                key: "sr",
                header: "#",
                render: (_note, idx) => <span className="text-textMuted font-mono text-sm">{(idx + 1).toString().padStart(2, "0")}</span>,
              },
              {
                key: "creditNoteNumber",
                label: "Credit Note",
                sortable: true,
                header: (
                  <span className="inline-flex items-center gap-2">
                    <Receipt className="h-4 w-4" />
                    Credit Note
                  </span>
                ),
                render: (note) => (
                  <div className="space-y-1">
                    <span className="cell-title text-left font-bold">
                      {highlight(note.creditNoteNumber, search)}
                    </span>
                    <div className="cell-subtle text-xs">
                      {note.invoice?.purchaseOrder?.id ? (
                        <button
                          className="text-primary underline"
                          type="button"
                          onClick={() => { router.push(`/purchase-orders/${note.invoice.purchaseOrder.id}`); }}
                        >
                          {highlight(formatPoNumber(note.poNumber || "-"), search)}
                        </button>
                      ) : (
                        highlight(formatPoNumber(note.poNumber || "-"), search)
                      )}
                      {" ("}
                      {note.invoiceId ? (
                        <button
                          className="text-primary underline"
                          type="button"
                          onClick={() => { router.push(`/invoices/${note.invoiceId}`); }}
                        >
                          {highlight(formatInvNumber(note.invoiceNumber || note.referenceInvoice?.invoiceNumber || "-"), search)}
                        </button>
                      ) : (
                        highlight(formatInvNumber(note.invoiceNumber || note.referenceInvoice?.invoiceNumber || "-"), search)
                      )}
                      {")"}
                    </div>
                  </div>
                ),
              },
              {
                key: "creditNoteDate",
                header: "Date",
                sortable: true,
                render: (note) => formatDate(note.creditNoteDate),
              },
              {
                key: "status",
                header: "Status",
                sortable: true,
                render: (note) => <span className={statusBadge(note.status)}>{note.status}</span>,
              },
              {
                key: "total",
                header: <span className="amount-cell block w-full text-right">Total</span>,
                sortable: true,
                sortBy: (note) => Number(note.total || 0),
                render: (note) => (
                  <div className="text-right font-medium">{formatCurrency(note.total || 0)}</div>
                ),
                className: "amount-cell",
              },
              {
                key: "actions",
                header: "Actions",
                render: (note) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Pencil className="h-4 w-4" />}
                      tooltip={note.status === "DRAFT" ? "Edit" : "Edit locked after IRN generation/cancellation"}
                      onClick={() => openDetails(note.id)}
                      ariaLabel="Edit"
                      disabled={note.status !== "DRAFT"}
                    />
                    <IconButton
                      icon={<Eye className="h-4 w-4" />}
                      tooltip="Preview PDF"
                      onClick={() => openPreview(note.id)}
                      ariaLabel="Preview PDF"
                      className="icon-button-eye"
                    />
                    <IconButton
                      icon={<Download className="h-4 w-4" />}
                      tooltip={note.status === "CANCELLED" ? "Cancelled notes cannot be downloaded" : "Download PDF"}
                      onClick={() => {
                        if (note.status === "CANCELLED") {
                          toast.push("This credit note is cancelled and cannot be modified", "error");
                          return;
                        }
                        openPdf(note.id);
                      }}
                      disabled={note.status === "CANCELLED"}
                      ariaLabel="Download PDF"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip={note.status !== "DRAFT" ? "Invoice already issued, cannot delete" : "Delete"}
                      onClick={() => onDelete(note)}
                      ariaLabel="Delete"
                      disabled={note.status !== "DRAFT"}
                    />
                  </div>
                ),
              },
            ]}
            data={notes.filter((note) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [
                note.creditNoteNumber,
                note.poNumber || "",
                note.status || "",
              ].some((v) => String(v || "").toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
