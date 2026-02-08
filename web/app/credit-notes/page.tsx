"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { SearchInput } from "../../components/SearchInput";
import { FileText, Plus, Receipt } from "lucide-react";
import { highlight } from "../../lib/search";
import { formatCurrency } from "../../lib/formatCurrency";

const statusBadge = (status: string) => {
  if (status === "ISSUED") return "badge badge-success";
  if (status === "ADJUSTED") return "badge badge-warning";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function CreditNotesPage() {
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/credit-notes");
    setNotes(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function openPdf(id: string) {
    const token = getToken();
    const url = `${API_BASE_URL}/credit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    window.location.href = `/credit-notes/${id}`;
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
              <button className="btn-icon" onClick={() => (window.location.href = "/credit-notes/create")}>
                <Plus className="h-5 w-5" />
                <span>Create</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <DataTable
            columns={[
              {
                key: "creditNote",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <Receipt className="h-4 w-4" />
                    Credit Note
                  </span>
                ),
                render: (note) => (
                  <div className="space-y-1">
                    <div className="cell-title">{highlight(note.creditNoteNumber, search)}</div>
                    <div className="cell-subtle">Invoice: {highlight(note.invoice?.invoiceNumber || "-", search)}</div>
                  </div>
                ),
              },
              { key: "date", header: "Date", render: (note) => note.creditNoteDate?.slice(0, 10) },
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
                  <div className="flex gap-2">
                    <button className="btn-view" type="button" onClick={() => openDetails(note.id)}>
                      Details
                    </button>
                    <button className="btn-view" type="button" onClick={() => openPdf(note.id)}>
                      <FileText className="h-4 w-4" />
                      Download PDF
                    </button>
                  </div>
                ),
              },
            ]}
            data={notes.filter((note) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [
                note.creditNoteNumber,
                note.invoice?.invoiceNumber || "",
                note.status || "",
              ].some((v: string) => v.toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
