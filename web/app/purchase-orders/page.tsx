"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, ClipboardList, CalendarDays, Users as UsersIcon, BadgeCheck, Edit2, Trash2, FileText, RotateCcw, Clock, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { formatCurrency } from "../../lib/formatCurrency";
import { IconButton } from "../../components/ui/IconButton";

  const renderPOIndicators = (po: any) => {
    if (po.isAmended) {
      return <span className="badge badge-warning">Amended</span>;
    }
    return <span className="badge badge-dark">Original</span>;
  };

const getServiceIcon = (service?: any, fallbackText?: string) => {
  const text = `${service?.name || ""} ${service?.code || ""} ${service?.description || ""} ${fallbackText || ""}`.toLowerCase();
  if (text.includes("travel") || text.includes("flight") || text.includes("air")) return Plane;
  if (text.includes("laptop") || text.includes("desktop") || text.includes("computer") || text.includes("it")) return Laptop;
  if (text.includes("construction") || text.includes("building") || text.includes("civil")) return Building2;
  if (text.includes("engineering") || text.includes("engineer") || text.includes("maintenance") || text.includes("repair")) return Wrench;
  if (text.includes("consult") || text.includes("professional") || text.includes("advisory")) return Briefcase;
  if (text.includes("software") || text.includes("development") || text.includes("code")) return Code2;
  if (text.includes("transport") || text.includes("logistics") || text.includes("delivery") || text.includes("truck")) return Truck;
  return Package;
};

