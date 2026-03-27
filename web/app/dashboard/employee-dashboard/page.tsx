"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { SearchInput } from "../../../components/SearchInput";
import { formatCurrency } from "../../../lib/formatCurrency";
import { useToast } from "../../../components/ToastProvider";
import { ArrowUpDown, Download, Wallet, Receipt, CircleDollarSign, Users, ClipboardList } from "lucide-react";
import { Pagination } from "../../../components/Pagination";

type Row = {
  id: string;
  poId: string;
  employeeName: string;
  bankName: string;
  poNumber: string;
  advancePaid: number;
  invoiceNumbers: string[];
  poBalance: number;
  remarks: string;
};

type SortKey = "employeeName" | "bankName" | "poNumber" | "advancePaid" | "poBalance" | "remarks" | "invoiceNumbers";
type SortDir = "asc" | "desc";

export default function EmployeeDashboardPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("employeeName");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const data = await apiFetch<Row[]>("/employee-dashboard");
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setRows([]);
      toast.push(err?.message || "Failed to load employee dashboard.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const parts = [
        r.employeeName,
        r.bankName,
        r.poNumber,
        r.remarks,
        ...(Array.isArray(r.invoiceNumbers) ? r.invoiceNumbers : [])
      ];
      return parts.some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [rows, search]);

  const sortedRows = useMemo(() => {
    const list = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const getValue = (r: Row) => {
        if (sortKey === "invoiceNumbers") return (r.invoiceNumbers || []).join(", ");
        return (r as any)[sortKey];
      };
      const va = getValue(a);
      const vb = getValue(b);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va || "").localeCompare(String(vb || ""), undefined, { numeric: true, sensitivity: "base" }) * dir;
    });
    return list;
  }, [filtered, sortKey, sortDir]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, sortKey, sortDir]);

  function toggleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setSortDir("asc");
  }

  function startEdit(row: Row) {
    setEditingRowId(row.id);
    setEditValue(row.remarks || "");
  }

  function cancelEdit() {
    setEditingRowId(null);
    setEditValue("");
  }

  async function saveEdit(poId: string) {
    if (!editingRowId) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-dashboard/${poId}`, {
        method: "PUT",
        body: JSON.stringify({ remarks: editValue }),
      });
      toast.push("Remarks updated.", "success");
      cancelEdit();
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to update remarks.", "error");
    } finally {
      setSaving(false);
    }
  }

  function exportToExcel() {
    const rowsToExport = filtered.map((row) => ({
      "Employee Name": row.employeeName,
      "Bank Name": row.bankName,
      "PO Number": row.poNumber,
      "Advances Paid": row.advancePaid,
      "Invoices Raised": (row.invoiceNumbers || []).join(", "),
      "Remaining Balance": row.poBalance,
      "Remarks": row.remarks,
    }));

    const headers = Object.keys(rowsToExport[0] || {});
    const csv = [
      headers.join(","),
      ...rowsToExport.map((r) =>
        headers.map((h) => `"${String((r as any)[h] ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `employee-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell>
      <div className="section-card">
        <div className="section-header">
          <div>
            <h1 className="section-title">Employee Dashboard</h1>
            <p className="text-sm text-textMuted mt-1">Real-time tracking of travel finances per employee and PO.</p>
          </div>
          <div className="flex items-center gap-3">
            <SearchInput
              className="w-72"
              placeholder="Search employee, PO, invoice or remarks..."
              value={search}
              onChange={setSearch}
            />
            <button className="btn-action btn-action-create h-10 px-4" type="button" onClick={exportToExcel}>
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="table-wrap mt-4">
          <table className="table table-fixed travel-dashboard-grid">
            <colgroup>
              <col className="travel-col-xl" />
              <col className="travel-col-lg" />
              <col className="travel-col-lg" />
              <col className="travel-col-lg" />
              <col className="travel-col-lg" />
              <col className="travel-col-lg" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("employeeName")}>
                    <Users className="h-3.5 w-3.5 text-textMuted" />
                    Employee Name <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("bankName")}>
                    Bank <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("poNumber")}>
                    <ClipboardList className="h-3.5 w-3.5 text-textMuted" />
                    PO Number <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("advancePaid")}>
                    <Wallet className="h-3.5 w-3.5 text-textMuted" />
                    Advances Paid <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th>
                  <button className="inline-flex items-center gap-1" type="button" onClick={() => toggleSort("invoiceNumbers")}>
                    <Receipt className="h-3.5 w-3.5 text-textMuted" />
                    Invoices Raised <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
                  </button>
                </th>
                <th className="text-right">
                  <button className="inline-flex items-center gap-1 ml-auto" type="button" onClick={() => toggleSort("poBalance")}>
                    <CircleDollarSign className="h-3.5 w-3.5 text-textMuted" />
                    Remaining <ArrowUpDown className="h-3.5 w-3.5 text-textMuted" />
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
                  <td colSpan={7} className="py-20 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="spinner h-8 w-8" />
                      <span className="text-textMuted font-medium">Loading Dashboard Data...</span>
                    </div>
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-20 text-center">
                    <div className="flex flex-col items-center gap-2 text-textMuted font-medium">
                      No matching employee records found.
                    </div>
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <span className="font-semibold text-gray-900">{row.employeeName}</span>
                    </td>
                    <td>
                      <span className="text-gray-700">{row.bankName}</span>
                    </td>
                    <td>
                      <span className="font-semibold">{row.poNumber}</span>
                    </td>
                    <td className="text-right font-medium text-emerald-600">
                      {formatCurrency(row.advancePaid)}
                    </td>
                    <td className="align-top">
                      {Array.isArray(row.invoiceNumbers) && row.invoiceNumbers.length > 0 ? (
                        <div className="space-y-1">
                          {row.invoiceNumbers.map((num) => (
                            <div key={num} className="text-xs font-medium text-blue-700">
                              {num}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs italic">-</span>
                      )}
                    </td>
                    <td className="text-right font-bold text-purple-700">
                      {formatCurrency(row.poBalance)}
                    </td>
                    <td 
                      className="align-top"
                      onDoubleClick={() => startEdit(row)}
                    >
                      {editingRowId === row.id ? (
                        <div className="space-y-2">
                          <textarea
                            autoFocus
                            className="input w-full min-h-[60px]"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            title="Edit Remarks"
                            placeholder="Remarks"
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                saveEdit(row.poId);
                              }
                              if (e.key === "Escape") {
                                cancelEdit();
                              }
                            }}
                          />
                          <div className="flex items-center gap-2">
                            <button className="btn-action btn-action-save h-8 px-3" type="button" onClick={() => saveEdit(row.poId)} disabled={saving}>
                              Save
                            </button>
                            <button className="btn-black h-8 px-3" type="button" onClick={cancelEdit} disabled={saving}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-sm text-textPrimary whitespace-pre-wrap break-words min-h-[40px]">
                          {row.remarks || <span className="text-gray-400 italic">-</span>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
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
