"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { DataTable } from "../../../components/DataTable";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";
import { formatCurrency } from "../../../lib/formatCurrency";

type Row = {
  poId: string;
  poNumber: string;
  poDate: string | null;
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
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");

  const exportToExcel = () => {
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
    const rows = filtered.map((r) => [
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
    const escape = (val: string) => String(val).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const tableRows = [
      `<tr>${headers.map((h) => `<th>${escape(h)}</th>`).join("")}</tr>`,
      ...rows.map((row) => `<tr>${row.map((c) => `<td>${escape(c)}</td>`).join("")}</tr>`),
    ].join("");
    const html = `<table>${tableRows}</table>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "travel-dashboard.xls";
    link.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    apiFetch<Row[]>("/travel-dashboard").then(setRows).catch(() => setRows([]));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = rows.filter((r) => {
      if (yearFilter === "all") return true;
      const year = r.poDate ? new Date(r.poDate).getFullYear().toString() : "";
      return year === yearFilter;
    });
    if (!q) return base;
    return base.filter((r) =>
      [r.poNumber, r.employeeName].some((v) => (v || "").toLowerCase().includes(q))
    );
  }, [rows, search, yearFilter]);

  const years = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.poDate) set.add(new Date(r.poDate).getFullYear().toString());
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [rows]);

  const summary = useMemo(() => {
    const totalAllowed = filtered.reduce((sum, r) => sum + Number(r.totalAllowed || 0), 0);
    const invoicesRaised = filtered.reduce((sum, r) => sum + Number(r.invoicesRaised || 0), 0);
    const pendingInvoicing = filtered.reduce((sum, r) => sum + Number(r.billsNotYetInvoiced || 0), 0);
    const remainingBalance = filtered.reduce((sum, r) => sum + Number(r.remainingBalance || 0), 0);
    const poCount = new Set(filtered.map((r) => r.poId)).size;
    return { totalAllowed, invoicesRaised, pendingInvoicing, remainingBalance, poCount };
  }, [filtered]);

  return (
    <AppShell>
      <div className="section-card space-y-4">
        <div className="section-header">
          <h1 className="section-title">Travel Dashboard</h1>
          <div className="flex items-center gap-2">
            <SearchInput className="max-w-sm" placeholder="Search by PO or Employee..." value={search} onChange={(v) => { setSearch(v); }} />
            <select
              className="input max-w-[140px]"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button className="btn-icon" type="button" onClick={exportToExcel}>
              Export Excel
            </button>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-white px-4 py-3 text-sm text-textMuted">
          Travel records are auto-generated from active Travel POs.
        </div>
        <DataTable
          columns={[
            { key: "po", header: "PO #", sortable: true, sortBy: (r) => r.poNumber, render: (r) => highlight(r.poNumber || "-", search) },
            {
              key: "employee",
              header: "Employee",
              sortable: true,
              sortBy: (r) => r.employeeName,
              render: (r) =>
                r.employeeId ? (
                  <button
                    className="text-primary underline text-left"
                    type="button"
                    onClick={() => { router.push(`/employees/${r.employeeId}`); }}
                  >
                    {highlight(r.employeeName || "-", search)}
                  </button>
                ) : (
                  highlight(r.employeeName || "-", search)
                ),
            },
            { key: "allowed", header: <span className="amount-cell block w-full">Total Allowed</span>, sortable: true, render: (r) => formatCurrency(r.totalAllowed), className: "amount-cell" },
            { key: "advance", header: <span className="amount-cell block w-full">Advance Paid</span>, sortable: true, render: (r) => formatCurrency(r.advancePaid), className: "amount-cell" },
            { key: "submitted", header: <span className="amount-cell block w-full">Bills Submitted</span>, sortable: true, render: (r) => formatCurrency(r.billsSubmitted), className: "amount-cell" },
            { key: "pendingSubmission", header: <span className="amount-cell block w-full">Bills Pending Submission</span>, sortable: true, render: (r) => formatCurrency(r.billsPendingSubmission), className: "amount-cell" },
            { key: "notInvoiced", header: <span className="amount-cell block w-full">Bills Not Yet Invoiced</span>, sortable: true, render: (r) => formatCurrency(r.billsNotYetInvoiced), className: "amount-cell" },
            { key: "raised", header: <span className="amount-cell block w-full">Invoices Raised</span>, sortable: true, render: (r) => formatCurrency(r.invoicesRaised), className: "amount-cell" },
            { key: "amendments", header: <span className="amount-cell block w-full">Amendments Needed</span>, sortable: true, render: (r) => formatCurrency(r.amendmentsNeeded), className: "amount-cell" },
            { key: "balance", header: <span className="amount-cell block w-full">Remaining Balance</span>, sortable: true, render: (r) => formatCurrency(r.remainingBalance), className: "amount-cell" },
          ]}
          data={filtered}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-red-600 bg-red-600 px-4 py-3 text-white">
            <div className="text-sm">Total Travel Budget</div>
            <div className="text-xl font-semibold">{formatCurrency(summary.totalAllowed)}</div>
            <div className="text-xs">{summary.poCount} POs</div>
          </div>
          <div className="rounded-lg border border-emerald-500 bg-emerald-500 px-4 py-3 text-white">
            <div className="text-sm">Invoices Raised</div>
            <div className="text-xl font-semibold">{formatCurrency(summary.invoicesRaised)}</div>
            <div className="text-xs">{summary.poCount} POs</div>
          </div>
          <div className="rounded-lg border border-amber-500 bg-amber-500 px-4 py-3 text-white">
            <div className="text-sm">Pending Invoicing</div>
            <div className="text-xl font-semibold">{formatCurrency(summary.pendingInvoicing)}</div>
            <div className="text-xs">{summary.poCount} POs</div>
          </div>
          <div className="rounded-lg border border-sky-500 bg-sky-500 px-4 py-3 text-white">
            <div className="text-sm">Balance Remaining</div>
            <div className="text-xl font-semibold">{formatCurrency(summary.remainingBalance)}</div>
            <div className="text-xs">Available budget</div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
