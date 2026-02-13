"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { PageShell } from "../../../../components/PageShell";
import { apiFetch } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { Plus, Trash2 } from "lucide-react";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { IconButton } from "../../../../components/ui/IconButton";
import { SearchableSelect } from "../../../../components/ui/SearchableSelect";

export default function EditPurchaseOrderPage() {
  const router = useRouter();
  const params = useParams();
  const poId = params?.poId as string;
  const searchParams = useSearchParams();
  const isAmendmentMode = searchParams?.get("amend") === "1";
  const [employees, setEmployees] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [employeeOpen, setEmployeeOpen] = useState(false);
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
    billingType: "ONE_TIME",
    projectStatus: "ACTIVE",
    projectName: "",
    poTitles: [],
  });
  const [employeeSearch, setEmployeeSearch] = useState("");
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
    setMetadataOnly(false);
    setItemsLocked(false);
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
      reportingManager: data.reportingManager || "",

      remarks: data.remarks || "",
      isActive: data.isActive,
      items: (data.items || []).map((i: any) => ({
        serviceId: i.serviceId,
        description: i.description,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        total: Number(Number(i.quantity || 0) * Number(i.unitPrice || 0)),
        hsnSac: i.hsnSac,
        gstRate: 0,
        billingType: i.billingType || "MONTHLY_FEE",
      })),
    });
    setLoading(false);
  }

  useEffect(() => {
    if (poId) load();
  }, [poId]);

  function addItem() {
    setForm((prev: any) => ({
      ...prev,
      items: [...(prev.items || []), createEmptyItem()],
    }));
  }

  function removeItem(index: number) {
    setForm((prev: any) => ({
      ...prev,
      items: (prev.items || []).filter((_: any, idx: number) => idx !== index),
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

  async function onSave() {
    setFieldErrors({});
    try {
      if (!metadataOnly && (!form.employeeIds || form.employeeIds.length === 0)) {
        toast.push("Please select at least one employee.", "error");
        return;
      }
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
      if (isAmendmentMode) {
        if (!form.validFrom) {
          setFieldErrors((prev) => ({ ...prev, validFrom: "Start date is required." }));
          toast.push("Start date is required.", "error");
          return;
        }
        setSaving(true);
        const amendPayload = {
          ...payload,
          amendmentStartDate: form.validFrom,
          newApprovedAmount: itemsTotal,
        };
        const result = await apiFetch<any>(`/purchase-orders/${poId}/amend`, { method: "POST", body: JSON.stringify(amendPayload) });
        toast.push("Amended PO created.", "success");
        const newPoId = result?.amended?.id;
        router.push(`/purchase-orders/${newPoId || poId}`);
      } else {
        setSaving(true);
        await apiFetch(`/purchase-orders/${poId}`, { method: "PUT", body: JSON.stringify(payload) });
        toast.push("Purchase order updated.", "success");
        router.push(`/purchase-orders/${poId}`);
      }
    } catch (err: any) {
      if (err?.status === 400 && Array.isArray(err.errors)) {
        const next: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          if (e?.field) {
            next[e.field] = e.message;
          }
        });
        setFieldErrors(next);
        toast.push("Please fix the validation errors.", "error");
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
      <PageShell title={isAmendmentMode ? "Create Amendment" : "Edit Purchase Order"}>
        <div className="bg-white rounded-md border border-border p-4 sm:p-6 space-y-6">
          {metadataOnly && (
            <div className="text-sm text-textMuted bg-gray-50 p-2 rounded border border-gray-100">
              Only non-financial details can be edited after submission.
            </div>
          )}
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
              <div className="col-span-1 sm:col-span-2">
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
                <label className="text-sm text-textMuted">Reporting Manager (Optional)</label>
                <input
                  className="input mt-2"
                  value={form.reportingManager || ""}
                  placeholder="e.g., John Doe"
                  onChange={(e) => setForm({ ...form, reportingManager: e.target.value })}
                  disabled={metadataOnly}
                />
                {fieldErrors.reportingManager && <div className="form-error mt-1">{fieldErrors.reportingManager}</div>}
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
              <div className="col-span-1 sm:col-span-2">
                <label className="text-sm text-textMuted">Employees</label>
                <div className="mt-2 relative">
                  <button
                    className="input flex items-center justify-between"
                    type="button"
                    disabled={metadataOnly}
                    onClick={() => setEmployeeOpen((v) => !v)}
                  >
                    <span>
                      {(form.employeeIds || []).length > 0
                        ? `${(form.employeeIds || []).length} selected`
                        : "Select employees"}
                    </span>
                    <span className="text-textMuted">▾</span>
                  </button>
                  {employeeOpen && !metadataOnly && (
                    <div className="absolute left-0 right-0 mt-2 rounded-md border border-border bg-white p-2 max-h-48 overflow-y-auto shadow-md z-20">
                      <input
                        className="input mb-2 text-sm h-9"
                        placeholder="Search employees..."
                        value={employeeSearch}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEmployeeSearch(e.target.value)}
                      />
                      {employees
                        .filter((e) => (e.isActive || (form.employeeIds || []).includes(e.id)) && e.name.toLowerCase().includes(employeeSearch.toLowerCase()))
                        .map((e) => {
                          const checked = (form.employeeIds || []).includes(e.id);
                          return (
                            <label key={e.id} className="flex items-center gap-2 px-2 py-1 hover:bg-[color:var(--accent)] rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? (form.employeeIds || []).filter((id: string) => id !== e.id)
                                    : [...(form.employeeIds || []), e.id];
                                  setForm({ ...form, employeeIds: next });
                                }}
                              />
                              <span>{e.name}</span>
                            </label>
                          );
                        })}
                      {employees.filter((e) => (e.isActive || (form.employeeIds || []).includes(e.id)) && e.name.toLowerCase().includes(employeeSearch.toLowerCase())).length === 0 && (
                        <div className="text-sm text-textMuted p-2 text-center">No employees found</div>
                      )}
                    </div>
                  )}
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
                            ×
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
                <input
                  className="input mt-2"
                  type="date"
                  placeholder="e.g., 2026-02-11"
                  value={form.validFrom || ""}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                />
                {fieldErrors.validFrom && <div className="form-error mt-1">{fieldErrors.validFrom}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">End Date</label>
                <input className="input mt-2" type="date" placeholder="e.g., 2026-12-31" value={form.validTo || ""} onChange={(e) => setForm({ ...form, validTo: e.target.value })} />
                {fieldErrors.validTo && <div className="form-error mt-1">{fieldErrors.validTo}</div>}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="form-section-title">PO Items</div>
            <button className="btn mt-2" disabled={itemsLocked} onClick={addItem} type="button">
              <Plus className="h-4 w-4" />
              Add Item
            </button>

            <div className="table-wrap">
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
                      <td colSpan={7} className="text-center text-sm text-textMuted">No services added.</td>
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
                                description: i.description || service?.name || "",
                              });
                              setFieldErrors(prev => {
                                const next = { ...prev };
                                delete next[`items.${idx}.serviceId`];
                                delete next[`items.${idx}.hsnSac`];
                                return next;
                              });
                            }}
                            placeholder="Select Service"
                            disabled={itemsLocked}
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
                            disabled={itemsLocked}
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
                            disabled={itemsLocked}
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
                            disabled={itemsLocked}
                            onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="number"
                            placeholder="e.g., 2"
                            value={i.quantity || 0}
                            disabled={itemsLocked}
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
                            disabled={itemsLocked}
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

          <div className="space-y-4">
            <label className="text-sm text-textMuted">Remarks (optional)</label>
            <textarea className="input mt-2" rows={3} placeholder="e.g., Additional notes or special instructions" value={form.remarks || ""} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            {fieldErrors.remarks && <div className="form-error mt-1">{fieldErrors.remarks}</div>}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-border">
            <button className={`btn-action ${isAmendmentMode ? "btn-action-create" : "btn-action-save"} w-full sm:w-auto justify-center`} onClick={onSave} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Saving..." : (isAmendmentMode ? "Create Amendment" : "Update PO")}</span>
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

