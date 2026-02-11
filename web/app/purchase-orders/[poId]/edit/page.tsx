"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { Plus, Trash2, X } from "lucide-react";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { IconButton } from "../../../../components/ui/IconButton";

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
    billingType: "MONTHLY_FEE",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [metadataOnly, setMetadataOnly] = useState(false);
  const [itemsLocked, setItemsLocked] = useState(false);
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
    setItemsLocked((data.invoices || []).some((inv: any) => inv.irnStatus === "IRN_GENERATED"));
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
        billingType: i.billingType || "MONTHLY_FEE",
      })),
    });
    setLoading(false);
  }

  useEffect(() => {
    if (poId) load();
  }, [poId]);

  function addItem() {
    const base = Number(item.quantity) * Number(item.unitPrice);
    const gst = (base * Number(item.gstRate || 0)) / 100;
    const total = Number((base + gst).toFixed(2));
    setForm((prev: any) => ({
      ...prev,
      items: [...(prev.items || []), { ...item, total }],
    }));
    setItem({
      serviceId: "",
      description: "",
      quantity: 1,
      unitPrice: 0,
      total: 0,
      hsnSac: "",
      gstRate: 0,
      billingType: "MONTHLY_FEE",
    });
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
      const itemsTotal = (form.items || []).reduce((sum: number, i: any) => sum + Number(i.total || 0), 0);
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
            ...(itemsLocked ? {} : { items: form.items, totalAmount: itemsTotal }),
          }
        : { ...form, projectName: normalizedProjectName, totalAmount: itemsTotal };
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
          <div className="form-section-title">Contract Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">PO Number</label>
              <input className="input mt-2" placeholder="e.g., PO-2026-001" value={form.poNumber || ""} onChange={(e) => setForm({ ...form, poNumber: e.target.value })} />
              {fieldErrors.poNumber && <div className="form-error mt-1">{fieldErrors.poNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">PO Date</label>
              <input className="input mt-2" type="date" placeholder="e.g., 2026-02-11" value={form.poDate || ""} onChange={(e) => setForm({ ...form, poDate: e.target.value })} />
              {fieldErrors.poDate && <div className="form-error mt-1">{fieldErrors.poDate}</div>}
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
            <div className="col-span-2">
              <label className="text-sm text-textMuted">PO Title / Project Name (optional)</label>
              <input
                className="input mt-2"
                value={form.projectName || ""}
                placeholder="e.g., Travel Support"
                onChange={(e) => setForm({ ...form, projectName: e.target.value, poTitles: e.target.value ? [e.target.value] : [] })}
                disabled={metadataOnly}
              />
              {fieldErrors.projectName && <div className="form-error mt-1">{fieldErrors.projectName}</div>}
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
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-textMuted hover:text-primary hover:bg-[color:var(--accent)]"
                            type="button"
                            disabled={metadataOnly}
                            aria-label="Remove employee"
                            onClick={() =>
                              setForm({
                                ...form,
                                employeeIds: (form.employeeIds || []).filter((eId: string) => eId !== id),
                              })
                            }
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                </div>
              )}
              {fieldErrors.employeeIds && <div className="form-error mt-2">{fieldErrors.employeeIds}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Start Date</label>
              <input className="input mt-2" type="date" placeholder="e.g., 2026-02-11" value={form.validFrom || ""} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} />
              {fieldErrors.validFrom && <div className="form-error mt-1">{fieldErrors.validFrom}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">End Date</label>
              <input className="input mt-2" type="date" placeholder="e.g., 2026-12-31" value={form.validTo || ""} onChange={(e) => setForm({ ...form, validTo: e.target.value })} />
              {fieldErrors.validTo && <div className="form-error mt-1">{fieldErrors.validTo}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Total Amount</label>
              <input
                className="input mt-2"
                type="number"
                disabled={metadataOnly}
                placeholder="e.g., 250000"
                value={form.totalAmount ?? ""}
                onChange={(e) => setForm({ ...form, totalAmount: Number(e.target.value) })}
              />
              {fieldErrors.totalAmount && <div className="form-error mt-1">{fieldErrors.totalAmount}</div>}
            </div>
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
                <label className="text-sm text-textMuted">Service Name</label>
                <select
                  className="input mt-2"
                  disabled={itemsLocked}
                  value={item.serviceId}
                  onChange={(e) => {
                    const service = services.find((s) => s.id === e.target.value);
                    setItem({
                      ...item,
                      serviceId: e.target.value,
                      hsnSac: service?.hsnSac || "",
                      gstRate: Number(service?.defaultGst || 0),
                      description: service?.name || "",
                    });
                  }}
                >
                  <option value="">Select Service</option>
                  {services.filter((s) => s.isActive).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm text-textMuted">Billing Type</label>
                <select
                  className="input mt-2"
                  disabled={itemsLocked}
                  value={item.billingType || "MONTHLY_FEE"}
                  onChange={(e) => setItem({ ...item, billingType: e.target.value })}
                >
                  <option value="ONE_TIME">One Time</option>
                  <option value="MONTHLY_FEE">Monthly Fee</option>
                  <option value="REIMBURSEMENT_LIMIT">Reimbursement Limit</option>
                </select>
              </div>
              <div>
                <label className="text-sm text-textMuted">Rate</label>
                <input className="input mt-2" disabled={itemsLocked} type="number" placeholder="e.g., 5000" value={item.unitPrice} onChange={(e) => setItem({ ...item, unitPrice: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-sm text-textMuted">Quantity</label>
                <input className="input mt-2" disabled={itemsLocked} type="number" placeholder="e.g., 2" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: Number(e.target.value) })} />
              </div>
              <div className="flex items-end">
                <button className="btn w-full" disabled={itemsLocked} onClick={addItem} type="button">Add Items</button>
              </div>
            </div>

            <div className="mt-4 table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="text-left">Service No</th>
                    <th className="text-left">Service Name</th>
                    <th className="text-left">Billing Type</th>
                    <th className="amount-cell text-right">Rate</th>
                    <th className="amount-cell text-right">Quantity</th>
                    <th className="amount-cell text-right">Total</th>
                    <th className="text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(form.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-sm text-textMuted">No services added.</td>
                    </tr>
                  ) : (
                    (form.items || []).map((i: any, idx: number) => {
                      const base = Number(i.quantity || 0) * Number(i.unitPrice || 0);
                      const gst = (base * Number(i.gstRate || 0)) / 100;
                      const total = Number((base + gst).toFixed(2));
                      return (
                        <tr key={idx}>
                          <td className="text-left">{idx + 1}</td>
                          <td>{i.description || "-"}</td>
                          <td>{i.billingType || "-"}</td>
                          <td className="amount-cell">{formatCurrency(i.unitPrice || 0)}</td>
                          <td className="amount-cell">{i.quantity || 0}</td>
                          <td className="amount-cell">{formatCurrency(total)}</td>
                          <td className="text-center">
                            <IconButton
                              icon={<Trash2 className="h-4 w-4" />}
                              tooltip="Delete"
                              onClick={() => removeItem(idx)}
                              ariaLabel="Delete"
                              disabled={itemsLocked}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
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

