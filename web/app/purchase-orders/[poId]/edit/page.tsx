"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { Plus } from "lucide-react";
import { formatCurrency } from "../../../../lib/formatCurrency";

export default function EditPurchaseOrderPage() {
  const params = useParams();
  const poId = params?.poId as string;
  const [employees, setEmployees] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [form, setForm] = useState<any>({
    items: [],
    employeeIds: [],
    serviceType: "SERVICES",
    billingType: "ONE_TIME",
    projectStatus: "ACTIVE",
    projectName: "",
    poTitles: [],
  });
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [item, setItem] = useState<any>({
    serviceId: "",
    description: "",
    quantity: 1,
    unitPrice: 0,
    total: 0,
    hsnSac: "",
    gstRate: 0,
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [metadataOnly, setMetadataOnly] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    const emp = await apiFetch<any[]>("/employees");
    const acc = await apiFetch<any[]>("/accounts");
    const svc = await apiFetch<any[]>("/services");
    setEmployees(emp);
    setAccounts(acc);
    setServices(svc);
    setMetadataOnly(Boolean(data.immutableAt) || data.status !== "ORIGINAL");
    setForm({
      poNumber: data.poNumber,
      projectName: data.projectName || "",
      poTitles: data.projectName ? [data.projectName] : [],
      projectStatus: data.projectStatus || "ACTIVE",
      accountId: data.accountId,
      employeeIds: (data.employees || []).map((pe: any) => pe.employeeId),
      poDate: data.poDate?.slice(0, 10),
      validFrom: data.validFrom?.slice(0, 10),
      validTo: data.validTo?.slice(0, 10),
      totalAmount: Number(data.totalAmount || 0),
      status: data.status,
      serviceType: data.serviceType || "SERVICES",
      billingType: data.billingType || "ONE_TIME",
      reimbursementLimit: data.reimbursementLimit ?? "",
      isActive: data.isActive,
      items: (data.items || []).map((i: any) => ({
        serviceId: i.serviceId,
        description: i.description,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        total: Number(i.total),
        hsnSac: i.hsnSac,
        gstRate: Number(i.gstRate),
      })),
    });
    setLoading(false);
  }

  useEffect(() => {
    if (poId) load();
  }, [poId]);

  function addItem() {
    const total = Number(item.quantity) * Number(item.unitPrice);
    setForm((prev: any) => ({
      ...prev,
      items: [...(prev.items || []), { ...item, total }],
    }));
    setItem({ serviceId: "", description: "", quantity: 1, unitPrice: 0, total: 0, hsnSac: "", gstRate: 0 });
  }

  function removeItem(index: number) {
    setForm((prev: any) => ({
      ...prev,
      items: (prev.items || []).filter((_: any, idx: number) => idx !== index),
    }));
  }

  async function onSave() {
    setFieldErrors({});
    try {
      if (!metadataOnly && (!form.employeeIds || form.employeeIds.length === 0)) {
        toast.push("Please select at least one employee.", "error");
        return;
      }
      setSaving(true);
      const normalizedProjectName = form.projectName || (form.poTitles || [])[0] || "";
      const payload = metadataOnly
        ? {
            poNumber: form.poNumber,
            projectName: normalizedProjectName,
            poTitles: form.poTitles,
            projectStatus: form.projectStatus,
            poDate: form.poDate,
            validFrom: form.validFrom,
            validTo: form.validTo,
            isActive: form.isActive,
          }
        : { ...form, projectName: normalizedProjectName };
      await apiFetch(`/purchase-orders/${poId}`, { method: "PUT", body: JSON.stringify(payload) });
      toast.push("Purchase order updated.", "success");
      window.location.href = `/purchase-orders/${poId}`;
    } catch (err: any) {
      if (err?.status === 400 && Array.isArray(err.errors)) {
        const next: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          if (e?.field && !next[e.field]) next[e.field] = e.message;
        });
        setFieldErrors(next);
        return;
      }
      toast.push(err.message || "Failed to update PO.", "error");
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
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="section-title">Edit Purchase Order</div>
          {metadataOnly && (
            <div className="text-sm text-textMuted">
              Only non-financial details can be edited after submission.
            </div>
          )}
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">PO Number</label>
              <input className="input mt-2" value={form.poNumber || ""} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} />
              {fieldErrors.poNumber && <div className="form-error mt-1">{fieldErrors.poNumber}</div>}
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
              <label className="text-sm text-textMuted">Account</label>
              <select className="input mt-2" disabled={metadataOnly} value={form.accountId || ""} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
                <option value="">Select Account</option>
                {accounts.filter((a) => a.isActive).map((a) => (
                  <option key={a.id} value={a.id}>{a.companyName}</option>
                ))}
              </select>
              {fieldErrors.accountId && <div className="form-error mt-1">{fieldErrors.accountId}</div>}
            </div>
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Employees</label>
              <div className="mt-2 flex flex-wrap gap-2">
                <select
                  className="input max-w-sm"
                  disabled={metadataOnly}
                  value={selectedEmployeeId}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                >
                  <option value="">Select Employee</option>
                  {employees.filter((e) => e.isActive).map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
                <button
                  className="btn"
                  type="button"
                  disabled={metadataOnly}
                  onClick={() => {
                    if (!selectedEmployeeId) return;
                    if ((form.employeeIds || []).includes(selectedEmployeeId)) return;
                    setForm({ ...form, employeeIds: [...(form.employeeIds || []), selectedEmployeeId] });
                    setSelectedEmployeeId("");
                  }}
                >
                  Add Employee
                </button>
              </div>
              {(form.employeeIds || []).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  {(form.employeeIds || []).map((id: string) => {
                    const emp = employees.find((e) => e.id === id);
                    return (
                      <span key={id} className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-3 py-1">
                        {emp?.name || "Employee"}
                        <button
                          className="text-textMuted hover:text-primary"
                          type="button"
                          disabled={metadataOnly}
                          onClick={() =>
                            setForm({
                              ...form,
                              employeeIds: (form.employeeIds || []).filter((eId: string) => eId !== id),
                            })
                          }
                        >
                          Ã—
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
              {fieldErrors.employeeIds && <div className="form-error mt-2">{fieldErrors.employeeIds}</div>}
              <div className="mt-4">
                <div className="form-section-title">Project / PO Title</div>
                <div className="mt-3">
                  <input
                    className="input max-w-md"
                    value={form.projectName || ""}
                    placeholder="Project / PO Title"
                    onChange={(e) => setForm({ ...form, projectName: e.target.value, poTitles: e.target.value ? [e.target.value] : [] })}
                    disabled={metadataOnly}
                  />
                  {fieldErrors.projectName && <div className="form-error mt-2">{fieldErrors.projectName}</div>}
                </div>
              </div>
            </div>
            <div>
              <label className="text-sm text-textMuted">PO Date</label>
              <input className="input mt-2" type="date" value={form.poDate || ""} onChange={(e) => setForm({ ...form, poDate: e.target.value })} />
              {fieldErrors.poDate && <div className="form-error mt-1">{fieldErrors.poDate}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Start Date</label>
              <input className="input mt-2" type="date" value={form.validFrom || ""} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} />
              {fieldErrors.validFrom && <div className="form-error mt-1">{fieldErrors.validFrom}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">End Date</label>
              <input className="input mt-2" type="date" value={form.validTo || ""} onChange={(e) => setForm({ ...form, validTo: e.target.value })} />
              {fieldErrors.validTo && <div className="form-error mt-1">{fieldErrors.validTo}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Total Amount</label>
              <input
                className="input mt-2"
                type="number"
                disabled={metadataOnly}
                value={form.totalAmount ?? ""}
                onChange={(e) => setForm({ ...form, totalAmount: Number(e.target.value) })}
              />
              {fieldErrors.totalAmount && <div className="form-error mt-1">{fieldErrors.totalAmount}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Billing Type</label>
              <select
                className="input mt-2"
                disabled={metadataOnly}
                value={form.billingType || "ONE_TIME"}
                onChange={(e) => setForm({ ...form, billingType: e.target.value })}
              >
                <option value="ONE_TIME">One Time</option>
                <option value="MONTHLY_FEE">Monthly Fee</option>
                <option value="REIMBURSEMENT_LIMIT">Reimbursement Limit</option>
              </select>
              {fieldErrors.billingType && <div className="form-error mt-1">{fieldErrors.billingType}</div>}
            </div>
            {form.billingType === "REIMBURSEMENT_LIMIT" && (
              <div>
                <label className="text-sm text-textMuted">Reimbursement Limit</label>
                <input
                  className="input mt-2"
                  disabled={metadataOnly}
                  type="number"
                  min={0}
                  value={form.reimbursementLimit ?? ""}
                  onChange={(e) => setForm({ ...form, reimbursementLimit: Number(e.target.value) })}
                />
                {fieldErrors.reimbursementLimit && <div className="form-error mt-1">{fieldErrors.reimbursementLimit}</div>}
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-textMuted">
              <input
                type="checkbox"
                checked={form.isActive ?? true}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Active
            </label>
          </div>

          <div className="mt-6">
            <div className="form-section-title">PO Items</div>
            <div className="grid grid-cols-6 gap-2 mt-3">
              <div className="col-span-2">
                <label className="text-sm text-textMuted">Service</label>
                <select
                  className="input mt-2"
                  disabled={metadataOnly}
                  value={item.serviceId}
                  onChange={(e) => {
                    const service = services.find((s) => s.id === e.target.value);
                    setItem({
                      ...item,
                      serviceId: e.target.value,
                      hsnSac: service?.hsnSac || "",
                      gstRate: Number(service?.defaultGst || 0),
                      description: service?.name || item.description,
                    });
                  }}
                >
                  <option value="">Select Service</option>
                  {services.filter((s) => s.isActive).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-sm text-textMuted">Item Description</label>
                <input className="input mt-2" disabled={metadataOnly} value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
              </div>
              <div>
                <label className="text-sm text-textMuted">Quantity</label>
                <input className="input mt-2" disabled={metadataOnly} type="number" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-sm text-textMuted">Unit Price</label>
                <input className="input mt-2" disabled={metadataOnly} type="number" value={item.unitPrice} onChange={(e) => setItem({ ...item, unitPrice: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-sm text-textMuted">HSN/SAC</label>
                <input className="input mt-2" disabled={metadataOnly} value={item.hsnSac} onChange={(e) => setItem({ ...item, hsnSac: e.target.value })} />
              </div>
              <div>
                <label className="text-sm text-textMuted">GST %</label>
                <input className="input mt-2" disabled={metadataOnly} type="number" value={item.gstRate} onChange={(e) => setItem({ ...item, gstRate: Number(e.target.value) })} />
              </div>
              <div className="flex items-end">
                <button className="btn w-full" disabled={metadataOnly} onClick={addItem} type="button">Add</button>
              </div>
            </div>
            <ul className="mt-2 space-y-2 text-sm text-textMuted">
              {(form.items || []).map((i: any, idx: number) => (
                <li key={idx} className="flex items-center justify-between gap-3 rounded-md border border-border bg-white px-3 py-2">
                  <span>
                    {i.description} - {i.quantity} x {formatCurrency(i.unitPrice || 0)} = {formatCurrency(i.total || 0)}
                  </span>
                  <button
                    className="btn-ghost"
                    type="button"
                    disabled={metadataOnly}
                    onClick={() => removeItem(idx)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 flex gap-3">
            <button className="btn-icon" onClick={onSave} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Update PO"}</span>
            </button>
            <button className="btn-ghost" type="button" onClick={() => { window.location.href = `/purchase-orders/${poId}`; }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
