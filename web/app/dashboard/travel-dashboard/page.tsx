"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { DataTable } from "../../../components/DataTable";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";
import { formatCurrency } from "../../../lib/formatCurrency";

type Row = {
  poId: string;
  poNumber: string;
  employeeId: string;
  employeeName: string;
  totalAllowed: number;
  advancePaid: number;
  billsSubmitted: number;
  invoicesRaised: number;
  billsPending: number;
  remainingBalance: number;
};

export default function TravelDashboardPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<Row[]>("/travel-dashboard").then(setRows).catch(() => setRows([]));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.poNumber, r.employeeName].some((v) => (v || "").toLowerCase().includes(q))
    );
  }, [rows, search]);

  return (
    <AppShell>
      <div className="section-card space-y-4">
        <div className="section-header">
          <h1 className="section-title">Travel Dashboard</h1>
          <div className="flex items-center gap-2">
            <SearchInput className="max-w-sm" placeholder="Search by PO or Employee..." value={search} onChange={(v) => { setSearch(v); }} />
          </div>
        </div>
        <div className="rounded-lg border border-border bg-white px-4 py-3 text-sm text-textMuted">
          Travel records are auto-generated from approved Travel POs.
        </div>
        <DataTable
          columns={[
            { key: "po", header: "PO #", render: (r) => highlight(r.poNumber || "-", search) },
            { key: "employee", header: "Employee", render: (r) => highlight(r.employeeName || "-", search) },
            { key: "allowed", header: "Total Allowed", render: (r) => formatCurrency(r.totalAllowed), className: "amount-cell" },
            { key: "advance", header: "Advance Paid", render: (r) => formatCurrency(r.advancePaid), className: "amount-cell" },
            { key: "submitted", header: "Bills Submitted", render: (r) => formatCurrency(r.billsSubmitted), className: "amount-cell" },
            { key: "pending", header: "Bills Pending", render: (r) => formatCurrency(r.billsPending), className: "amount-cell" },
            { key: "raised", header: "Invoices Raised", render: (r) => formatCurrency(r.invoicesRaised), className: "amount-cell" },
            { key: "balance", header: "Remaining Balance", render: (r) => formatCurrency(r.remainingBalance), className: "amount-cell" },
          ]}
          data={filtered}
        />
      </div>
    </AppShell>
  );
}
