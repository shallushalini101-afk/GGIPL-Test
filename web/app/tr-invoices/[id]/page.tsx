"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { ArrowLeft, Download, Pencil, Save, Plus, Trash2, Eye } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { Autocomplete, AutocompleteOption } from "../../../components/ui/Autocomplete";
import { DateInput } from "../../../components/ui/DateInput";

const statusBadge = (status: string) => {
  const normalized = status === "DRAFT" || status === "SUBMITTED" || status === "PAID" ? status : "SUBMITTED";
  if (normalized === "PAID") return "badge badge-success";
  if (normalized === "SUBMITTED") return "badge badge-warning";
  return "badge badge-muted";
};

const normalizeWorkflowStatus = (status: string | undefined) => {
  if (status === "DRAFT" || status === "SUBMITTED" || status === "PAID") return status;
  return "SUBMITTED";
};

const round2 = (val: number) => Math.round(val * 100) / 100;

export default function TravelInvoiceDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [poEmployeeIds, setPoEmployeeIds] = useState<string[]>([]);
  const [billsEnabled, setBillsEnabled] = useState(false);
  const [billType, setBillType] = useState<"billsSubmitted" | "billsPendingSubmission">("billsSubmitted");
  const [billAmount, setBillAmount] = useState<number | "">("");
  const [bills, setBills] = useState<Array<{ type: "billsSubmitted" | "billsPendingSubmission"; amount: number }>>([]);
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ defaultCgstRate: 0, defaultSgstRate: 0, defaultIgstRate: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const toast = useToast();

  function getDefaultGstRate() {
    const cgst = Number(invoiceSettings.defaultCgstRate || 0);
    const sgst = Number(invoiceSettings.defaultSgstRate || 0);
    const igst = Number(invoiceSettings.defaultIgstRate || 0);
    return cgst + sgst > 0 ? cgst + sgst : igst;
  }

  function getMappedEmployeeIds(po: any): string[] {
    return (po?.employees || [])
      .map((pe: any) => pe.employeeId || pe.employee?.id)
      .filter(Boolean);
  }

  async function load() {
    setLoading(true);
    const [data, settings, empData, poData] = await Promise.all([
      apiFetch<any>(`/travel-invoices/${id}`),
      apiFetch<any>("/invoice-settings").catch(() => ({ defaultCgstRate: 0, defaultSgstRate: 0, defaultIgstRate: 0 })),
      apiFetch<any[]>("/employees"),
      apiFetch<any[]>("/purchase-orders")
    ]);

    if (settings) setInvoiceSettings(settings);
    setEmployees(empData || []);
    setPos(poData || []);
    const selectedPo = (poData || []).find((po: any) => po.id === data.poId);
    setPoEmployeeIds(getMappedEmployeeIds(selectedPo));
    setInvoice(data);
    const normalizedStatus = normalizeWorkflowStatus(data.status);
    setForm({
      trNumber: data.trNumber || "",
      poId: data.poId,
      employeeId: data.employeeId,
      invoiceDate: data.invoiceDate?.slice(0, 10),
      status: normalizedStatus,
      subtotal: Number(data.subtotal || 0),
      cgst: Number(data.cgst || 0),
      sgst: Number(data.sgst || 0),
      total: Number(data.total || 0),
      billsSubmitted: Number(data.billsSubmitted || 0),
      billsPendingSubmission: Number(data.billsPendingSubmission || 0),
      amendmentNeeded: Number(data.amendmentNeeded || 0),
      invoicesRaised: Number(data.invoicesRaised || 0),
      billsNotYetInvoiced: 0,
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
    const initialBills: Array<{ type: "billsSubmitted" | "billsPendingSubmission"; amount: number }> = [];
    if (Number(data.billsSubmitted || 0) > 0) initialBills.push({ type: "billsSubmitted", amount: Number(data.billsSubmitted) });
    if (Number(data.billsPendingSubmission || 0) > 0) initialBills.push({ type: "billsPendingSubmission", amount: Number(data.billsPendingSubmission) });
    setBills(initialBills);
    setBillsEnabled(initialBills.length > 0);
    setBillType("billsSubmitted");
    setBillAmount("");
    setDirty(false);
    const wantsEdit = searchParams?.get("edit") === "1";
    setEditMode(Boolean(wantsEdit));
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
    router.push(`/tr-invoices/${id}/preview`);
  }

  function recalcTotals(nextItems: any[]) {
    const subtotal = round2(nextItems.reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const gstRate = getDefaultGstRate();
    const gstTotal = round2(nextItems.reduce((sum, item) => sum + (Number(item.amount || 0) * gstRate) / 100, 0));
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal / 2);
    const total = round2(Number(subtotal) + gstTotal);
    return { subtotal, total, cgst, sgst };
  }

  function recalcBills(nextBills: Array<{ type: "billsSubmitted" | "billsPendingSubmission"; amount: number }>) {
    const submitted = nextBills.filter((b) => b.type === "billsSubmitted").reduce((sum, b) => sum + b.amount, 0);
    const pending = nextBills.filter((b) => b.type === "billsPendingSubmission").reduce((sum, b) => sum + b.amount, 0);
    setForm((prev: any) => ({
      ...prev,
      billsSubmitted: submitted,
      billsPendingSubmission: pending,
      billsNotYetInvoiced: 0,
    }));
  }

  async function onSaveBillsOnly() {
    if (!form) return;
    try {
      setSaving(true);
      await apiFetch(`/travel-invoices/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          billsSubmitted: Number(form.billsSubmitted || 0),
          billsPendingSubmission: Number(form.billsPendingSubmission || 0),
        }),
      });
      await load();
      toast.push("Bills updated.", "success");
      setDirty(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to update bills.", "error");
    } finally {
      setSaving(false);
    }
  }


  async function onSaveDraft() {
    if (!form) return;
    if (invoice?.irnRecord || invoice?.status === "CANCELLED") {
      await onSaveBillsOnly();
      return;
    }
    if (invoice?.status !== "DRAFT") {
      await onSaveStatus();
      return;
    }
    try {
      if (hasMoreThanTwoDecimals(form)) {
        toast.push(PRECISION_ERROR_MESSAGE, "error");
        return;
      }
      setSaving(true);
      const gstRate = getDefaultGstRate();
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
        billsSubmitted: Number(form.billsSubmitted || 0),
        billsPendingSubmission: Number(form.billsPendingSubmission || 0),
        amendmentNeeded: Number(form.amendmentNeeded || 0),
        invoicesRaised: Number(form.invoicesRaised || 0),
        billsNotYetInvoiced: 0,
        poBalanceRemaining: Number(form.poBalanceRemaining || 0),
        items: invoice.irnRecord ? undefined : (form.items || []).map((it: any) => ({ ...it, gstRate })),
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

  const canEditStatus = true;
  const statusChanged = form?.status && form.status !== normalizeWorkflowStatus(invoice.status);
  const isDraft = normalizeWorkflowStatus(invoice.status) === "DRAFT";
  const billsEditableOnly = !!invoice.irnRecord || invoice.status === "CANCELLED";

  const poOptions: AutocompleteOption[] = pos.map((p) => {
    const project = (p.projectName || (p.poTitles && p.poTitles[0]) || "").trim();
    const employeesLabel = (p.employees || [])
      .map((pe: any) => pe.employee?.name)
      .filter(Boolean)
      .join(", ");
    const amendLabel = p.amendmentNumber && Number(p.amendmentNumber) > 0 ? `Amendment ${p.amendmentNumber}` : "Original";
    const parts = [p.poNumber, amendLabel];
    if (project) parts.push(project);
    if (employeesLabel) parts.push(employeesLabel);

    return {
      id: p.id,
      label: parts.join(" - "),
      subLabel: p.totalAmount ? `Total: ${formatCurrency(p.totalAmount)}` : undefined
    };
  });

  const employeeOptions: AutocompleteOption[] = employees
    .filter((e) => (e.isActive || e.id === form.employeeId) && poEmployeeIds.includes(e.id))
    .map((e) => ({
      id: e.id,
      label: e.name,
      subLabel: e.employeeId ? `ID: ${e.employeeId}` : undefined,
    }));

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <div>
              <h1 className="section-title">{invoice.trNumber}</h1>
              <div className="text-[11px] text-textMuted uppercase tracking-widest mt-1">
                Linked Purchase Order: {invoice.purchaseOrder?.poNumber || "-"}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={statusBadge(invoice.status)}>{normalizeWorkflowStatus(invoice.status)}</span>
              {invoice.irnRecord?.status && (
                <span className={`badge ${invoice.irnRecord.status === "ACTIVE" ? "badge-success" : "badge-danger"}`}>
                  IRN: {invoice.irnRecord.status}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-textMuted font-medium">Purchase Order</div>
              {editMode ? (
                <div className="mt-2 text-base">
                  <Autocomplete
                    options={poOptions}
                    value={form.poId || ""}
                    onChange={(val) => {
                      const selectedPo = pos.find((po) => po.id === val);
                      const nextPoEmployeeIds = getMappedEmployeeIds(selectedPo);
                      setPoEmployeeIds(nextPoEmployeeIds);
                      setForm((prev: any) => ({
                        ...prev,
                        poId: val,
                        employeeId: nextPoEmployeeIds.includes(prev.employeeId) ? prev.employeeId : "",
                      }));
                      setDirty(true);
                    }}
                    disabled={billsEditableOnly}
                    placeholder="Search PO..."
                  />
                </div>
              ) : (
                <div className="text-base font-medium mt-1">{invoice.purchaseOrder?.poNumber || "-"}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Employee</div>
              {editMode ? (
                <div className="mt-2 text-base">
                  <Autocomplete
                    options={employeeOptions}
                    value={form.employeeId || ""}
                    onChange={(val) => {
                      setForm({ ...form, employeeId: val });
                      setDirty(true);
                    }}
                    disabled={billsEditableOnly}
                    placeholder="Search employee..."
                  />
                </div>
              ) : (
                <div className="text-base font-medium mt-1">{invoice.employee?.name || "-"}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Invoice Date</div>
              {editMode ? (
                <DateInput
                  className="mt-2"
                  placeholder="e.g., 11-FEB-2026"
                  value={form.invoiceDate || ""}
                  onChange={(val: string) => {
                    setForm({ ...form, invoiceDate: val });
                    setDirty(true);
                  }}
                    disabled={billsEditableOnly}
                />
              ) : (
                <div className="text-base font-medium mt-1">{formatDate(invoice.invoiceDate)}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted font-medium">Status</div>
              {canEditStatus && editMode ? (
                <select
                  className="input mt-2"
                  value={form.status || "DRAFT"}
                  onChange={(e) => {
                    setForm({ ...form, status: e.target.value });
                    setDirty(true);
                  }}
                  disabled={billsEditableOnly}
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="SUBMITTED">SUBMITTED</option>
                  <option value="PAID">PAID</option>
                </select>
              ) : (
                <div className="text-base font-medium mt-1">{normalizeWorkflowStatus(invoice.status)}</div>
              )}
            </div>
            <div>
              <div className="text-sm text-textMuted">Subtotal</div>
              <div className="text-base font-medium">{formatCurrency(form.subtotal || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total CGST</div>
              <div className="text-base font-medium">{formatCurrency(form.cgst || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total SGST</div>
              <div className="text-base font-medium">{formatCurrency(form.sgst || 0)}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total Tax (CGST + SGST)</div>
              <div className="text-base font-medium">{formatCurrency(Number(form.cgst || 0) + Number(form.sgst || 0))}</div>
            </div>
            <div>
              <div className="text-sm text-textMuted">Total</div>
              <div className="text-base font-bold text-red-600">{formatCurrency(form.total || 0)}</div>
            </div>
          </div>

          <div className="mt-4">
            <label className="flex items-center gap-2 text-sm text-textMuted">
              <input
                type="checkbox"
                checked={billsEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setBillsEnabled(checked);
                  if (!checked) {
                    setBills([]);
                    recalcBills([]);
                    setDirty(true);
                  }
                }}
                disabled={!editMode || (!isDraft && !billsEditableOnly)}
              />
              Add Bills (optional)
            </label>
            {billsEnabled && (
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <label className="text-sm text-textMuted">Bills Submitted (optional)</label>
                  <select
                    className="input mt-2"
                    value={billType}
                    onChange={(e) => setBillType(e.target.value as any)}
                    disabled={!editMode || (!isDraft && !billsEditableOnly)}
                  >
                    <option value="billsSubmitted">Bills Submitted</option>
                    <option value="billsPendingSubmission">Bills Pending Invoicing</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Amount</label>
                  <input
                    className="input mt-2"
                    type="number"
                    placeholder="e.g., 5000"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value === "" ? "" : Number(e.target.value))}
                    disabled={!editMode || (!isDraft && !billsEditableOnly)}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    className="btn w-full"
                    type="button"
                    disabled={!editMode || (!isDraft && !billsEditableOnly)}
                    onClick={() => {
                      const amount = Number(billAmount || 0);
                      if (!amount) return;
                      const nextBills = [...bills, { type: billType, amount }];
                      setBills(nextBills);
                      recalcBills(nextBills);
                      setBillAmount("");
                      setDirty(true);
                    }}
                  >
                    Add Bill
                  </button>
                </div>
                <div className="col-span-3 text-xs text-textMuted">
                  Current: Submitted {form.billsSubmitted || 0} - Pending Invoicing {form.billsPendingSubmission || 0}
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
                                  : "Bills Pending Invoicing"}
                              </td>
                              <td className="amount-cell text-center">{b.amount}</td>
                              <td className="text-center">
                                <IconButton
                                  icon={<Trash2 className="h-4 w-4" />}
                                  tooltip="Delete"
                                  onClick={() => {
                                    const nextBills = bills.filter((_, i) => i !== idx);
                                    setBills(nextBills);
                                    recalcBills(nextBills);
                                    setDirty(true);
                                  }}
                                  ariaLabel="Delete"
                                  disabled={!editMode || (!isDraft && !billsEditableOnly)}
                                />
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
        </div>

        <div className="section-card">
          <div className="section-header">
            <h3 className="section-title text-sm">Expense Items</h3>
            <button
              className="btn-black h-8 px-3 flex items-center gap-1"
              type="button"
              disabled={billsEditableOnly}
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
                const { subtotal, total, cgst, sgst } = recalcTotals(nextItems);
                setForm({ ...form, items: nextItems, subtotal, total, cgst, sgst });
                setDirty(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Item</span>
            </button>
          </div>
          <div className="table-wrap mt-3">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-40">Period</th>
                  <th className="w-24">Receipt</th>
                  <th>Expense Details</th>
                  <th className="w-20 text-right">Qty</th>
                  <th className="w-28 text-right">Rate</th>
                  <th className="text-right">Amount (Inc. GST)</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {(form.items || []).map((item: any, idx: number) => (
                  <tr key={idx}>
                    <td>
                      <div className="space-y-1">
                        <DateInput
                          className="h-8 text-xs p-1 px-2"
                          placeholder="From"
                          value={item.fromDate || ""}
                          onChange={(val: string) => {
                            const nextItems = [...form.items];
                            nextItems[idx] = { ...item, fromDate: val };
                            setForm({ ...form, items: nextItems });
                            setDirty(true);
                          }}
                          disabled={billsEditableOnly}
                        />
                        <DateInput
                          className="h-8 text-xs p-1 px-2"
                          placeholder="To"
                          value={item.toDate || ""}
                          onChange={(val: string) => {
                            const nextItems = [...form.items];
                            nextItems[idx] = { ...item, toDate: val };
                            setForm({ ...form, items: nextItems });
                            setDirty(true);
                          }}
                          disabled={billsEditableOnly}
                        />
                      </div>
                    </td>
                    <td>
                      <input
                        className="input h-8 text-sm"
                        placeholder="RCPT#"
                        value={item.receiptNumber || ""}
                        onChange={(e) => {
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, receiptNumber: e.target.value };
                          setForm({ ...form, items: nextItems });
                          setDirty(true);
                        }}
                        disabled={billsEditableOnly}
                      />
                    </td>
                    <td>
                      <div className="space-y-1">
                        <select
                          className="input h-8 text-sm font-medium"
                          value={item.category || "Flight"}
                          onChange={(e) => {
                            const nextItems = [...form.items];
                            nextItems[idx] = { ...item, category: e.target.value };
                            setForm({ ...form, items: nextItems });
                            setDirty(true);
                          }}
                          disabled={billsEditableOnly}
                        >
                          <option value="Flight">Flight</option>
                          <option value="Hotel">Hotel</option>
                          <option value="Cab">Cab</option>
                          <option value="Train">Train</option>
                        </select>
                        <input
                          className="input h-8 text-sm"
                          placeholder="Description"
                          value={item.description || ""}
                          onChange={(e) => {
                            const nextItems = [...form.items];
                            nextItems[idx] = { ...item, description: e.target.value };
                            setForm({ ...form, items: nextItems });
                            setDirty(true);
                          }}
                          disabled={billsEditableOnly}
                        />
                      </div>
                    </td>
                    <td>
                      <input
                        className="input h-8 text-right text-sm"
                        type="number"
                        value={item.quantity || 1}
                        onChange={(e) => {
                          const quantity = Number(e.target.value || 0);
                          const amount = quantity * Number(item.rate || 0);
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, quantity, amount };
                          const { subtotal, total, cgst, sgst } = recalcTotals(nextItems);
                          setForm({ ...form, items: nextItems, subtotal, total, cgst, sgst });
                          setDirty(true);
                        }}
                        disabled={billsEditableOnly}
                      />
                    </td>
                    <td>
                      <input
                        className="input h-8 text-right text-sm font-medium"
                        type="number"
                        value={item.rate || 0}
                        onChange={(e) => {
                          const rate = Number(e.target.value || 0);
                          const amount = Number(item.quantity || 0) * rate;
                          const nextItems = [...form.items];
                          nextItems[idx] = { ...item, rate, amount };
                          const { subtotal, total, cgst, sgst } = recalcTotals(nextItems);
                          setForm({ ...form, items: nextItems, subtotal, total, cgst, sgst });
                          setDirty(true);
                        }}
                        disabled={billsEditableOnly}
                      />
                    </td>
                    <td className="text-right font-bold text-textPrimary">
                      {formatCurrency(Number(item.amount || 0) * (1 + (item.gstRate || getDefaultGstRate()) / 100))}
                    </td>
                    <td className="text-center">
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Remove"
                        onClick={() => {
                          const nextItems = form.items.filter((_: any, i: number) => i !== idx);
                          const { subtotal, total, cgst, sgst } = recalcTotals(nextItems);
                          setForm({ ...form, items: nextItems, subtotal, total, cgst, sgst });
                          setDirty(true);
                        }}
                        ariaLabel="Remove"
                        disabled={billsEditableOnly}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-50/50">
                  <td colSpan={5} className="text-right font-bold text-gray-900 border-t border-border">Gross Total</td>
                  <td className="text-right font-bold text-red-600 border-t border-border">{formatCurrency(form.total || 0)}</td>
                  <td className="border-t border-border" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>


        <div className="table-actions flex-wrap">
          <button className="btn-black" type="button" onClick={() => router.push("/tr-invoices")}>
            <ArrowLeft className="h-4 w-4" />
            Back to List
          </button>
          <button className="btn-action btn-action-view" type="button" onClick={openPreview}>
            <Eye className="h-4 w-4" />
            Preview PDF
          </button>
          <button className="btn-action btn-action-create" type="button" onClick={openPdf}>
            <Download className="h-4 w-4" />
            Print / Save as PDF
          </button>
          {editMode && (isDraft || billsEditableOnly) && (
            <button
              className="btn-action btn-action-save"
              type="button"
              onClick={billsEditableOnly ? onSaveBillsOnly : onSaveDraft}
              disabled={saving || !dirty}
            >
              <Save className="h-4 w-4" />
              {billsEditableOnly ? "Save Bills" : "Save Draft"}
            </button>
          )}
          {statusChanged && (
            <button className="btn-action btn-action-save" type="button" onClick={onSaveStatus} disabled={saving}>
              <Save className="h-4 w-4" />
              Save Status
            </button>
          )}
        </div>
      </div>
    </AppShell>
  );
}
