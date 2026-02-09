"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, Trash2, Eye, Download } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";

export default function TravelInvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ items: [] });
  const [item, setItem] = useState<any>({ category: "Flight", description: "", fromDate: "", toDate: "", receiptNumber: "", quantity: 1, rate: 0, gstRate: 0, amount: 0 });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/travel-invoices");
    setInvoices(data);
    const emp = await apiFetch<any[]>("/employees");
    setEmployees(emp);
    const poData = await apiFetch<any[]>("/purchase-orders");
    setPos(poData);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function addItem() {
    const amount = Number(item.quantity) * Number(item.rate);
    setForm({ ...form, items: [...(form.items || []), { ...item, amount }] });
    setItem({ category: "Flight", description: "", fromDate: "", toDate: "", receiptNumber: "", quantity: 1, rate: 0, gstRate: 0, amount: 0 });
  }

  async function onCreate(close: () => void) {
    setMessage(null);
    try {
      setFieldErrors({});
      setSaving(true);
      await apiFetch("/travel-invoices", { method: "POST", body: JSON.stringify(form) });
      setForm({ items: [] });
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
      toast.push("Cannot delete issued invoices. Cancel IRN instead.", "error");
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
                      <option key={p.id} value={p.id}>{p.poNumber}</option>
                    ))}
                  </select>
                  {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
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
                  <label className="text-sm text-textMuted">Subtotal</label>
                  <input className="input mt-2" type="number" value={form.subtotal || 0} onChange={(e) => setForm({ ...form, subtotal: Number(e.target.value) })} />
                  {fieldErrors.subtotal && <div className="form-error mt-1">{fieldErrors.subtotal}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">CGST</label>
                  <input className="input mt-2" type="number" value={form.cgst || 0} onChange={(e) => setForm({ ...form, cgst: Number(e.target.value) })} />
                  {fieldErrors.cgst && <div className="form-error mt-1">{fieldErrors.cgst}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">SGST</label>
                  <input className="input mt-2" type="number" value={form.sgst || 0} onChange={(e) => setForm({ ...form, sgst: Number(e.target.value) })} />
                  {fieldErrors.sgst && <div className="form-error mt-1">{fieldErrors.sgst}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Total</label>
                  <input className="input mt-2" type="number" value={form.total || 0} onChange={(e) => setForm({ ...form, total: Number(e.target.value) })} />
                  {fieldErrors.total && <div className="form-error mt-1">{fieldErrors.total}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Advance Paid</label>
                  <input className="input mt-2" type="number" value={form.advancePaid || 0} onChange={(e) => setForm({ ...form, advancePaid: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Bills Submitted</label>
                  <input className="input mt-2" type="number" value={form.billsSubmitted || 0} onChange={(e) => setForm({ ...form, billsSubmitted: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Bills Pending Submission</label>
                  <input className="input mt-2" type="number" value={form.billsPendingSubmission || 0} onChange={(e) => setForm({ ...form, billsPendingSubmission: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Amendment Needed</label>
                  <input className="input mt-2" type="number" value={form.amendmentNeeded || 0} onChange={(e) => setForm({ ...form, amendmentNeeded: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Invoices Raised</label>
                  <input className="input mt-2" type="number" value={form.invoicesRaised || 0} onChange={(e) => setForm({ ...form, invoicesRaised: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Bills Not Yet Invoiced</label>
                  <input className="input mt-2" type="number" value={form.billsNotYetInvoiced || 0} onChange={(e) => setForm({ ...form, billsNotYetInvoiced: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">PO Balance Remaining</label>
                  <input className="input mt-2" type="number" value={form.poBalanceRemaining || 0} onChange={(e) => setForm({ ...form, poBalanceRemaining: Number(e.target.value) })} />
                </div>
              </div>

              <div className="mt-6">
                <div className="form-section-title">Expense Items</div>
                <div className="grid grid-cols-7 gap-2 mt-3">
                  <div>
                    <label className="text-sm text-textMuted">Category</label>
                    <select className="input mt-2" value={item.category} onChange={(e) => setItem({ ...item, category: e.target.value })}>
                      <option value="Flight">Flight</option>
                      <option value="Hotel">Hotel</option>
                      <option value="Cab">Cab</option>
                      <option value="Train">Train</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm text-textMuted">Description</label>
                    <input className="input mt-2" value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">From Date</label>
                    <input className="input mt-2" type="date" value={item.fromDate} onChange={(e) => setItem({ ...item, fromDate: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">To Date</label>
                    <input className="input mt-2" type="date" value={item.toDate} onChange={(e) => setItem({ ...item, toDate: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Receipt No</label>
                    <input className="input mt-2" value={item.receiptNumber} onChange={(e) => setItem({ ...item, receiptNumber: e.target.value })} />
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
                    <label className="text-sm text-textMuted">GST %</label>
                    <input className="input mt-2" type="number" value={item.gstRate} onChange={(e) => setItem({ ...item, gstRate: Number(e.target.value) })} />
                  </div>
                </div>
                <button className="btn mt-2" onClick={addItem} type="button">Add Item</button>
                <ul className="mt-2 text-sm text-textMuted">
                  {(form.items || []).map((i: any, idx: number) => (
                    <li key={idx}>{i.category} - {i.description} - {i.quantity} x {i.rate} = {i.amount}</li>
                  ))}
                </ul>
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
              { key: "po", header: "PO", render: (inv) => inv.purchaseOrder?.poNumber || "-" },
              { key: "tr", header: "TR Number", render: (inv) => inv.trNumber },
              { key: "employee", header: "Employee", render: (inv) => inv.employee?.name },
              { key: "date", header: "Date", render: (inv) => inv.invoiceDate?.slice(0, 10) },
              { key: "total", header: "Total", render: (inv) => inv.total },
              {
                key: "status",
                header: "Status",
                render: (inv) => {
                  const status = inv.status || "DRAFT";
                  const cls = status === "ISSUED" ? "badge badge-success" : status === "CANCELLED" ? "badge badge-danger" : "badge badge-muted";
                  return <span className={cls}>{status}</span>;
                },
              },
              {
                key: "actions",
                header: "Actions",
                render: (inv) => {
                  const canDelete = inv.status === "DRAFT" && !inv.irn;
                  return (
                    <div className="table-actions">
                      <IconButton
                        icon={<Eye className="h-4 w-4" />}
                        tooltip="Details"
                        onClick={() => openDetails(inv.id)}
                        ariaLabel="Details"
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
                        tooltip={canDelete ? "Delete" : "Submitted invoices cannot be deleted"}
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
