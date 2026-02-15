"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { PageShell } from "../../../components/PageShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { Plus, Trash2 } from "lucide-react";
import { formatCurrency } from "../../../lib/formatCurrency";
import { IconButton } from "../../../components/ui/IconButton";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { SearchableSelect } from "../../../components/ui/SearchableSelect";
import { MultiAutocomplete } from "../../../components/ui/MultiAutocomplete";
import { DateInput } from "../../../components/ui/DateInput";

export default function CreatePurchaseOrderPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const createEmptyItem = () => ({
    serviceId: "",
    description: "",
    quantity: 1,
    unitPrice: 0,
    total: 0,
    hsnSac: "",
    gstRate: 0,
    billingType: "MONTHLY_FEE",
  });
  const [form, setForm] = useState<any>({
    items: [],
    employeeIds: [],
    serviceType: "SERVICES",
    projectStatus: "ACTIVE",
    poTitles: [],
    projectName: "",
    reportingManager: "",
    reimbursementLimit: 0,
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const emp = await apiFetch<any[]>("/employees");
    const acc = await apiFetch<any[]>("/accounts");
    const svc = await apiFetch<any[]>("/services");
    setEmployees(emp);
    setAccounts(acc);
    setServices(svc);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function addItem() {
    setForm((prev: any) => ({
      ...prev,
      items: [...(prev.items || []), createEmptyItem()],
    }));
  }

  function updateItem(index: number, patch: Partial<any>) {
    setForm((prev: any) => {
      const nextItems = (prev.items || []).map((i: any, idx: number) => (idx === index ? { ...i, ...patch } : i));
      const updated = nextItems.map((i: any) => ({
        ...i,
        total: Number((Number(i.quantity || 0) * Number(i.unitPrice || 0)).toFixed(2)),
      }));
      return { ...prev, items: updated };
    });
  }

  function removeItem(index: number) {
    setForm((prev: any) => ({
      ...prev,
      items: (prev.items || []).filter((_: any, idx: number) => idx !== index),
    }));
  }

  async function onCreate() {
    setMessage(null);
    setFieldErrors({});
    try {
      if (!form.employeeIds || form.employeeIds.length === 0) {
        toast.push("Please select at least one employee.", "error");
        return;
      }
      if (hasMoreThanTwoDecimals(form.items)) {
        toast.push(PRECISION_ERROR_MESSAGE, "error");
        return;
      }
      setSaving(true);
      const normalizedProjectName = form.projectName || (form.poTitles || [])[0] || "";
      await apiFetch("/purchase-orders", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          projectName: normalizedProjectName,
        }),
      });
      toast.push("Purchase order created.", "success");
      router.push("/purchase-orders");
    } catch (err: any) {
      if (err?.status === 400 && Array.isArray(err.errors)) {
        const next: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          if (e?.field) {
            next[e.field] = e.message;
          }
        });
        setFieldErrors(next);
        setMessage(null);
        toast.push("Please fix the validation errors.", "error");
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create PO.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageShell title="Create Purchase Order">
        <div className="bg-white rounded-md border border-border p-4 sm:p-6 space-y-6">
          <div className="space-y-4">
            <div className="form-section-title">Contract Details</div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">PO Number</label>
                <input className="input mt-2" placeholder="e.g., PO-2026-001" value={form.poNumber || ""} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} />
                {fieldErrors.poNumber && <div className="form-error mt-1">{fieldErrors.poNumber}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">PO Date</label>
                <DateInput
                  placeholder="e.g., 11-FEB-2026"
                  value={form.poDate || ""}
                  onChange={(val: string) => setForm({ ...form, poDate: val })}
                  error={!!fieldErrors.poDate}
                />
                {fieldErrors.poDate && <div className="form-error mt-1">{fieldErrors.poDate}</div>}
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="text-sm text-textMuted">PO Title / Project Name (optional)</label>
                <input
                  className="input mt-2"
                  value={form.projectName || ""}
                  placeholder="e.g., Travel Support"
                  onChange={(e) => setForm({ ...form, projectName: e.target.value, poTitles: e.target.value ? [e.target.value] : [] })}
                />
                {fieldErrors.projectName && <div className="form-error mt-1">{fieldErrors.projectName}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Reporting Manager (Optional)</label>
                <input
                  className="input mt-2"
                  value={form.reportingManager || ""}
                  placeholder="e.g., John Doe"
                  onChange={(e) => setForm({ ...form, reportingManager: e.target.value })}
                />
                {fieldErrors.reportingManager && <div className="form-error mt-1">{fieldErrors.reportingManager}</div>}
              </div>
              {form.items.some((i: any) => i.billingType === "REIMBURSEMENT_LIMIT") && (
                <div>
                  <label className="text-sm text-textMuted">Reimbursement Limit</label>
                  <input
                    type="number"
                    className="input mt-2"
                    value={form.reimbursementLimit || ""}
                    placeholder="e.g., 5000"
                    onChange={(e) => setForm({ ...form, reimbursementLimit: e.target.value ? Number(e.target.value) : 0 })}
                  />
                  {fieldErrors.reimbursementLimit && <div className="form-error mt-1">{fieldErrors.reimbursementLimit}</div>}
                </div>
              )}
              <div>
                <label className="text-sm text-textMuted">Client Account</label>
                <select className="input mt-2" value={form.accountId || ""} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
                  <option value="">Select Account</option>
                  {accounts.filter((a) => a.isActive).map((a) => (
                    <option key={a.id} value={a.id}>{a.companyName}</option>
                  ))}
                </select>
                {fieldErrors.accountId && <div className="form-error mt-1">{fieldErrors.accountId}</div>}
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="text-sm text-textMuted">Assign Employees</label>
                <div className="mt-2">
                  <MultiAutocomplete
                    options={employees.map((e) => ({
                      id: e.id,
                      label: e.name,
                      subLabel: e.employeeId ? `ID: ${e.employeeId}` : undefined,
                    }))}
                    selectedIds={form.employeeIds || []}
                    onChange={(ids) => setForm({ ...form, employeeIds: ids })}
                    placeholder="Search and select employees..."
                    onAddClick={() => window.open("/employees/create", "_blank")}
                    addTooltip="Add New Employee"
                  />
                </div>
                {fieldErrors.employeeIds && <div className="form-error mt-2">{fieldErrors.employeeIds}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Project Status</label>
                <select
                  className="input mt-2"
                  value={form.projectStatus || "ACTIVE"}
                  onChange={(e) => setForm({ ...form, projectStatus: e.target.value })}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
                {fieldErrors.projectStatus && <div className="form-error mt-1">{fieldErrors.projectStatus}</div>}
              </div>

              <div>
                <label className="text-sm text-textMuted">Start Date</label>
                <DateInput
                  placeholder="e.g., 11-FEB-2026"
                  value={form.validFrom || ""}
                  onChange={(val: string) => setForm({ ...form, validFrom: val })}
                  error={!!fieldErrors.validFrom}
                />
                {fieldErrors.validFrom && <div className="form-error mt-1">{fieldErrors.validFrom}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">End Date</label>
                <DateInput
                  placeholder="e.g., 31-DEC-2026"
                  value={form.validTo || ""}
                  onChange={(val: string) => setForm({ ...form, validTo: val })}
                  error={!!fieldErrors.validTo}
                />
                {fieldErrors.validTo && <div className="form-error mt-1">{fieldErrors.validTo}</div>}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="form-section-title">Cost Breakdown & Items</div>
            <button className="btn mt-2" onClick={addItem} type="button">
              <Plus className="h-4 w-4" />
              Add Item
            </button>

            <div className="mt-3 table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-16">#</th>
                    <th>Service</th>
                    <th>Description</th>
                    <th>Billing Type</th>
                    <th>Rate</th>
                    <th>Qty</th>
                    <th className="amount-cell">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(form.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center text-sm text-textMuted">No services added.</td>
                    </tr>
                  ) : (
                    (form.items || []).map((i: any, idx: number) => (
                      <tr key={idx}>
                        <td className="text-xs text-textMuted font-mono">
                          {String(idx + 1).padStart(4, "0")}
                        </td>
                        <td>
                          <SearchableSelect
                            options={services.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.name }))}
                            value={i.serviceId || ""}
                            onChange={(val) => {
                              const service = services.find((s) => s.id === val);
                              updateItem(idx, {
                                serviceId: val,
                                hsnSac: service?.hsnSac || "",
                                description: service?.name || i.description || "",
                              });
                              setFieldErrors(prev => {
                                const next = { ...prev };
                                delete next[`items.${idx}.serviceId`];
                                return next;
                              });
                            }}
                            placeholder="Select Service"
                            error={!!fieldErrors[`items.${idx}.serviceId`]}
                          />
                          {fieldErrors[`items.${idx}.serviceId`] && (
                            <div className="form-error mt-1 text-xs">{fieldErrors[`items.${idx}.serviceId`]}</div>
                          )}
                          {fieldErrors[`items.${idx}.hsnSac`] && (
                            <div className="form-error mt-1 text-xs">HSN/SAC required</div>
                          )}
                        </td>
                        <td>
                          <input
                            className={`input ${fieldErrors[`items.${idx}.description`] ? "border-error" : ""}`}
                            placeholder="e.g., Travel support"
                            value={i.description || ""}
                            onChange={(e) => {
                              updateItem(idx, { description: e.target.value });
                              setFieldErrors(prev => {
                                const next = { ...prev };
                                delete next[`items.${idx}.description`];
                                return next;
                              });
                            }}
                          />
                          {fieldErrors[`items.${idx}.description`] && (
                            <div className="form-error mt-1 text-xs">{fieldErrors[`items.${idx}.description`]}</div>
                          )}
                        </td>
                        <td>
                          <select
                            className="input"
                            value={i.billingType || "MONTHLY_FEE"}
                            onChange={(e) => updateItem(idx, { billingType: e.target.value })}
                          >
                            <option value="ONE_TIME">One Time</option>
                            <option value="MONTHLY_FEE">Monthly Fee</option>
                            <option value="REIMBURSEMENT_LIMIT">Reimbursement Limit</option>
                          </select>
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 5000"
                            value={i.unitPrice || 0}
                            onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 2"
                            value={i.quantity || 0}
                            onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                          />
                        </td>
                        <td className="amount-cell">{formatCurrency(i.total || 0)}</td>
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

            {(form.items || []).length > 0 && (
              <div className="flex justify-end pt-4 border-t border-border">
                <div className="text-right space-y-1">
                  <div className="text-sm text-textMuted uppercase tracking-wider">Grand Total</div>
                  <div className="text-2xl font-bold text-primary">
                    {formatCurrency((form.items || []).reduce((sum: number, i: any) => sum + Number(i.total || 0), 0))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4">
            <label className="text-sm text-textMuted">Remarks (optional)</label>
            <textarea className="input mt-2" rows={3} placeholder="e.g., Additional notes or special instructions" value={form.remarks || ""} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            {fieldErrors.remarks && <div className="form-error mt-1">{fieldErrors.remarks}</div>}
          </div>

          {message && <div className="form-error mt-2">{message}</div>}
          <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-border">
            <button className="btn-action btn-action-create w-full sm:w-auto justify-center" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Create PO"}</span>
            </button>
            <button className="btn-black w-full sm:w-auto justify-center" type="button" onClick={() => { router.back(); }}>
              Cancel
            </button>
          </div>
        </div>
      </PageShell>
    </AppShell>
  );
}

