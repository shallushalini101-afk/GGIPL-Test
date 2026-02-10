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
          Travel records are auto-generated from active Travel POs.
        </div>
        <DataTable
          columns={[
            { key: "po", header: "PO #", render: (r) => highlight(r.poNumber || "-", search) },
            {
              key: "employee",
              header: "Employee",
              render: (r) =>
                r.employeeId ? (
                  <button
                    className="text-primary underline text-left"
                    type="button"
                    onClick={() => { window.location.href = `/employees/${r.employeeId}`; }}
                  >
                    {highlight(r.employeeName || "-", search)}
                  </button>
                ) : (
                  highlight(r.employeeName || "-", search)
                ),
            },
            { key: "allowed", header: <span className="amount-cell block w-full">Total Allowed</span>, render: (r) => formatCurrency(r.totalAllowed), className: "amount-cell" },
            { key: "advance", header: <span className="amount-cell block w-full">Advance Paid</span>, render: (r) => formatCurrency(r.advancePaid), className: "amount-cell" },
            { key: "submitted", header: <span className="amount-cell block w-full">Bills Submitted</span>, render: (r) => formatCurrency(r.billsSubmitted), className: "amount-cell" },
            { key: "pending", header: <span className="amount-cell block w-full">Bills Pending</span>, render: (r) => formatCurrency(r.billsPending), className: "amount-cell" },
            { key: "raised", header: <span className="amount-cell block w-full">Invoices Raised</span>, render: (r) => formatCurrency(r.invoicesRaised), className: "amount-cell" },
            { key: "balance", header: <span className="amount-cell block w-full">Remaining Balance</span>, render: (r) => formatCurrency(r.remainingBalance), className: "amount-cell" },
          ]}
          data={filtered}
        />
      </div>
    </AppShell>
  );
}
