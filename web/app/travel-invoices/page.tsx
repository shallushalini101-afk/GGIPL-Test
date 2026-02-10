"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, Trash2, Eye, Download, Pencil, X, FileText, Send } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";

function hasTravelService(po: any) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  return (po.items || []).some((item: any) => {
    const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
    return text.includes("travel");
  });
}

export default function TravelInvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ items: [], status: "DRAFT", trNumber: "" });
  const [item, setItem] = useState<any>({ category: "Flight", description: "", fromDate: "", toDate: "", receiptNumber: "", quantity: 1, rate: 0, gstRate: 0, amount: 0 });
  const [billsEnabled, setBillsEnabled] = useState(false);
  const [billType, setBillType] = useState<"billsSubmitted" | "billsPendingSubmission" | "billsNotYetInvoiced">("billsSubmitted");
  const [billAmount, setBillAmount] = useState<number | "">("");
  const [bills, setBills] = useState<Array<{ type: "billsSubmitted" | "billsPendingSubmission" | "billsNotYetInvoiced"; amount: number }>>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const poLabel = (po: any) => {
    const project = (po.projectName || (po.poTitles && po.poTitles[0]) || "").trim();
    const employees = (po.employees || [])
      .map((pe: any) => pe.employee?.name)
      .filter(Boolean)
      .join(", ");
    const parts = [po.poNumber];
    if (project) parts.push(project);
    if (employees) parts.push(employees);
    return parts.join(" - ");
  };

  function round2(value: number) {
    return Number(value.toFixed(2));
  }

  function recalcTotals(items: any[]) {
    const subtotal = items.reduce((sum, it) => sum + Number(it.amount || 0), 0);
    const gstTotal = items.reduce((sum, it) => {
      const amount = Number(it.amount || 0);
      const rate = Number(it.gstRate || 0);
      return sum + (amount * rate) / 100;
    }, 0);
    const cgst = gstTotal / 2;
    const sgst = gstTotal / 2;
    const total = subtotal + gstTotal;
    setForm((prev: any) => ({
      ...prev,
      subtotal: round2(subtotal),
      cgst: round2(cgst),
      sgst: round2(sgst),
      total: round2(total),
      items,
    }));
  }

  function recalcBills(nextBills: Array<{ type: "billsSubmitted" | "billsPendingSubmission" | "billsNotYetInvoiced"; amount: number }>) {
    const submitted = nextBills.filter((b) => b.type === "billsSubmitted").reduce((sum, b) => sum + b.amount, 0);
    const pending = nextBills.filter((b) => b.type === "billsPendingSubmission").reduce((sum, b) => sum + b.amount, 0);
    const notInvoiced = nextBills.filter((b) => b.type === "billsNotYetInvoiced").reduce((sum, b) => sum + b.amount, 0);
    setForm((prev: any) => ({
      ...prev,
      billsSubmitted: submitted,
      billsPendingSubmission: pending,
      billsNotYetInvoiced: notInvoiced,
    }));
  }

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/travel-invoices");
    setInvoices(data);
    const emp = await apiFetch<any[]>("/employees");
    setEmployees(emp);
    const poData = await apiFetch<any[]>("/purchase-orders");
    setPos((poData || []).filter((po) => hasTravelService(po)));
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function addItem() {
    const description = String(item.description || "").trim();
    const receiptNumber = String(item.receiptNumber || "").trim();
    if (!description) {
      toast.push("Description is required.", "error");
      return;
    }
    if (!item.fromDate || !item.toDate) {
      toast.push("From and To dates are required.", "error");
      return;
    }
    if (!receiptNumber) {
      toast.push("Receipt number is required.", "error");
      return;
    }
    if (Number(item.quantity || 0) <= 0 || Number(item.rate || 0) <= 0) {
      toast.push("Quantity and rate must be greater than 0.", "error");
      return;
    }
    const amount = Number(item.quantity) * Number(item.rate);
    const nextItems = [...(form.items || []), { ...item, amount }];
    recalcTotals(nextItems);
    setItem({ category: "Flight", description: "", fromDate: "", toDate: "", receiptNumber: "", quantity: 1, rate: 0, gstRate: 0, amount: 0 });
  }

  function removeItem(index: number) {
    const nextItems = (form.items || []).filter((_: any, idx: number) => idx !== index);
    recalcTotals(nextItems);
  }

  async function onCreate(close: () => void) {
    setMessage(null);
    try {
      setFieldErrors({});
      const trNumber = String(form.trNumber || "").trim().toUpperCase();
      if (!trNumber) {
        toast.push("Travel invoice number is required.", "error");
        return;
      }
      const items = form.items || [];
      if (items.length === 0) {
        toast.push("Please add at least one expense item.", "error");
        return;
      }
      const invalidItem = items.find((it: any) => {
        const fromDate = String(it.fromDate || "").trim();
        const toDate = String(it.toDate || "").trim();
        const receiptNumber = String(it.receiptNumber || "").trim();
        return !fromDate || !toDate || !receiptNumber;
      });
      if (invalidItem) {
        toast.push("Each expense item must have From/To dates and Receipt No.", "error");
        return;
      }
      setSaving(true);
      await apiFetch("/travel-invoices", { method: "POST", body: JSON.stringify({ ...form, trNumber }) });
      setForm({ items: [], status: "DRAFT", trNumber: "" });
      await load();
      toast.push("Travel invoice created.", "success");
      close();
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create travel invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  function openPdf(id: string) {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openDetails(id: string) {
    window.location.href = `/travel-invoices/${id}`;
  }

  async function onDelete(id: string, canDelete: boolean) {
    if (!canDelete) {
      toast.push("Cannot delete travel invoice once IRN is issued or cancelled", "error");
      return;
    }
    if (!confirm("Delete this travel invoice?")) return;
    try {
      await apiFetch(`/travel-invoices/${id}`, { method: "DELETE" });
      toast.push("Travel invoice deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete travel invoice.", "error");
    }
  }

  async function onIssueIrn(id: string, canIssue: boolean) {
    if (!canIssue) {
      toast.push("Only draft invoices can be issued", "error");
      return;
    }
    if (!confirm("Generate IRN for this travel invoice?")) return;
    try {
      await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      toast.push("IRN generated.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to generate IRN.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <ExpandableCreatePanel title="Travel Invoices">
          {(close) => (
            <>
              <div className="form-section-title">Create Travel Invoice</div>
              <div className="form-grid">
                <div>
                  <label className="text-sm text-textMuted">Purchase Order</label>
                  <select className="input mt-2" value={form.poId || ""} onChange={(e) => setForm({ ...form, poId: e.target.value })}>
                    <option value="">Select PO</option>
                    {pos.map((p) => (
                      <option key={p.id} value={p.id}>{poLabel(p)}</option>
                    ))}
                  </select>
                  {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Travel Invoice #</label>
                  <input
                    className="input mt-2"
                    value={form.trNumber || ""}
                    onChange={(e) => setForm({ ...form, trNumber: e.target.value })}
                  />
                  {fieldErrors.trNumber && <div className="form-error mt-1">{fieldErrors.trNumber}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Employee</label>
                  <select className="input mt-2" value={form.employeeId || ""} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
                    <option value="">Select Employee</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                  {fieldErrors.employeeId && <div className="form-error mt-1">{fieldErrors.employeeId}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Invoice Date</label>
                  <input className="input mt-2" type="date" value={form.invoiceDate || ""} onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })} />
                  {fieldErrors.invoiceDate && <div className="form-error mt-1">{fieldErrors.invoiceDate}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Status</label>
                  <select className="input mt-2" value={form.status || "DRAFT"} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="DRAFT">DRAFT</option>
                    <option value="SUBMITTED">SUBMITTED</option>
                    <option value="PAID">PAID</option>
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className="flex items-center gap-2 text-sm text-textMuted">
                  <input
                    type="checkbox"
                    checked={billsEnabled}
                    onChange={(e) => setBillsEnabled(e.target.checked)}
                  />
                  Add Bills (optional)
                </label>
                {billsEnabled && (
                  <div className="mt-3 grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-sm text-textMuted">Bills Type</label>
                      <select
                        className="input mt-2"
                        value={billType}
                        onChange={(e) => setBillType(e.target.value as any)}
                      >
                        <option value="billsSubmitted">Bills Submitted</option>
                        <option value="billsPendingSubmission">Bills Pending Submission</option>
                        <option value="billsNotYetInvoiced">Bills Not Yet Invoiced</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-textMuted">Amount</label>
                      <input
                        className="input mt-2"
                        type="number"
                        value={billAmount}
                        onChange={(e) => setBillAmount(e.target.value === "" ? "" : Number(e.target.value))}
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        className="btn w-full"
                        type="button"
                        onClick={() => {
                          const amount = Number(billAmount || 0);
                          if (!amount) return;
                          const nextBills = [...bills, { type: billType, amount }];
                          setBills(nextBills);
                          recalcBills(nextBills);
                          setBillAmount("");
                        }}
                      >
                        Add Bill
                      </button>
                    </div>
                    <div className="col-span-3 text-xs text-textMuted">
                      Current: Submitted {form.billsSubmitted || 0} · Pending {form.billsPendingSubmission || 0} · Not Yet Invoiced {form.billsNotYetInvoiced || 0}
                    </div>
                    {bills.length > 0 && (
                      <div className="col-span-3">
                        <div className="table-wrap">
                          <table className="table table-fixed">
                            <colgroup>
                              <col />
                              <col style={{ width: "8rem" }} />
                              <col style={{ width: "6rem" }} />
                            </colgroup>
                            <thead>
                              <tr>
                                <th>Type</th>
                                <th className="amount-cell text-center">Amount</th>
                                <th className="text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {bills.map((b, idx) => (
                                <tr key={`${b.type}-${idx}`}>
                                  <td>
                                    {b.type === "billsSubmitted"
                                      ? "Bills Submitted"
                                      : b.type === "billsPendingSubmission"
                                      ? "Bills Pending Submission"
                                      : "Bills Not Yet Invoiced"}
                                  </td>
                                  <td className="amount-cell text-center">{b.amount}</td>
                                  <td className="text-center">
                                    <button
                                      className="btn-ghost"
                                      type="button"
                                      onClick={() => {
                                        const nextBills = bills.filter((_, i) => i !== idx);
                                        setBills(nextBills);
                                        recalcBills(nextBills);
                                      }}
                                    >
                                      Delete
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-6">
                <div className="form-section-title">Expense Items</div>
                <div className="mt-3 flex flex-col gap-4">
                  <div>
                    <button className="btn" type="button" onClick={addItem}>
                      <Plus className="h-4 w-4" />
                      Add Item
                    </button>
                  </div>

                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Category</th>
                          <th>Description</th>
                          <th>From</th>
                          <th>To</th>
                          <th>Receipt No</th>
                          <th>Qty</th>
                          <th>Rate</th>
                          <th>GST %</th>
                          <th className="amount-cell">Amount</th>
                          <th className="text-center">Add</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>
                            <select className="input" value={item.category} onChange={(e) => setItem({ ...item, category: e.target.value })}>
                              <option value="Flight">Flight</option>
                              <option value="Hotel">Hotel</option>
                              <option value="Cab">Cab</option>
                              <option value="Train">Train</option>
                            </select>
                          </td>
                          <td>
                            <input className="input" value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
                          </td>
                          <td>
                            <input className="input" type="date" value={item.fromDate} onChange={(e) => setItem({ ...item, fromDate: e.target.value })} />
                          </td>
                          <td>
                            <input className="input" type="date" value={item.toDate} onChange={(e) => setItem({ ...item, toDate: e.target.value })} />
                          </td>
                          <td>
                            <input className="input" value={item.receiptNumber} onChange={(e) => setItem({ ...item, receiptNumber: e.target.value })} />
                          </td>
                          <td>
                            <input className="input" type="number" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: Number(e.target.value) })} />
                          </td>
                          <td>
                            <input className="input" type="number" value={item.rate} onChange={(e) => setItem({ ...item, rate: Number(e.target.value) })} />
                          </td>
                          <td>
                            <input className="input" type="number" value={item.gstRate} onChange={(e) => setItem({ ...item, gstRate: Number(e.target.value) })} />
                          </td>
                          <td className="amount-cell">{Number(item.quantity || 0) * Number(item.rate || 0)}</td>
                          <td className="text-center">
                            <IconButton icon={<Plus className="h-4 w-4" />} tooltip="Add Item" onClick={addItem} ariaLabel="Add Item" />
                          </td>
                        </tr>
                        {(form.items || []).map((i: any, idx: number) => (
                          <tr key={idx}>
                            <td>{i.category}</td>
                            <td>{i.description}</td>
                            <td>{i.fromDate}</td>
                            <td>{i.toDate}</td>
                            <td>{i.receiptNumber}</td>
                            <td>{i.quantity}</td>
                            <td>{i.rate}</td>
                            <td>{i.gstRate}</td>
                            <td className="amount-cell">{i.amount}</td>
                            <td>
                              <button className="btn-ghost" type="button" onClick={() => removeItem(idx)}>Delete</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end">
                    <div className="section-card w-full max-w-md space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-textMuted">Total Taxable Value</span>
                        <span>{form.subtotal || 0}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-textMuted">Total CGST</span>
                        <span>{form.cgst || 0}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-textMuted">Total SGST</span>
                        <span>{form.sgst || 0}</span>
                      </div>
                      <div className="border-t border-border pt-2 flex items-center justify-between text-base font-semibold">
                        <span>Grand Total</span>
                        <span>{form.total || 0}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {message && <div className="form-error mt-2">{message}</div>}
              <div className="mt-4 flex gap-3">
                <button className="btn-icon" onClick={() => onCreate(close)} disabled={saving}>
                  {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
                  <span>{saving ? "Creating..." : "Create Travel Invoice"}</span>
                </button>
                <button className="btn-ghost" type="button" onClick={close}>Cancel</button>
              </div>
            </>
          )}
        </ExpandableCreatePanel>

        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title">Travel Invoice List</h2>
            {loading && <LoadingSpinner />}
          </div>
          <DataTable
            columns={[
              {
                key: "po",
                header: "PO",
                render: (inv) =>
                  inv.purchaseOrder?.id ? (
                    <button
                      className="text-primary underline"
                      type="button"
                      onClick={() => { window.location.href = `/purchase-orders/${inv.purchaseOrder.id}`; }}
                    >
                      {inv.purchaseOrder?.poNumber || "-"}
                    </button>
                  ) : (
                    inv.purchaseOrder?.poNumber || "-"
                  ),
              },
              { key: "tr", header: "TR Number", render: (inv) => inv.trNumber },
              {
                key: "employee",
                header: "Employee",
                render: (inv) =>
                  inv.employeeId ? (
                    <button
                      className="text-primary underline text-left"
                      type="button"
                      onClick={() => { window.location.href = `/employees/${inv.employeeId}`; }}
                    >
                      {inv.employee?.name || "-"}
                    </button>
                  ) : (
                    inv.employee?.name || "-"
                  ),
              },
              { key: "date", header: "Date", render: (inv) => inv.invoiceDate?.slice(0, 10) },
              { key: "total", header: "Total", render: (inv) => inv.total },
              {
                key: "status",
                header: "Status",
                render: (inv) => {
                  const status = inv.status || "DRAFT";
                  const cls =
                    status === "PAID"
                      ? "badge badge-success"
                      : status === "SUBMITTED" || status === "ISSUED"
                      ? "badge badge-warning"
                      : status === "CANCELLED"
                      ? "badge badge-danger"
                      : "badge badge-muted";
                  return <span className={cls}>{status}</span>;
                },
              },
              {
                key: "actions",
                header: "Actions",
                render: (inv) => {
                    const canDelete = inv.status === "DRAFT" && !inv.irn;
                    const canIssue = inv.status === "DRAFT" && !inv.irn;
                    return (
                      <div className="table-actions">
                      <IconButton
                        icon={<Pencil className="h-4 w-4" />}
                        tooltip={inv.status === "DRAFT" ? "Edit" : "Only draft invoices can be edited"}
                        onClick={() => openDetails(inv.id)}
                        disabled={inv.status !== "DRAFT"}
                        ariaLabel="Edit"
                      />
                        <IconButton
                          icon={<Eye className="h-4 w-4" />}
                          tooltip="Details"
                          onClick={() => openDetails(inv.id)}
                          ariaLabel="Details"
                        />
                        <IconButton
                          icon={<Send className="h-4 w-4" />}
                          tooltip={canIssue ? "Generate IRN" : "Only draft invoices can be issued"}
                          onClick={() => onIssueIrn(inv.id, canIssue)}
                          disabled={!canIssue}
                          ariaLabel="Generate IRN"
                        />
                        <IconButton
                          icon={<Download className="h-4 w-4" />}
                          tooltip={inv.status === "CANCELLED" ? "Cancelled invoices cannot be downloaded" : "Download PDF"}
                          onClick={() => openPdf(inv.id)}
                        disabled={inv.status === "CANCELLED"}
                        ariaLabel="Download PDF"
                      />
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Delete"
                        onClick={() => onDelete(inv.id, canDelete)}
                        disabled={!canDelete}
                        ariaLabel="Delete"
                      />
                    </div>
                  );
                },
              },
            ]}
            data={invoices}
          />
        </div>
      </div>
    </AppShell>
  );
}
