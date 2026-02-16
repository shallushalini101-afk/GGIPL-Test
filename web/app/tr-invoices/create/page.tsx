"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { useToast } from "../../../components/ToastProvider";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { Autocomplete, AutocompleteOption } from "../../../components/ui/Autocomplete";
import { DateInput } from "../../../components/ui/DateInput";
import { formatCurrency } from "../../../lib/formatCurrency";

function hasTravelService(po: any) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  return (po.items || []).some((item: any) => {
    const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
    return text.includes("travel");
  });
}

export default function CreateTravelInvoicePage() {
  type BillType = "billsSubmitted" | "billsPaid" | "billsNotYetInvoiced";
  const router = useRouter();
  const [employees, setEmployees] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [creditNotes, setCreditNotes] = useState<any[]>([]);
  const [debitNotes, setDebitNotes] = useState<any[]>([]);
  const [creditNoteSelections, setCreditNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [debitNoteSelections, setDebitNoteSelections] = useState<Record<string, { selected: boolean; applyTaxable: number }>>({});
  const [invoiceSettings, setInvoiceSettings] = useState<any>({ defaultCgstRate: 0, defaultSgstRate: 0, defaultIgstRate: 0 });
  const [form, setForm] = useState<any>({ items: [], status: "DRAFT", trNumber: "" });
  const [billsEnabled, setBillsEnabled] = useState(false);
  const [billType, setBillType] = useState<BillType>("billsSubmitted");
  const [billAmount, setBillAmount] = useState<number | "">("");
  const [bills, setBills] = useState<Array<{ type: BillType; amount: number }>>([]);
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

  function getMappedEmployeeIds(po: any): Set<string> {
    return new Set(
      (po?.employees || [])
        .map((pe: any) => pe.employeeId || pe.employee?.id)
        .filter(Boolean)
    );
  }

  function round2(value: number) {
    return Number(value.toFixed(2));
  }

  function getDefaultGstRate() {
    const cgst = Number(invoiceSettings.defaultCgstRate || 0);
    const sgst = Number(invoiceSettings.defaultSgstRate || 0);
    const igst = Number(invoiceSettings.defaultIgstRate || 0);
    return cgst + sgst > 0 ? cgst + sgst : igst;
  }

  function recalcTotals(items: any[]) {
    const subtotal = items.reduce((sum, it) => sum + Number(it.amount || 0), 0);
    const gstRate = getDefaultGstRate();
    const gstTotal = round2(items.reduce((sum, it) => sum + (Number(it.amount || 0) * gstRate) / 100, 0));
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal / 2);
    const total = round2(subtotal + gstTotal);
    setForm((prev: any) => ({
      ...prev,
      subtotal: round2(subtotal),
      cgst,
      sgst,
      total,
      items: items.map((it) => ({ ...it, gstRate, amount: round2(it.amount || 0) })),
    }));
  }

  function recalcBills(nextBills: Array<{ type: BillType; amount: number }>) {
    const submitted = nextBills.filter((b) => b.type === "billsSubmitted").reduce((sum, b) => sum + b.amount, 0);
    const paid = nextBills.filter((b) => b.type === "billsPaid").reduce((sum, b) => sum + b.amount, 0);
    const notYetInvoiced = nextBills.filter((b) => b.type === "billsNotYetInvoiced").reduce((sum, b) => sum + b.amount, 0);
    setForm((prev: any) => ({
      ...prev,
      billsSubmitted: submitted,
      billsPendingSubmission: paid,
      billsNotYetInvoiced: notYetInvoiced,
    }));
  }

  async function load() {
    setLoading(true);
    const [emp, settings, poData, creditData, debitData] = await Promise.all([
      apiFetch<any[]>("/employees"),
      apiFetch<any>("/invoice-settings").catch(() => null),
      apiFetch<any[]>("/purchase-orders"),
      apiFetch<any[]>("/credit-notes?status=ISSUED"),
      apiFetch<any[]>("/debit-notes?status=ISSUED"),
    ]);
    setEmployees(emp);
    if (settings) {
      setInvoiceSettings(settings);
    }
    setPos((poData || []).filter((po) => hasTravelService(po)));
    setCreditNotes(creditData || []);
    setDebitNotes(debitData || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function addItem() {
    const gstRate = getDefaultGstRate();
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
        gstRate,
        amount: 0,
      },
    ];
    recalcTotals(nextItems);
  }

  function removeItem(index: number) {
    const nextItems = (form.items || []).filter((_: any, idx: number) => idx !== index);
    recalcTotals(nextItems);
  }

  async function onCreate() {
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
      if (hasMoreThanTwoDecimals(form.items) || hasMoreThanTwoDecimals(bills)) {
        toast.push(PRECISION_ERROR_MESSAGE, "error");
        return;
      }
      setSaving(true);
      const creditNoteApplications = (creditNotes || [])
        .filter((note) => note.poId === form.poId && creditNoteSelections[note.id]?.selected)
        .map((note) => ({ creditNoteId: note.id, applyTaxable: Number(creditNoteSelections[note.id]?.applyTaxable || 0) }))
        .filter((a) => a.applyTaxable > 0);
      const debitNoteApplications = (debitNotes || [])
        .filter((note) => note.poId === form.poId && debitNoteSelections[note.id]?.selected)
        .map((note) => ({ debitNoteId: note.id, applyTaxable: Number(debitNoteSelections[note.id]?.applyTaxable || 0) }))
        .filter((a) => a.applyTaxable > 0);
      await apiFetch("/travel-invoices", {
        method: "POST",
        body: JSON.stringify({ ...form, trNumber, creditNoteApplications, debitNoteApplications }),
      });
      toast.push("Travel invoice created.", "success");
      router.push("/tr-invoices");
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
    .filter((e) => {
      if (!form.poId) return false;
      const selectedPo = pos.find((p) => p.id === form.poId);
      if (!selectedPo) return false;
      const mappedEmployeeIds = getMappedEmployeeIds(selectedPo);
      return mappedEmployeeIds.has(e.id) && e.isActive;
    })
    .map((e) => ({
      id: e.id,
      label: e.name,
      subLabel: e.employeeId ? `ID: ${e.employeeId}` : undefined,
    }));

  const filteredCreditNotes = creditNotes.filter((note) => !form.poId || note.poId === form.poId);
  const filteredDebitNotes = debitNotes.filter((note) => !form.poId || note.poId === form.poId);
  const creditGstApplied = filteredCreditNotes.reduce((sum, note) => {
    const sel = creditNoteSelections[note.id];
    if (!sel?.selected) return sum;
    const rate = Number(note.taxableAmount || 0) > 0 ? (Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0)) / Number(note.taxableAmount || 0) : 0;
    return sum + Number(sel.applyTaxable || 0) * rate;
  }, 0);
  const debitGstApplied = filteredDebitNotes.reduce((sum, note) => {
    const sel = debitNoteSelections[note.id];
    if (!sel?.selected) return sum;
    const rate = Number(note.taxableAmount || 0) > 0 ? (Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0)) / Number(note.taxableAmount || 0) : 0;
    return sum + Number(sel.applyTaxable || 0) * rate;
  }, 0);
  const adjustedGst = Math.max(0, Number((Number(form.cgst || 0) + Number(form.sgst || 0) - creditGstApplied + debitGstApplied).toFixed(2)));
  const adjustedTotal = Number((Number(form.subtotal || 0) + adjustedGst).toFixed(2));

  if (loading) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-title">Create Travel Invoice</div>
          <div className="form-section-title">Invoice Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Purchase Order</label>
              <div className="mt-2">
                <Autocomplete
                  options={poOptions}
                  value={form.poId || ""}
                  onChange={(val) => {
                    const selectedPo = pos.find((p) => p.id === val);
                    const mappedEmployeeIds = getMappedEmployeeIds(selectedPo);
                    setForm((prev: any) => ({
                      ...prev,
                      poId: val,
                      employeeId: mappedEmployeeIds.has(prev.employeeId) ? prev.employeeId : "",
                    }));
                  }}
                  placeholder="Search and select PO..."
                />
              </div>
              {fieldErrors.poId && <div className="form-error mt-1">{fieldErrors.poId}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Travel Invoice #</label>
              <input
                className="input mt-2"
                placeholder="e.g., TRV-2026-001"
                value={form.trNumber || ""}
                onChange={(e) => setForm({ ...form, trNumber: e.target.value })}
              />
              {fieldErrors.trNumber && <div className="form-error mt-1">{fieldErrors.trNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Employee</label>
              <div className="mt-2">
                <Autocomplete
                  options={employeeOptions}
                  value={form.employeeId || ""}
                  onChange={(val) => setForm({ ...form, employeeId: val })}
                  placeholder="Search and select employee..."
                />
              </div>
              {fieldErrors.employeeId && <div className="form-error mt-1">{fieldErrors.employeeId}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Date</label>
              <DateInput
                placeholder="e.g., 11-FEB-2026"
                value={form.invoiceDate || ""}
                onChange={(val) => setForm({ ...form, invoiceDate: val })}
                error={!!fieldErrors.invoiceDate}
              />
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
                  <label className="text-sm text-textMuted">Bills (optional)</label>
                  <select
                    className="input mt-2"
                    value={billType}
                    onChange={(e) => setBillType(e.target.value as BillType)}
                  >
                    <option value="billsSubmitted">Bills Submitted</option>
                    <option value="billsPaid">Bills Paid</option>
                    <option value="billsNotYetInvoiced">Bills Not Yet Invoiced</option>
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
                  Current: Submitted {form.billsSubmitted || 0} - Paid {form.billsPendingSubmission || 0} - Not Yet Invoiced {form.billsNotYetInvoiced || 0}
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
                                  : b.type === "billsPaid"
                                    ? "Bills Paid"
                                    : "Bills Not Yet Invoiced"}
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
                                  }}
                                  ariaLabel="Delete"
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

          <div className="mt-6 space-y-4">
            <div className="form-section-title">Apply Credit / Debit Notes</div>
            <div className="text-sm text-textMuted">Credit reduces GST payable, debit increases GST payable.</div>
            <div className="text-sm text-textMuted">
              Estimated GST after notes: {formatCurrency(adjustedGst)} | Estimated Total: {formatCurrency(adjustedTotal)}
            </div>
            <div>
              <div className="text-sm font-medium mb-2">Credit Notes</div>
              {filteredCreditNotes.length === 0 && <div className="text-sm text-textMuted">No issued credit notes for selected PO.</div>}
              {filteredCreditNotes.length > 0 && (
                <div className="space-y-2">
                  {filteredCreditNotes.map((note) => {
                    const selection = creditNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                    const maxAmount = Number(note.remainingTaxable ?? note.taxableAmount ?? 0);
                    return (
                      <div key={note.id} className="flex items-center gap-3 border border-border rounded p-2">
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
                        <div className="flex-1 text-sm">{note.creditNoteNumber}</div>
                        <input
                          className="input w-40"
                          type="number"
                          min={0}
                          max={maxAmount}
                          value={selection.applyTaxable}
                          disabled={!selection.selected}
                          onChange={(e) => {
                            const nextValue = Math.min(Number(e.target.value || 0), maxAmount);
                            setCreditNoteSelections({
                              ...creditNoteSelections,
                              [note.id]: { ...selection, applyTaxable: nextValue },
                            });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <div className="text-sm font-medium mb-2">Debit Notes</div>
              {filteredDebitNotes.length === 0 && <div className="text-sm text-textMuted">No issued debit notes for selected PO.</div>}
              {filteredDebitNotes.length > 0 && (
                <div className="space-y-2">
                  {filteredDebitNotes.map((note) => {
                    const selection = debitNoteSelections[note.id] || { selected: false, applyTaxable: 0 };
                    const maxAmount = Number(note.remainingTaxable ?? note.taxableAmount ?? 0);
                    return (
                      <div key={note.id} className="flex items-center gap-3 border border-border rounded p-2">
                        <input
                          type="checkbox"
                          checked={selection.selected}
                          onChange={(e) =>
                            setDebitNoteSelections({
                              ...debitNoteSelections,
                              [note.id]: { ...selection, selected: e.target.checked },
                            })
                          }
                        />
                        <div className="flex-1 text-sm">{note.debitNoteNumber}</div>
                        <input
                          className="input w-40"
                          type="number"
                          min={0}
                          max={maxAmount}
                          value={selection.applyTaxable}
                          disabled={!selection.selected}
                          onChange={(e) => {
                            const nextValue = Math.min(Number(e.target.value || 0), maxAmount);
                            setDebitNoteSelections({
                              ...debitNoteSelections,
                              [note.id]: { ...selection, applyTaxable: nextValue },
                            });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6">
            <div className="form-section-title">Expense Items</div>
            <button className="btn mt-2" type="button" onClick={addItem}>
              <Plus className="h-4 w-4" />
              Add Item
            </button>

            <div className="mt-3 table-wrap">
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
                    <th className="amount-cell">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(form.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center text-sm text-textMuted">No expense items added.</td>
                    </tr>
                  ) : (
                    (form.items || []).map((i: any, idx: number) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="input"
                            value={i.category || "Flight"}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, category: e.target.value };
                              recalcTotals(nextItems);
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
                            value={i.description || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, description: e.target.value };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <DateInput
                            className="h-9"
                            placeholder="e.g., 11-FEB-2026"
                            value={i.fromDate || ""}
                            onChange={(val: string) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, fromDate: val };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <DateInput
                            className="h-9"
                            placeholder="e.g., 12-FEB-2026"
                            value={i.toDate || ""}
                            onChange={(val: string) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, toDate: val };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            placeholder="e.g., RCPT-123"
                            value={i.receiptNumber || ""}
                            onChange={(e) => {
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, receiptNumber: e.target.value };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 2"
                            value={i.quantity || 0}
                            onChange={(e) => {
                              const quantity = Number(e.target.value || 0);
                              const amount = quantity * Number(i.rate || 0);
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, quantity, amount };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 2500"
                            value={i.rate || 0}
                            onChange={(e) => {
                              const rate = Number(e.target.value || 0);
                              const amount = Number(i.quantity || 0) * rate;
                              const nextItems = [...form.items];
                              nextItems[idx] = { ...i, rate, amount };
                              recalcTotals(nextItems);
                            }}
                          />
                        </td>
                        <td className="amount-cell">
                          {Number(i.amount || 0) * (1 + getDefaultGstRate() / 100)}
                        </td>
                        <td>
                          <IconButton
                            icon={<Trash2 className="h-4 w-4" />}
                            tooltip="Delete"
                            onClick={() => removeItem(idx)}
                            ariaLabel="Delete"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end mt-4">
              <div className="section-card w-full max-w-md space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total Taxable Value</span>
                  <span>{formatCurrency(form.subtotal || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total CGST</span>
                  <span>{formatCurrency(form.cgst || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total SGST</span>
                  <span>{formatCurrency(form.sgst || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-textMuted">Total Tax (CGST + SGST)</span>
                  <span>{formatCurrency(Number(form.cgst || 0) + Number(form.sgst || 0))}</span>
                </div>
                <div className="border-t border-border pt-2 flex items-center justify-between text-base font-semibold">
                  <span>Grand Total</span>
                  <span>{formatCurrency(form.total || 0)}</span>
                </div>
              </div>
            </div>
          </div>
          {message && <div className="form-error mt-2">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-action btn-action-create" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Creating..." : "Create Travel Invoice"}</span>
            </button>
            <button className="btn-ghost" type="button" onClick={() => { router.back(); }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
