"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, FileText, Trash2 } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { formatCurrency } from "../../lib/formatCurrency";

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [form, setForm] = useState<any>({ items: [], taxType: "CGST_SGST" });
  const [item, setItem] = useState<any>({ description: "", quantity: 1, rate: 0, hsnSac: "", cgstRate: 0, sgstRate: 0, igstRate: 0, amount: 0 });
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/invoices");
    setInvoices(data);
    const poData = await apiFetch<any[]>("/purchase-orders");
    setPos(poData);
    const emp = await apiFetch<any[]>("/employees");
    setEmployees(emp);
    const noteData = await apiFetch<any[]>("/credit-notes?status=ISSUED");
    setCreditNotes(noteData);
    setCreditNoteSelections((prev) => {
      const next: Record<string, { selected: boolean; applyTaxable: number }> = { ...prev };
      noteData.forEach((note) => {
        if (!next[note.id]) {
          next[note.id] = { selected: false, applyTaxable: 0 };
        }
      });
      return next;
    });
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function addItem() {
    const amount = Number(item.quantity) * Number(item.rate);
    setForm({ ...form, items: [...(form.items || []), { ...item, amount }] });
    setItem({ description: "", quantity: 1, rate: 0, hsnSac: "", cgstRate: 0, sgstRate: 0, igstRate: 0, amount: 0 });
  }

  async function onCreate(close: () => void) {
    setMessage(null);
    try {
      setSaving(true);
      for (const note of creditNotes) {
        const selection = creditNoteSelections[note.id];
        if (!selection?.selected) continue;
        const { remainingTaxable } = remainingBalances(note);
        if (Number(selection.applyTaxable || 0) > remainingTaxable) {
          throw new Error("Applied taxable amount exceeds remaining credit note balance.");
        }
      }
      const applications = creditNotes
        .filter((note) => creditNoteSelections[note.id]?.selected)
        .map((note) => ({
          creditNoteId: note.id,
          applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0),
        }))
        .filter((app) => app.applyTaxable > 0);

      await apiFetch("/invoices", { method: "POST", body: JSON.stringify({ ...form, creditNoteApplications: applications }) });
      setForm({ items: [] });
      setCreditNoteSelections({});
      await load();
      toast.push("Invoice created successfully.", "success");
      close();
    } catch (err: any) {
      setMessage(err.message);
      toast.push(err.message || "Failed to create invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  function openPdf(id: string) {
    const token = getToken();
    const url = `${API_BASE_URL}/invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    window.location.href = `/invoices/${id}`;
  }

  function remainingBalances(note: any) {
    const remainingTaxable =
      note.remainingTaxable != null
        ? Number(note.remainingTaxable || 0)
        : Math.max(0, Number(note.taxableAmount || 0) - Number(note.adjustedTaxableAmount || 0));
    const remainingCgst =
      note.remainingCgst != null
        ? Number(note.remainingCgst || 0)
        : Math.max(0, Number(note.cgst || 0) - Number(note.adjustedCgst || 0));
    const remainingSgst =
      note.remainingSgst != null
        ? Number(note.remainingSgst || 0)
        : Math.max(0, Number(note.sgst || 0) - Number(note.adjustedSgst || 0));
    const remainingIgst =
      note.remainingIgst != null
        ? Number(note.remainingIgst || 0)
        : Math.max(0, Number(note.igst || 0) - Number(note.adjustedIgst || 0));
    return { remainingTaxable, remainingCgst, remainingSgst, remainingIgst };
  }

  const totalAppliedGst = creditNotes.reduce((sum, note) => {
    const selection = creditNoteSelections[note.id];
    if (!selection?.selected) return sum;
    const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
    const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
    const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
    const appliedTaxable = Number(selection.applyTaxable || 0);
    return sum + appliedTaxable * (cgstRate + sgstRate + igstRate);
  }, 0);
  const estimatedGst = Math.max(0, Number(form.cgst || 0) + Number(form.sgst || 0) + Number(form.igst || 0) - totalAppliedGst);
  const estimatedTotal = Math.max(0, Number(form.total || 0) - totalAppliedGst);

  async function onDelete(inv: any) {
    if (inv.status !== "DRAFT" || inv.irnRecord) {
      toast.push("Cannot delete issued invoices. Cancel IRN instead.", "error");
      return;
    }
    if (!confirm("Delete this invoice?")) return;
    try {
      await apiFetch(`/invoices/${inv.id}`, { method: "DELETE" });
      toast.push("Invoice deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete invoice.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <ExpandableCreatePanel title="Invoices">
          {(close) => (
            <>
              <div className="form-section-title">Create Invoice</div>
              <div className="form-grid">
                <div>
                  <label className="text-sm text-textMuted">Purchase Order</label>
                  <select className="input mt-2" value={form.poId || ""} onChange={(e) => setForm({ ...form, poId: e.target.value })}>
                    <option value="">Select PO</option>
                    {pos.map((p) => (
                      <option key={p.id} value={p.id}>{p.poNumber}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Employee</label>
                  <select className="input mt-2" value={form.employeeId || ""} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
                    <option value="">Select Employee</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Invoice Date</label>
                  <input className="input mt-2" type="date" value={form.invoiceDate || ""} onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Tax Type</label>
                  <select
                    className="input mt-2"
                    value={form.taxType || "CGST_SGST"}
                    onChange={(e) => {
                      const taxType = e.target.value;
                      if (taxType === "IGST") {
                        setItem({ ...item, cgstRate: 0, sgstRate: 0 });
                        setForm({
                          ...form,
                          taxType,
                          cgst: 0,
                          sgst: 0,
                          items: (form.items || []).map((i: any) => ({ ...i, cgstRate: 0, sgstRate: 0 })),
                        });
                      } else {
                        setItem({ ...item, igstRate: 0 });
                        setForm({
                          ...form,
                          taxType,
                          igst: 0,
                          items: (form.items || []).map((i: any) => ({ ...i, igstRate: 0 })),
                        });
                      }
                    }}
                  >
                    <option value="CGST_SGST">CGST + SGST</option>
                    <option value="IGST">IGST</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Subtotal</label>
                  <input className="input mt-2" type="number" value={form.subtotal || 0} onChange={(e) => setForm({ ...form, subtotal: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">CGST Amount</label>
                  <input className="input mt-2" type="number" value={form.cgst || 0} disabled={form.taxType === "IGST"} onChange={(e) => setForm({ ...form, cgst: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">SGST Amount</label>
                  <input className="input mt-2" type="number" value={form.sgst || 0} disabled={form.taxType === "IGST"} onChange={(e) => setForm({ ...form, sgst: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">IGST Amount</label>
                  <input className="input mt-2" type="number" value={form.igst || 0} disabled={form.taxType !== "IGST"} onChange={(e) => setForm({ ...form, igst: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Total Amount</label>
                  <input className="input mt-2" type="number" value={form.total || 0} onChange={(e) => setForm({ ...form, total: Number(e.target.value) })} />
                </div>
              </div>

              <div className="mt-6">
                <div className="form-section-title">Invoice Items</div>
                <div className="grid grid-cols-6 gap-2 mt-3">
                  <div className="col-span-2">
                    <label className="text-sm text-textMuted">Item Description</label>
                    <input className="input mt-2" value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Quantity</label>
                    <input className="input mt-2" type="number" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Rate</label>
                    <input className="input mt-2" type="number" value={item.rate} onChange={(e) => setItem({ ...item, rate: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">HSN/SAC</label>
                    <input className="input mt-2" value={item.hsnSac} onChange={(e) => setItem({ ...item, hsnSac: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">CGST %</label>
                    <input className="input mt-2" type="number" value={item.cgstRate} disabled={form.taxType === "IGST"} onChange={(e) => setItem({ ...item, cgstRate: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">SGST %</label>
                    <input className="input mt-2" type="number" value={item.sgstRate} disabled={form.taxType === "IGST"} onChange={(e) => setItem({ ...item, sgstRate: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">IGST %</label>
                    <input className="input mt-2" type="number" value={item.igstRate} disabled={form.taxType !== "IGST"} onChange={(e) => setItem({ ...item, igstRate: Number(e.target.value) })} />
                  </div>
                </div>
                <button className="btn mt-2" onClick={addItem} type="button">Add Item</button>
                <ul className="mt-2 text-sm text-textMuted">
                  {(form.items || []).map((i: any, idx: number) => (
                    <li key={idx}>{i.description} - {i.quantity} x {formatCurrency(i.rate || 0)} = {formatCurrency(i.amount || 0)}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-6">
                <div className="form-section-title">Apply Credit Notes</div>
                <div className="text-sm text-textMuted mb-2">
                  Select credit notes to reduce GST payable. Enter taxable amount to apply.
                </div>
                {creditNotes.length === 0 && (
                  <div className="text-sm text-textMuted">No issued credit notes available.</div>
                )}
                {creditNotes.length > 0 && (
                  <div className="space-y-3">
                    {creditNotes.map((note) => {
                      const { remainingTaxable, remainingCgst, remainingSgst, remainingIgst } = remainingBalances(note);
                      const selection = creditNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                      const cgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.cgst || 0) / Number(note.taxableAmount || 0) : 0;
                      const sgstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.sgst || 0) / Number(note.taxableAmount || 0) : 0;
                      const igstRate = Number(note.taxableAmount || 0) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount || 0) : 0;
                      const appliedTaxable = Number(selection.applyTaxable || 0);
                      const appliedCgst = appliedTaxable * cgstRate;
                      const appliedSgst = appliedTaxable * sgstRate;
                      const appliedIgst = appliedTaxable * igstRate;
                      return (
                        <div key={note.id} className="flex items-center gap-4 border border-border rounded-md p-3">
                          <input
                            type="checkbox"
                            checked={selection.selected}
                            onChange={(e) =>
                              setCreditNoteSelections({
                                ...creditNoteSelections,
                                [note.id]: { ...selection, selected: e.target.checked },
                              })
                            }
                          />
                          <div className="flex-1">
                            <div className="text-sm font-semibold">{note.creditNoteNumber}</div>
                            <div className="text-xs text-textMuted">
                              Remaining Taxable: {formatCurrency(remainingTaxable)} | CGST: {formatCurrency(remainingCgst)} | SGST: {formatCurrency(remainingSgst)} | IGST: {formatCurrency(remainingIgst)}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <input
                              className="input w-40"
                              type="number"
                              min={0}
                              max={remainingTaxable}
                              value={selection.applyTaxable}
                              disabled={!selection.selected}
                              onChange={(e) => {
                                const nextValue = Math.min(Number(e.target.value || 0), remainingTaxable);
                                setCreditNoteSelections({
                                  ...creditNoteSelections,
                                  [note.id]: { ...selection, applyTaxable: nextValue },
                                });
                              }}
                            />
                            <div className="text-xs text-textMuted">
                              CGST: {formatCurrency(appliedCgst)} | SGST: {formatCurrency(appliedSgst)} | IGST: {formatCurrency(appliedIgst)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="mt-3 text-sm text-textMuted">
                  Estimated GST after credit notes: {formatCurrency(estimatedGst)} | Estimated Total: {formatCurrency(estimatedTotal)}
                </div>
              </div>
              {message && <div className="form-error mt-2">{message}</div>}
              <div className="mt-4 flex gap-3">
                <button className="btn-icon" onClick={() => onCreate(close)} disabled={saving}>
                  {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
                  <span>{saving ? "Creating..." : "Create Invoice"}</span>
                </button>
                <button className="btn-ghost" type="button" onClick={close}>Cancel</button>
              </div>
            </>
          )}
        </ExpandableCreatePanel>

        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Invoice List
            </h2>
            <SearchInput className="max-w-sm" placeholder="Search invoices..." value={search} onChange={setSearch} />
            {loading && <LoadingSpinner />}
          </div>
          <DataTable
            columns={[
              {
                key: "invoice",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Invoice
                  </span>
                ),
                render: (inv) => (
                  <div className="space-y-1">
                    <div>{highlight(inv.invoiceNumber, search)}</div>
                  </div>
                ),
              },
              { key: "po", header: "PO", render: (inv) => highlight(inv.purchaseOrder?.poNumber || "-", search) },
              { key: "date", header: "Date", render: (inv) => inv.invoiceDate?.slice(0, 10) },
              {
                key: "status",
                header: "Status",
                render: (inv) => {
                  const status = inv.status || "-";
                  const cls =
                    status === "IRN_GENERATED"
                      ? "badge badge-success"
                      : status === "SUBMITTED"
                      ? "badge badge-warning"
                      : status === "CANCELLED"
                      ? "badge badge-danger"
                      : "badge badge-muted";
                  return <span className={cls}>{status}</span>;
                },
              },
              {
                key: "creditNotes",
                header: "Credit Notes",
                render: (inv) => (inv.creditNotes && inv.creditNotes.length > 0 ? inv.creditNotes.map((c: any) => c.creditNoteNumber).join(", ") : "-"),
              },
              {
                key: "actions",
                header: "Actions",
                render: (inv) => {
                  const canDelete = inv.status === "DRAFT" && !inv.irnRecord;
                  return (
                    <div className="flex gap-2">
                      <button className="btn-view" onClick={() => openDetails(inv.id)}>
                        <FileText className="h-4 w-4" />
                        Details
                      </button>
                      <button className="btn-view" onClick={() => openPdf(inv.id)} disabled={inv.status === "CANCELLED"}>
                        <FileText className="h-4 w-4" />
                        PDF
                      </button>
                      <button
                        className="btn-delete"
                        type="button"
                        onClick={() => onDelete(inv)}
                        title={canDelete ? "" : "Submitted documents cannot be deleted. Cancel if required."}
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    </div>
                  );
                },
              },
            ]}
            data={invoices.filter((inv) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [
                inv.invoiceNumber,
                inv.purchaseOrder?.poNumber || "",
                inv.status || "",
              ].some((v: string) => v.toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
