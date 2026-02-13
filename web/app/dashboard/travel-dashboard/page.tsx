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
  invoiceNumbers: string[];
};

export default function TravelDashboardPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");

  const exportToExcel = () => {
    const headers = [
      "PO Number",
      "PO Date",
      "Invoice #s",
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
      r.poDate ? new Date(r.poDate).toLocaleDateString("en-IN") : "-",
      (r.invoiceNumbers || []).join(", "),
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
      <div className="section-card">
        <div className="section-header">
          <div>
            <h1 className="section-title">Travel Dashboard</h1>
            <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
              Consolidated Travel PO & Expense Tracking
            </div>
          </div>
          <div className="flex items-center gap-3">
            <SearchInput
              className="w-64"
              placeholder="Search Invoice #, PO #, Employee..."
              value={search}
              onChange={(v) => setSearch(v)}
            />
            <select
              className="input w-36"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button className="btn-black" type="button" onClick={exportToExcel}>
              Export Excel
            </button>
          </div>
        </div>

        <div className="my-4 rounded-md border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-xs text-blue-700 flex items-center gap-2">
          <div className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
          Records are consolidated from all PO amendments and travel invoices.
        </div>
        <DataTable
          columns={[
            { key: "po", header: "PO #", sortable: true, sortBy: (r) => r.poNumber, render: (r) => highlight(r.poNumber || "-", search) },
            {
              key: "poDate",
              header: "PO Date",
              sortable: true,
              sortBy: (r) => r.poDate,
              render: (r) => r.poDate ? new Date(r.poDate).toLocaleDateString("en-IN") : "-",
            },
            {
              key: "invoices",
              header: "Invoice #s",
              render: (r) => (r.invoiceNumbers && r.invoiceNumbers.length > 0) ? r.invoiceNumbers.join(", ") : "-",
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="rounded-lg border border-red-100 bg-red-50 p-4">
            <div className="text-[10px] font-bold text-red-600 uppercase tracking-wider mb-1">Total Travel Budget</div>
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(summary.totalAllowed)}</div>
            <div className="mt-2 text-[10px] text-red-700/60 font-medium">FOR {summary.poCount} POs</div>
          </div>
          <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-4">
            <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-1">Invoices Raised</div>
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(summary.invoicesRaised)}</div>
            <div className="mt-2 text-[10px] text-emerald-700/60 font-medium">BILLED TO ACCOUNTS</div>
          </div>
          <div className="rounded-lg border border-amber-100 bg-amber-50 p-4">
            <div className="text-[10px] font-bold text-amber-600 uppercase tracking-wider mb-1">Pending Invoicing</div>
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(summary.pendingInvoicing)}</div>
            <div className="mt-2 text-[10px] text-amber-700/60 font-medium">BILLS NOT YET INVOICED</div>
          </div>
          <div className="rounded-lg border border-sky-100 bg-sky-50 p-4">
            <div className="text-[10px] font-bold text-sky-600 uppercase tracking-wider mb-1">Remaining Balance</div>
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(summary.remainingBalance)}</div>
            <div className="mt-2 text-[10px] text-sky-700/60 font-medium">AVAILABLE TO SPEND</div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