export default function PurchaseOrdersPage() {
  const [pos, setPos] = useState<any[]>([]);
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
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [metadataOnly, setMetadataOnly] = useState(false);
  const [showAmendmentModal, setShowAmendmentModal] = useState(false);
  const [amendTarget, setAmendTarget] = useState<any>(null);
  const [amendmentStartDate, setAmendmentStartDate] = useState("");
  const [newAmount, setNewAmount] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [amendLoading, setAmendLoading] = useState(false);
  const [amendError, setAmendError] = useState<string | null>(null);
  const toast = useToast();

  const formatDate = (value?: string) => {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("en-GB");
  };
  const canAmendPO = (po: any) =>
    ["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status) &&
    po?.projectStatus !== "CANCELLED" &&
    !po?.supersededByPoId;
  const canCreateInvoice = (po: any) =>
    ["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status) &&
    po?.projectStatus !== "CANCELLED";

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/purchase-orders");
    setPos(data);
    const emp = await apiFetch<any[]>("/employees");
    setEmployees(emp);
    const acc = await apiFetch<any[]>("/accounts");
    setAccounts(acc);
    const svc = await apiFetch<any[]>("/services");
    setServices(svc);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const selectedService = services.find((s) => s.id === item.serviceId);
  const SelectedServiceIcon = getServiceIcon(selectedService, item.description);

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

  async function onCreate(close: () => void) {
    setMessage(null);
    setFieldErrors({});
    try {
      if (!metadataOnly && (!form.employeeIds || form.employeeIds.length === 0)) {
        toast.push("Please select at least one employee.", "error");
        return;
      }
      setSaving(true);
      const normalizedProjectName = form.projectName || (form.poTitles || [])[0] || "";
      if (editingId) {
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
      await apiFetch(`/purchase-orders/${editingId}`, { method: "PUT", body: JSON.stringify(payload) });
      toast.push("Purchase order updated.", "success");
      } else {
      await apiFetch("/purchase-orders", { method: "POST", body: JSON.stringify({ ...form, projectName: normalizedProjectName }) });
      toast.push("Purchase order created.", "success");
      }
      setForm({
        items: [],
        employeeIds: [],
        serviceType: "SERVICES",
        billingType: "ONE_TIME",
        projectStatus: "ACTIVE",
        projectName: "",
        poTitles: [],
      });
      setEditingId(null);
      setMetadataOnly(false);
      await load();
      close();
      setPanelOpen(false);
    } catch (err: any) {
      if (err?.status === 400 && Array.isArray(err.errors)) {
        const next: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          if (e?.field && !next[e.field]) next[e.field] = e.message;
        });
        setFieldErrors(next);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create PO.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this purchase order?")) return;
    try {
      await apiFetch(`/purchase-orders/${id}`, { method: "DELETE" });
      toast.push("Purchase order deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete PO.", "error");
    }
  }

  async function submitAmendment() {
    setAmendError(null);
    if (!amendTarget) return;
    const today = new Date();
    const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const start = new Date(amendmentStartDate);
    if (!amendmentStartDate || Number.isNaN(start.getTime())) {
      setAmendError("Amendment start date is required.");
      return;
    }
    const startDateOnly = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    if (startDateOnly < todayDate) {
      setAmendError("Amendment start date cannot be in the past.");
      return;
    }
    if (newAmount === "" || Number(newAmount) <= 0) {
      setAmendError("New approved amount must be greater than 0.");
      return;
    }
    if (!reason.trim()) {
      setAmendError("Reason is required.");
      return;
    }
    try {
      setAmendLoading(true);
      const result = await apiFetch<any>(`/purchase-orders/${amendTarget.id}/amend`, {
        method: "POST",
        body: JSON.stringify({
          amendmentStartDate,
          newApprovedAmount: Number(newAmount),
          reason: reason.trim(),
        }),
      });
      const newPoId = result?.amended?.id;
      if (newPoId) {
        setShowAmendmentModal(false);
        setAmendTarget(null);
        window.location.href = `/purchase-orders/${newPoId}`;
        return;
      }
      setAmendError("Amendment created, but new PO could not be opened.");
    } catch (err: any) {
      setAmendError(err.message || "Failed to create amendment.");
    } finally {
      setAmendLoading(false);
    }
  }

  function startEdit(po: any) {
    if (po.supersededByPoId) {
      toast.push("Superseded POs cannot be edited.", "error");
      return;
    }
    setEditingId(po.id);
    setPanelOpen(true);
    setFieldErrors({});
    setMetadataOnly(Boolean(po.immutableAt) || po.status !== "ORIGINAL");
    setForm({
      poNumber: po.poNumber,
      projectName: po.projectName || "",
      poTitles: po.projectName ? [po.projectName] : [],
      projectStatus: po.projectStatus || "ACTIVE",
      accountId: po.accountId,
      employeeIds: (po.employees || []).map((pe: any) => pe.employeeId),
      poDate: po.poDate?.slice(0, 10),
      validFrom: po.validFrom?.slice(0, 10),
      validTo: po.validTo?.slice(0, 10),
      totalAmount: Number(po.totalAmount || 0),
      status: po.status,
      serviceType: po.serviceType || "SERVICES",
      billingType: po.billingType || "ONE_TIME",
      reimbursementLimit: po.reimbursementLimit ?? "",
      isActive: po.isActive,
      items: (po.items || []).map((i: any) => ({
        serviceId: i.serviceId,
        description: i.description,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        total: Number(i.total),
        hsnSac: i.hsnSac,
        gstRate: Number(i.gstRate),
      })),
    });
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <ExpandableCreatePanel title="Purchase Orders" open={panelOpen} onOpenChange={setPanelOpen}>
          {(close) => (
            <>
              <div className="form-section-title">Create Purchase Order</div>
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
                              ×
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
                    {item.serviceId && (
                      <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-border bg-white px-3 py-1 text-xs text-textMuted">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[color:var(--accent)] text-textPrimary">
                          <SelectedServiceIcon className="h-3.5 w-3.5" />
                        </span>
                        <span>{selectedService?.name || item.description || "Service"}</span>
                      </div>
                    )}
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
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[color:var(--accent)] text-textPrimary">
                          {(() => {
                            const service = services.find((s) => s.id === i.serviceId);
                            const Icon = getServiceIcon(service, i.description);
                            return <Icon className="h-4 w-4" />;
                          })()}
                        </span>
                        <span>
                          {i.description} - {i.quantity} x {formatCurrency(i.unitPrice || 0)} = {formatCurrency(i.total || 0)}
                        </span>
                      </div>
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
              {message && <div className="form-error mt-2">{message}</div>}
              <div className="mt-4 flex gap-3">
                <button className="btn-icon" onClick={() => onCreate(close)} disabled={saving}>
                  {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
                  <span>{saving ? "Saving..." : editingId ? "Update PO" : "Create PO"}</span>
                </button>
                <button className="btn-ghost" type="button" onClick={() => { close(); setPanelOpen(false); setEditingId(null); setMetadataOnly(false); }}>Cancel</button>
              </div>
            </>
          )}
        </ExpandableCreatePanel>

        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title">PO List</h2>
            <SearchInput className="max-w-sm" placeholder="Search POs..." value={search} onChange={setSearch} />
            {loading && <LoadingSpinner />}
          </div>
          <DataTable
            columns={[
              {
                key: "poNumber",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" />
                    PO Number
                  </span>
                ),
                render: (po) => (
                  <div className="cell-stack">
                      <button
                        className="text-red-700 font-bold no-underline text-left hover:text-red-800"
                        type="button"
                        onClick={() => { window.location.href = `/purchase-orders/${po.id}`; }}
                      >
                      {highlight(po.poNumber, search)}
                    </button>
                    <span className="cell-subtle">{po.account?.companyName || "-"}</span>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(po.items || []).length === 0 ? (
                          <span className="text-[11px] text-textMuted">No services</span>
                        ) : (
                          Array.from(
                            new Map(
                              (po.items || []).map((item: any) => {
                                const label = item?.service?.name || item?.description || "Service";
                                const Icon = getServiceIcon(item?.service, label);
                                return [label, { label, Icon }];
                              })
                            ).values()
                          ).map((svc: any) => (
                            <span key={svc.label} className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] text-textMuted">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--accent)] text-textPrimary">
                                <svc.Icon className="h-3 w-3" />
                              </span>
                              <span>{svc.label}</span>
                            </span>
                          ))
                        )}
                        {po.hasTravelAdvance && (
                          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-2.5 py-1 text-[11px] text-textMuted">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black text-white">
                              A
                            </span>
                            <span>Advance</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ),
                className: "align-top",
              },
              {
                key: "flags",
                header: "Flags",
                render: (po) => renderPOIndicators(po),
                className: "align-top",
              },
              {
                key: "employee",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <UsersIcon className="h-4 w-4" />
                    Employees
                  </span>
                ),
                render: (po) => (
                  <div className="space-y-0.5">
                    {(po.employees || []).length === 0 ? (
                      <div className="text-xs text-textMuted">-</div>
                    ) : (
                      (po.employees || []).map((pe: any) => (
                        <button
                          key={pe.employeeId}
                          className="text-xs leading-tight text-primary underline text-left"
                          type="button"
                          onClick={() => { window.location.href = `/employees/${pe.employeeId}`; }}
                        >
                          {highlight(pe.employee?.name || "-", search)}
                        </button>
                      ))
                    )}
                    <div className="text-[11px] text-textMuted">{(po.employees || []).length} selected</div>
                  </div>
                ),
                className: "align-top",
              },
              {
                key: "date",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    PO Date
                  </span>
                ),
                render: (po) => (
                  <div className="cell-stack">
                    <span className="cell-title">{po.poDate?.slice(0, 10) || "-"}</span>
                  </div>
                ),
                className: "align-top",
              },
              {
                key: "servicePeriod",
                header: "Service Period",
                render: (po) => (
                  <div className="cell-stack">
                    <span className="cell-title">
                      {formatDate(po.validFrom)} – {formatDate(po.validTo)}
                    </span>
                  </div>
                ),
                className: "align-top",
              },
              {
                key: "amounts",
                header: <span className="amount-cell block w-full">PO Amount</span>,
                render: (po) => (
                  <div className="text-sm amount-cell">
                    <div>{formatCurrency(po.poAmount || 0)}</div>
                    <div className="text-xs text-textMuted">Invoiced: {formatCurrency(po.invoicedAmount || 0)}</div>
                  </div>
                ),
                className: "amount-cell align-top",
              },
              {
                key: "balance",
                header: <span className="amount-cell block w-full">Balance Due</span>,
                render: (po) => (
                  <div className="cell-stack amount-cell">
                    <span className="cell-title">{formatCurrency(po.balanceAmount || 0)}</span>
                    <span className="cell-subtle">Invoiced: {formatCurrency(po.invoicedAmount || 0)}</span>
                  </div>
                ),
                className: "amount-cell align-top",
              },
              {
                key: "status",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <BadgeCheck className="h-4 w-4" />
                    Project Status
                  </span>
                ),
                render: (po) => {
                  const status = po.projectStatus || "ACTIVE";
                  const cls =
                    status === "CANCELLED"
                      ? "badge badge-danger"
                      : status === "COMPLETED"
                      ? "badge badge-muted"
                      : "badge badge-success";
                  return <span className={cls}>{status}</span>;
                },
                className: "align-top",
              },
              {
                key: "actions",
                header: "Actions",
                render: (po) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<RotateCcw className="h-4 w-4" />}
                      tooltip="Create Amendment"
                      onClick={() => {
                        if (po.projectStatus === "CANCELLED") {
                          toast.push("Project is cancelled.", "error");
                          return;
                        }
                        if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status)) {
                          toast.push("Only ORIGINAL or AMENDED_ACTIVE POs can be amended.", "error");
                          return;
                        }
                        if (po.supersededByPoId) {
                          toast.push("This PO is superseded. Amend the latest PO.", "error");
                          return;
                        }
                        setAmendTarget(po);
                        setAmendmentStartDate("");
                        setNewAmount("");
                        setReason("");
                        setAmendError(null);
                        setShowAmendmentModal(true);
                      }}
                      ariaLabel="Create Amendment"
                    />
                    <IconButton
                      icon={<FileText className="h-4 w-4" />}
                      tooltip="Create Invoice"
                      onClick={() => {
                        if (po.projectStatus === "CANCELLED") {
                          toast.push("Project is cancelled.", "error");
                          return;
                        }
                        if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(po?.status)) {
                          toast.push("Only ORIGINAL or AMENDED_ACTIVE POs can be invoiced.", "error");
                          return;
                        }
                        window.location.href = `/invoices?poId=${po.id}`;
                      }}
                      ariaLabel="Create Invoice"
                    />
                    <IconButton
                      icon={<Clock className="h-4 w-4" />}
                      tooltip="History"
                      onClick={() => {
                        window.location.href = `/purchase-orders/${po.id}/history`;
                      }}
                      ariaLabel="History"
                    />
                    <IconButton
                      icon={<Edit2 className="h-4 w-4" />}
                      tooltip={po.supersededByPoId ? "Superseded POs cannot be edited" : "Edit PO"}
                      onClick={() => { window.location.href = `/purchase-orders/${po.id}/edit`; }}
                      disabled={Boolean(po.supersededByPoId)}
                      ariaLabel="Edit PO"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip="Delete PO"
                      onClick={() => {
                        if ((po.invoices || []).length > 0) {
                          toast.push("Cannot delete PO because invoices are generated. Delete invoices first.", "error");
                          return;
                        }
                        if (po.parentPoId || po.supersededByPoId) {
                          toast.push("Cannot delete amended/superseded PO.", "error");
                          return;
                        }
                        if (po.projectStatus === "CANCELLED") {
                          toast.push("Cancelled projects cannot be deleted.", "error");
                          return;
                        }
                        onDelete(po.id);
                      }}
                      ariaLabel="Delete PO"
                    />
                  </div>
                ),
                className: "align-top",
              },
            ]}
            data={pos.filter((po) => {
              if (po.supersededByPoId) return false;
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [
                po.poNumber,
                po.account?.companyName || "",
                (po.employees || []).map((pe: any) => pe.employee?.name).join(" "),
              ].some((v: string) => v.toLowerCase().includes(q));
            })}
          />
        </div>
      </div>
      {showAmendmentModal && amendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <div className="text-lg font-semibold">Create Amendment</div>
            <div className="mt-2 text-sm text-textMuted">
              {amendTarget.poNumber} - {amendTarget.account?.companyName || "-"}
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="text-sm text-textMuted">Amendment Start Date</label>
                <input
                  className="input mt-2"
                  type="date"
                  value={amendmentStartDate}
                  onChange={(e) => setAmendmentStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm text-textMuted">New Approved Amount</label>
                <input
                  className="input mt-2"
                  type="number"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value === "" ? "" : Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-sm text-textMuted">Reason</label>
                <textarea
                  className="input mt-2 h-24"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              {amendError && <div className="form-error">{amendError}</div>}
            </div>
            <div className="mt-6 flex gap-3">
              <button className="btn-icon" type="button" onClick={submitAmendment} disabled={amendLoading}>
                {amendLoading ? <div className="spinner" /> : null}
                <span>{amendLoading ? "Submitting..." : "Submit Amendment"}</span>
              </button>
              <button
                className="btn-ghost"
                type="button"
                onClick={() => {
                  setShowAmendmentModal(false);
                  setAmendTarget(null);
                  setAmendError(null);
                }}
                disabled={amendLoading}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

