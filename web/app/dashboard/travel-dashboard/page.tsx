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
  billsPendingSubmission: number;
  billsNotYetInvoiced: number;
  amendmentsNeeded: number;
  remainingBalance: number;
};

export default function TravelDashboardPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");

  const exportToCsv = () => {
    const headers = [
      "PO Number",
      "Employee",
      "Total Allowed",
      "Advance Paid",
      "Bills Submitted",
      "Bills Pending Submission",
      "Bills Not Yet Invoiced",
      "Invoices Raised",
      "Amendments Needed",
      "Remaining Balance",
    ];
    const lines = filtered.map((r) => [
      r.poNumber || "-",
      r.employeeName || "-",
      String(r.totalAllowed ?? 0),
      String(r.advancePaid ?? 0),
      String(r.billsSubmitted ?? 0),
      String(r.billsPendingSubmission ?? 0),
      String(r.billsNotYetInvoiced ?? 0),
      String(r.invoicesRaised ?? 0),
      String(r.amendmentsNeeded ?? 0),
      String(r.remainingBalance ?? 0),
    ]);
    const escape = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(","), ...lines.map((row) => row.map(escape).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "travel-dashboard.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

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
            <button className="btn-icon" type="button" onClick={exportToCsv}>
              Export Excel
            </button>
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
            { key: "pendingSubmission", header: <span className="amount-cell block w-full">Bills Pending Submission</span>, render: (r) => formatCurrency(r.billsPendingSubmission), className: "amount-cell" },
            { key: "notInvoiced", header: <span className="amount-cell block w-full">Bills Not Yet Invoiced</span>, render: (r) => formatCurrency(r.billsNotYetInvoiced), className: "amount-cell" },
            { key: "raised", header: <span className="amount-cell block w-full">Invoices Raised</span>, render: (r) => formatCurrency(r.invoicesRaised), className: "amount-cell" },
            { key: "amendments", header: <span className="amount-cell block w-full">Amendments Needed</span>, render: (r) => formatCurrency(r.amendmentsNeeded), className: "amount-cell" },
            { key: "balance", header: <span className="amount-cell block w-full">Remaining Balance</span>, render: (r) => formatCurrency(r.remainingBalance), className: "amount-cell" },
          ]}
          data={filtered}
        />
      </div>
    </AppShell>
  );
}
