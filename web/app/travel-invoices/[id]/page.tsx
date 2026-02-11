"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { Download, Send, XCircle, Pencil, Save, Plus, Trash2, Eye } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";

const statusBadge = (status: string) => {
  if (status === "PAID") return "badge badge-success";
  if (status === "SUBMITTED" || status === "ISSUED") return "badge badge-warning";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge badge-muted";
};

export default function TravelInvoiceDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/travel-invoices/${id}`);
    setInvoice(data);
    setForm({
      trNumber: data.trNumber || "",
      poId: data.poId,
      employeeId: data.employeeId,
      invoiceDate: data.invoiceDate?.slice(0, 10),
      status: data.status || "DRAFT",
      subtotal: Number(data.subtotal || 0),
      cgst: Number(data.cgst || 0),
      sgst: Number(data.sgst || 0),
      total: Number(data.total || 0),
      advancePaid: Number(data.advancePaid || 0),
      billsSubmitted: Number(data.billsSubmitted || 0),
      billsPendingSubmission: Number(data.billsPendingSubmission || 0),
      amendmentNeeded: Number(data.amendmentNeeded || 0),
      invoicesRaised: Number(data.invoicesRaised || 0),
      billsNotYetInvoiced: Number(data.billsNotYetInvoiced || 0),
      poBalanceRemaining: Number(data.poBalanceRemaining || 0),
      items: (data.items || []).map((item: any) => ({
        category: item.category || "Flight",
        description: item.description || "",
        fromDate: item.fromDate?.slice(0, 10),
        toDate: item.toDate?.slice(0, 10),
        receiptNumber: item.receiptNumber || "",
        quantity: Number(item.quantity || 1),
        rate: Number(item.rate || 0),
        gstRate: Number(item.gstRate || 0),
        amount: Number(item.amount || 0),
      })),
    });
    setDirty(false);
    setEditMode(false);
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf?ts=${Date.now()}`;
    window.open(url + (token ? `&token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  function openPreview() {
    if (invoice.status === "CANCELLED") {
      toast.push("Cancelled invoices cannot be previewed", "error");
      return;
    }
    window.location.href = `/travel-invoices/${id}/preview`;
  }

  function recalcTotals(nextItems: any[], nextCgst: number, nextSgst: number) {
    const subtotal = nextItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const total = Number(subtotal) + Number(nextCgst || 0) + Number(nextSgst || 0);
    return { subtotal, total };
  }

  async function onIssue() {
    if (!confirm("Issue this travel invoice? This will generate IRN.")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      setInvoice(updated);
      toast.push("Travel invoice issued.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to issue travel invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onCancel() {
    if (!confirm("Cancel IRN for this travel invoice?")) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-invoices/${id}/cancel`, { method: "POST" });
      await load();
      toast.push("IRN cancelled.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to cancel IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onSaveDraft() {
    if (!form) return;
    try {
      setSaving(true);
        const payload = {
          trNumber: form.trNumber,
          poId: form.poId,
          employeeId: form.employeeId,
          invoiceDate: form.invoiceDate,
          status: form.status,
          subtotal: Number(form.subtotal || 0),
        cgst: Number(form.cgst || 0),
        sgst: Number(form.sgst || 0),
        total: Number(form.total || 0),
        advancePaid: Number(form.advancePaid || 0),
        billsSubmitted: Number(form.billsSubmitted || 0),
        billsPendingSubmission: Number(form.billsPendingSubmission || 0),
        amendmentNeeded: Number(form.amendmentNeeded || 0),
        invoicesRaised: Number(form.invoicesRaised || 0),
        billsNotYetInvoiced: Number(form.billsNotYetInvoiced || 0),
        poBalanceRemaining: Number(form.poBalanceRemaining || 0),
        items: form.items || [],
      };
      await apiFetch(`/travel-invoices/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      await load();
      toast.push("Travel invoice updated.", "success");
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to update travel invoice.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onSaveStatus() {
    if (!form) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-invoices/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status: form.status }),
      });
      await load();
      toast.push("Status updated.", "success");
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to update status.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !invoice || !form) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  const canIssue = true;
  const canCancel = Boolean(invoice.irn);
  const canEditStatus = true;
  const statusChanged = form?.status && form.status !== invoice.status;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">{invoice.trNumber}</h2>
              <div className="text-sm text-textMuted">PO: {invoice.purchaseOrder?.poNumber || "-"}</div>
            </div>
            <span className={statusBadge(invoice.status)}>{invoice.status || "DRAFT"}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted">Invoice Date</div>
              {editMode ? (
                <input
                  className="input mt-2"
                  type="date"
                  placeholder="e.g., 2026-02-11"
                  value={form.invoiceDate || ""}
                  onChange={(e) => {
                    setForm({ ...form, invoiceDate: e.target.value });
                    setDirty(true);
                  }}
                />
              ) : (
                <div className="text-base">{invoice.invoiceDate?.slice(0, 10)}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted">Employee</div>
              <div className="text-base">{invoice.employee?.name || "-"}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Status</div>
              {canEditStatus && editMode ? (
                <select
                  className="input mt-2"
                  value={form.status || "DRAFT"}
                  onChange={(e) => {
                    setForm({ ...form, status: e.target.value });
                    setDirty(true);
                  }}
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="SUBMITTED">SUBMITTED</option>
                  <option value="PAID">PAID</option>
                </select>
              ) : (
                <div className="text-base">{invoice.status || "DRAFT"}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted">Subtotal</div>
              <div className="text-base">{formatCurrency(form.subtotal || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total</div>
              <div className="text-base">{formatCurrency(form.total || 0)}</div>
            </div>
          </div>

          {editMode && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-sm text-textMuted">CGST</div>
                <input
                  className="input mt-2"
                  type="number"
                  placeholder="e.g., 2500"
                  value={form.cgst || 0}
                  onChange={(e) => {
                    const cgst = Number(e.target.value || 0);
                    const { total, subtotal } = recalcTotals(form.items || [], cgst, Number(form.sgst || 0));
                    setForm({ ...form, cgst, subtotal, total });
                    setDirty(true);
                  }}
                />
              </div>
              <div>
                <div className="text-sm text-textMuted">SGST</div>
                <input
                  className="input mt-2"
                  type="number"
                  placeholder="e.g., 2500"
                  value={form.sgst || 0}
                  onChange={(e) => {
                    const sgst = Number(e.target.value || 0);
                    const { total, subtotal } = recalcTotals(form.items || [], Number(form.cgst || 0), sgst);
                    setForm({ ...form, sgst, subtotal, total });
                    setDirty(true);
                  }}
                />
              </div>
            </div>
          )}

          {editMode && (
            <div className="mt-2">
              <div className="form-section-title">Expense Items</div>
              <div className="mt-3 table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Description</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Receipt</th>
                      <th>Qty</th>
                      <th>Rate</th>
                      <th>GST %</th>
                      <th className="amount-cell">Amount</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(form.items || []).map((item: any, idx: number) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="input"
                            value={item.category || "Flight"}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, category: e.target.value };
                              setForm({ ...form, items: nextItems });
                              setDirty(true);
                            }}
                          >
                            <option value="Flight">Flight</option>
                            <option value="Hotel">Hotel</option>
                            <option value="Cab">Cab</option>
                            <option value="Train">Train</option>
                          </select>
                        </td>
                        <td>
                          <input
                            className="input"
                            placeholder="e.g., Hotel stay"
                            value={item.description || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, description: e.target.value };
                              setForm({ ...form, items: nextItems });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="date"
                            placeholder="e.g., 2026-02-11"
                            value={item.fromDate || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, fromDate: e.target.value };
                              setForm({ ...form, items: nextItems });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="date"
                            placeholder="e.g., 2026-02-12"
                            value={item.toDate || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, toDate: e.target.value };
                              setForm({ ...form, items: nextItems });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            placeholder="e.g., RCPT-123"
                            value={item.receiptNumber || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, receiptNumber: e.target.value };
                              setForm({ ...form, items: nextItems });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 2"
                            value={item.quantity || 1}
                            onChange={(e) => {
                              const quantity = Number(e.target.value || 0);
                              const amount = quantity * Number(item.rate || 0);
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, quantity, amount };
                              const { subtotal, total } = recalcTotals(nextItems, Number(form.cgst || 0), Number(form.sgst || 0));
                              setForm({ ...form, items: nextItems, subtotal, total });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 2500"
                            value={item.rate || 0}
                            onChange={(e) => {
                              const rate = Number(e.target.value || 0);
                              const amount = Number(item.quantity || 0) * rate;
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, rate, amount };
                              const { subtotal, total } = recalcTotals(nextItems, Number(form.cgst || 0), Number(form.sgst || 0));
                              setForm({ ...form, items: nextItems, subtotal, total });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 12"
                            value={item.gstRate || 0}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...item, gstRate: Number(e.target.value || 0) };
                              setForm({ ...form, items: nextItems });
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td className="amount-cell">{formatCurrency(item.amount || 0)}</td>
                        <td>
                          <IconButton
                            icon={<Trash2 className="h-4 w-4" />}
                            tooltip="Remove"
                            onClick={() => {
                              const nextItems = form.items.filter((_: any, i: number) => i !== idx);
                              const { subtotal, total } = recalcTotals(nextItems, Number(form.cgst || 0), Number(form.sgst || 0));
                              setForm({ ...form, items: nextItems, subtotal, total });
                              setDirty(true);
                            }}
                            ariaLabel="Remove"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-2">
                <IconButton
                  icon={<Plus className="h-4 w-4" />}
                  tooltip="Add Item"
                  onClick={() => {
                    const nextItems = [
                      ...(form.items || []),
                      {
                        category: "Flight",
                        description: "",
                        fromDate: "",
                        toDate: "",
                        receiptNumber: "",
                        quantity: 1,
                        rate: 0,
                        gstRate: 0,
                        amount: 0,
                      },
                    ];
                    const { subtotal, total } = recalcTotals(nextItems, Number(form.cgst || 0), Number(form.sgst || 0));
                    setForm({ ...form, items: nextItems, subtotal, total });
                    setDirty(true);
                  }}
                  ariaLabel="Add Item"
                />
              </div>
            </div>
          )}

          {invoice.irn && (
            <div className="section-card bg-bgSubtle">
              <div className="text-sm text-textMuted">IRN Details</div>
              <div className="grid grid-cols-2 gap-4 mt-2">
                <div>
                  <div className="text-sm text-textMuted">IRN</div>
                  <div className="text-base break-all">{invoice.irn}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Signed QR</div>
                  <div className="text-base break-all">{invoice.signedQr || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack No</div>
                  <div className="text-base">{invoice.ackNo || "-"}</div>
                </div>
                <div>
                  <div className="text-sm text-textMuted">Ack Date</div>
                  <div className="text-base">{invoice.ackDate?.slice(0, 10) || "-"}</div>
                </div>
              </div>
            </div>
          )}

          <div className="table-actions">
            <IconButton
              icon={<Pencil className="h-4 w-4" />}
              tooltip={editMode ? "Exit Edit" : "Edit"}
              onClick={() => setEditMode((v) => !v)}
              ariaLabel="Edit"
            />
            <IconButton
              icon={<Eye className="h-4 w-4" />}
              tooltip="Preview PDF"
              onClick={openPreview}
              disabled={invoice.status === "CANCELLED"}
              ariaLabel="Preview PDF"
              className="icon-button-eye"
            />
            <IconButton
              icon={<Download className="h-4 w-4" />}
              tooltip={invoice.status === "CANCELLED" ? "Cancelled invoices cannot be downloaded" : "Download PDF"}
              onClick={openPdf}
              disabled={invoice.status === "CANCELLED"}
              ariaLabel="Download PDF"
            />
            {editMode && (
              <button className="btn-success" type="button" onClick={onSaveDraft} disabled={saving || !dirty}>
                <Save className="h-4 w-4" />
              </button>
            )}
            {statusChanged && !editMode && (
              <IconButton
                icon={<Save className="h-4 w-4" />}
                tooltip="Save Status"
                onClick={onSaveStatus}
                disabled={saving}
                ariaLabel="Save Status"
              />
            )}
            <IconButton
              icon={<Send className="h-4 w-4" />}
              tooltip="Issue Travel Invoice"
              onClick={onIssue}
              disabled={saving}
              ariaLabel="Issue Travel Invoice"
            />
            {canCancel && (
              <IconButton
                icon={<XCircle className="h-4 w-4" />}
                tooltip="Cancel IRN"
                onClick={onCancel}
                disabled={saving}
                ariaLabel="Cancel IRN"
              />
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
