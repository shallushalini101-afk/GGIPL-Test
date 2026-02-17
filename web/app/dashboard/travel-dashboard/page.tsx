"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { SearchInput } from "../../../components/SearchInput";
import { formatCurrency } from "../../../lib/formatCurrency";
import { useToast } from "../../../components/ToastProvider";

type Row = {
  poId: string;
  poNumber: string;
  poDate: string | null;
  amendmentsNeeded: number;
  poAmount: number;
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

export default function TravelDashboardPage() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [editingPoId, setEditingPoId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const data = await apiFetch<Row[]>("/travel-dashboard");
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setRows([]);
      toast.push(err?.message || "Failed to load travel dashboard.", "error");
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

  return (
    <AppShell>
      <div className="section-card">
        <div className="section-header">
          <div>
            <h1 className="section-title">Travel Dashboard</h1>
            <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
              Double click PO / PO Date / PO Amount / Remarks to edit inline
            </div>
          </div>
          <div className="flex items-center gap-3">
            <SearchInput
              className="w-72"
              placeholder="Search PO, Invoice, Employee, Remarks..."
              value={search}
              onChange={setSearch}
            />
            <select className="input w-36" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
              <option value="all">All Years</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap mt-4">
          <table className="table table-fixed">
            <colgroup>
              <col style={{ width: "10rem" }} />
              <col style={{ width: "10rem" }} />
              <col style={{ width: "13rem" }} />
              <col style={{ width: "11rem" }} />
              <col style={{ width: "10rem" }} />
              <col style={{ width: "18rem" }} />
              <col style={{ width: "11rem" }} />
              <col style={{ width: "11rem" }} />
              <col style={{ width: "20rem" }} />
            </colgroup>
            <thead>
              <tr>
                <th>PO</th>
                <th>PO Date</th>
                <th className="text-right">Amendment Needed</th>
                <th className="text-right">PO Amount</th>
                <th>Invoice No</th>
                <th>Employee Name</th>
                <th className="text-right">Invoice Raised</th>
                <th className="text-right">Balance</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center text-sm text-textMuted py-8">
                    No records found.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const isEditing = editingPoId === row.poId && editDraft;
                  return (
                    <tr key={row.poId}>
                      <td onDoubleClick={() => startEdit(row)}>
                        {isEditing ? (
                          <input
                            className="input h-8"
                            value={editDraft!.poNumber}
                            onChange={(e) => setEditDraft({ ...editDraft!, poNumber: e.target.value.toUpperCase() })}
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
                            value={editDraft!.poDate || ""}
                            onChange={(e) => setEditDraft({ ...editDraft!, poDate: e.target.value })}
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
                            value={editDraft!.poAmount}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft!,
                                poAmount: e.target.value === "" ? "" : Number(e.target.value),
                              })
                            }
                          />
                        ) : (
                          formatCurrency(Number(row.poAmount || 0))
                        )}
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
                              value={editDraft!.remarks}
                              onChange={(e) => setEditDraft({ ...editDraft!, remarks: e.target.value })}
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
      </div>
    </AppShell>
  );
}
