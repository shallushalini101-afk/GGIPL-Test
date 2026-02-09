"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { SearchInput } from "../../components/SearchInput";
import { Plus, Receipt, Trash2, Eye, Download } from "lucide-react";
import { highlight } from "../../lib/search";
import { formatCurrency } from "../../lib/formatCurrency";
import { useToast } from "../../components/ToastProvider";
import { IconButton } from "../../components/ui/IconButton";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function DebitNotesPage() {
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/debit-notes");
    setNotes(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function openPdf(id: string) {
    const token = getToken();
    const url = `${API_BASE_URL}/debit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete(note: any) {
    if (note.status === "CANCELLED") {
      toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
      return;
    }
    if (note.status !== "DRAFT") {
      toast.push("Invoice already issued, cannot delete", "error");
      return;
    }
    if (!confirm("Delete this debit note?")) return;
    try {
      await apiFetch(`/debit-notes/${note.id}`, { method: "DELETE" });
      toast.push("Debit note deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete debit note.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Debit Notes
            </h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search debit notes..." value={search} onChange={setSearch} />
              <button className="btn-icon" onClick={() => (window.location.href = "/debit-notes/create")}>
                <Plus className="h-5 w-5" />
                <span>Create</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <DataTable
            columns={[
              {
                key: "debitNote",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <Receipt className="h-4 w-4" />
                    Debit Note
                  </span>
                ),
                render: (note) => (
                  <div className="space-y-1">
                    <div className="cell-title">{highlight(note.debitNoteNumber, search)}</div>
                    <div className="cell-subtle">Invoice: {highlight(note.referenceInvoice?.invoiceNumber || "-", search)}</div>
                  </div>
                ),
              },
              { key: "date", header: "Date", render: (note) => note.createdAt?.slice(0, 10) },
              {
                key: "status",
                header: "Status",
                render: (note) => <span className={statusBadge(note.status)}>{note.status}</span>,
              },
              {
                key: "total",
                header: <span className="amount-cell block w-full">Total</span>,
                render: (note) => formatCurrency(note.total || 0),
                className: "amount-cell",
              },
              {
                key: "actions",
                header: "Actions",
                render: (note) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Eye className="h-4 w-4" />}
                      tooltip="Details"
                      onClick={() => (window.location.href = `/debit-notes/${note.id}`)}
                      ariaLabel="Details"
                    />
                    <IconButton
                      icon={<Download className="h-4 w-4" />}
                      tooltip={note.status === "CANCELLED" ? "Cancelled notes cannot be downloaded" : "Download PDF"}
                      onClick={() => {
                        if (note.status === "CANCELLED") {
                          toast.push("This debit note is cancelled and cannot be opened or deleted", "error");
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
                note.debitNoteNumber,
                note.referenceInvoice?.invoiceNumber || "",
                note.status || "",
              ].some((v: string) => v.toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
