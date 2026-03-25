"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { SearchInput } from "../../../components/SearchInput";
import { formatCurrency } from "../../../lib/formatCurrency";
import { useToast } from "../../../components/ToastProvider";
import { ArrowUpDown, Download } from "lucide-react";
import { Pagination } from "../../../components/Pagination";

type Row = {
  poId: string;
  poNumber: string;
  poDate: string | null;
  amendmentsNeeded: number;
  poAmount: number;
  advancePaid: number;
  invoiceNumbers: string[];
  employeeNames: string[];
  invoicesRaised: number;
  remainingBalance: number;
  remarks: string;
};

type EditDraft = {
  poNumber: string;
  poDate: string;
  poAmount: number | "";
  remarks: string;
};

type SortKey =
  | "poNumber"
  | "poDate"
  | "amendmentsNeeded"
  | "poAmount"
  | "advancePaid"
  | "invoiceNo"
  | "employeeName"
  | "invoicesRaised"
  | "remainingBalance"
  | "remarks";

type SortDir = "asc" | "desc";

export default function TravelDashboardPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("poDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editingPoId, setEditingPoId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const data = await apiFetch<Row[]>("/travel-dashboard");
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setRows([]);
      toast.push(err?.message || "Failed to load travel dashboard.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const years = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.poDate) set.add(new Date(r.poDate).getFullYear().toString());
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = rows.filter((r) => {
      if (yearFilter === "all") return true;
      const y = r.poDate ? new Date(r.poDate).getFullYear().toString() : "";
      return y === yearFilter;
    });
    if (!q) return base;
    return base.filter((r) =>
      [
        r.poNumber,
        ...(r.employeeNames || []),
        ...(r.invoiceNumbers || []),
        r.remarks || "",
      ].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [rows, search, yearFilter]);

  const sortedRows = useMemo(() => {
    const list = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const getValue = (row: Row): string | number => {
        if (sortKey === "poNumber") return row.poNumber || "";
        if (sortKey === "poDate") return row.poDate ? new Date(row.poDate).getTime() : 0;
        if (sortKey === "amendmentsNeeded") return Number(row.amendmentsNeeded || 0);
        if (sortKey === "poAmount") return Number(row.poAmount || 0);
        if (sortKey === "advancePaid") return Number(row.advancePaid || 0);
        if (sortKey === "invoiceNo") return (row.invoiceNumbers || []).join(" ");
        if (sortKey === "employeeName") return (row.employeeNames || []).join(" ");
        if (sortKey === "invoicesRaised") return Number(row.invoicesRaised || 0);
        if (sortKey === "remainingBalance") return Number(row.remainingBalance || 0);
        return row.remarks || "";
      };
      const va = getValue(a);
      const vb = getValue(b);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: "base" }) * dir;
    });
    return list;
  }, [filtered, sortKey, sortDir]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, yearFilter, sortKey, sortDir]);

  function toggleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setSortDir("asc");
  }

  function startEdit(row: Row) {
    setEditingPoId(row.poId);
    setEditDraft({
      poNumber: row.poNumber || "",
      poDate: row.poDate || "",
      poAmount: Number(row.poAmount || 0),
      remarks: row.remarks || "",
    });
  }

  function cancelEdit() {
    setEditingPoId(null);
    setEditDraft(null);
  }

  async function saveEdit() {
    if (!editingPoId || !editDraft) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-dashboard/${editingPoId}`, {
        method: "PUT",
        body: JSON.stringify({
          poNumber: editDraft.poNumber,
          poDate: editDraft.poDate || null,
          poAmount: editDraft.poAmount === "" ? 0 : Number(editDraft.poAmount),
          remarks: editDraft.remarks,
        }),
      });
      toast.push("Travel dashboard row updated.", "success");
      cancelEdit();
      await load();
    } catch (err: any) {
      toast.push(err?.message || "Failed to update row.", "error");
    } finally {
      setSaving(false);
    }
  }

  function exportToExcel() {
    const rowsToExport = filtered.map((row) => ({
      PO: row.poNumber || "-",
      "PO Date": row.poDate ? new Date(row.poDate).toLocaleDateString("en-IN") : "-",
      "Amendment Needed": Number(row.amendmentsNeeded || 0),
      "PO Amount": Number(row.poAmount || 0),
      "Advance Paid": Number(row.advancePaid || 0),
      "Invoice No": (row.invoiceNumbers || []).join(" | ") || "-",
      "Employee Name": (row.employeeNames || []).join(" | ") || "-",
      "Invoice Raised": Number(row.invoicesRaised || 0),
      Balance: Number(row.remainingBalance || 0),
      Remarks: row.remarks || "-",
    }));

    const headers = Object.keys(rowsToExport[0] || {
      PO: "",
      "PO Date": "",
      "Amendment Needed": "",
      "PO Amount": "",
      "Invoice No": "",
      "Employee Name": "",
      "Invoice Raised": "",
      Balance: "",
      Remarks: "",
    });

    const csv = [
      headers.join(","),
      ...rowsToExport.map((r) =>
        headers
          .map((h) => `"${String((r as any)[h] ?? "").replace(/"/g, '""')}"`)
          .join(",")
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateTag = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `travel-dashboard-${dateTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell>
      <div className="section-card">
        <div className="section-header">
          <div>
            <h1 className="section-title">Travel Dashboard</h1>
          </div>
          <div className="flex items-center gap-3">
            <SearchInput
              className="w-72"
              placeholder="Search PO, Invoice, Employee, Remarks..."
              value={search}
              onChange={setSearch}
            />
            <select
              className="input w-36"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              title="Filter by Year"
              aria-label="Filter by Year"
            >
              <option value="all">All Years</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <button className="btn-action btn-action-create h-10 px-4" type="button" onClick={exportToExcel}>
              <Download className="h-4 w-4" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        <div className="table-wrap mt-4">
          <table className="table table-fixed travel-dashboard-grid">
            <colgroup>
              <col className="travel-col-sm" />
              <col className="travel-col-sm" />
              <col className="travel-col-sm" />
              <col className="travel-col-lg" />
              <col className="travel-col-lg" />
              <col className="travel-col-md" />
              <col className="travel-col-xl" />
              <col className="travel-col-lg" />
              <col className="travel-col-lg" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("poNumber")}>
                    PO <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("poDate")}>
                    PO Date <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("amendmentsNeeded")}>
                    Amendment Needed <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("poAmount")}>
                    PO Amount <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("advancePaid")}>
                    Advance Paid <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("invoiceNo")}>
                    Invoice No <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("employeeName")}>
                    Employee Name <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("invoicesRaised")}>
                    Invoice Raised <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("remainingBalance")}>
                    Balance <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("remarks")}>
                    Remarks <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-20 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="spinner h-8 w-8" />
                      <span className="text-textMuted font-medium">Loading Dashboard Data...</span>
                    </div>
                  </td>
                </tr>
              ) : sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-20 text-center">
                    <div className="flex flex-col items-center gap-2 text-textMuted font-medium">
                      No travel records found matching your selection.
                    </div>
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => {
                  const isEditing = editingPoId === row.poId && editDraft;
                  return (
                    <tr key={row.poId}>
                      <td onDoubleClick={() => startEdit(row)}>
                        {isEditing ? (
                          <input
                            className="input h-8"
                            value={editDraft?.poNumber || ""}
                            onChange={(e) => setEditDraft(prev => prev ? { ...prev, poNumber: e.target.value.toUpperCase() } : null)}
                            title="Edit PO Number"
                            placeholder="PO Number"
                          />
                        ) : (
                          <span className="font-semibold">{row.poNumber || "-"}</span>
                        )}
                      </td>
                      <td onDoubleClick={() => startEdit(row)}>
                        {isEditing ? (
                          <input
                            className="input h-8"
                            type="date"
                            value={editDraft?.poDate || ""}
                            onChange={(e) => setEditDraft(prev => prev ? { ...prev, poDate: e.target.value } : null)}
                            title="Edit PO Date"
                          />
                        ) : row.poDate ? (
                          new Date(row.poDate).toLocaleDateString("en-IN")
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="text-right">{formatCurrency(Number(row.amendmentsNeeded || 0))}</td>
                      <td className="text-right" onDoubleClick={() => startEdit(row)}>
                        {isEditing ? (
                          <input
                            className="input h-8 text-right"
                            type="number"
                            step="0.01"
                            placeholder="0.0"
                            value={editDraft?.poAmount || ""}
                            title="Edit PO Amount"
                            onChange={(e) =>
                              setEditDraft(prev => prev ? {
                                ...prev,
                                poAmount: e.target.value === "" ? "" : Number(e.target.value),
                              } : null)
                            }
                          />
                        ) : (
                          formatCurrency(Number(row.poAmount || 0))
                        )}
                      </td>
                      <td className="text-right font-medium text-emerald-600">
                        {formatCurrency(Number(row.advancePaid || 0))}
                      </td>
                      <td className="align-top">
                        {(row.invoiceNumbers || []).length > 0 ? (
                          <div className="space-y-1">
                            {row.invoiceNumbers.map((no) => (
                              <div key={no} className="text-sm">
                                {no}
                              </div>
                            ))}
                          </div>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="align-top">
                        {(row.employeeNames || []).length > 0 ? (
                          <div className="space-y-1">
                            {row.employeeNames.map((name) => (
                              <div key={name} className="text-sm">
                                {name}
                              </div>
                            ))}
                          </div>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="text-right">{formatCurrency(Number(row.invoicesRaised || 0))}</td>
                      <td className="text-right font-semibold">{formatCurrency(Number(row.remainingBalance || 0))}</td>
                      <td className="align-top" onDoubleClick={() => startEdit(row)}>
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              className="input w-full"
                              rows={3}
                              value={editDraft?.remarks || ""}
                              onChange={(e) => setEditDraft(prev => prev ? { ...prev, remarks: e.target.value } : null)}
                              title="Edit Remarks"
                              placeholder="Remarks"
                            />
                            <div className="flex items-center gap-2">
                              <button className="btn-action btn-action-save h-8 px-3" type="button" onClick={saveEdit} disabled={saving}>
                                Save
                              </button>
                              <button className="btn-black h-8 px-3" type="button" onClick={cancelEdit} disabled={saving}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-textPrimary whitespace-pre-wrap break-words">{row.remarks || "-"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {sortedRows.length > 0 && (
          <Pagination
            currentPage={page}
            totalRecords={sortedRows.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        )}
      </div>
    </AppShell>
  );
}
