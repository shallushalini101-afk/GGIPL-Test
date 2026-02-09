"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, ClipboardList, CalendarDays, Users as UsersIcon, BadgeCheck, Edit2, Trash2 } from "lucide-react";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";
import { formatCurrency } from "../../lib/formatCurrency";

export default function PurchaseOrdersPage() {
  const [pos, setPos] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ items: [], employeeIds: [], serviceType: "SERVICES", billingType: "ONE_TIME" });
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [metadataOnly, setMetadataOnly] = useState(false);
  const toast = useToast();

  const formatDate = (value?: string) => {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("en-GB");
  };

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

  function addItem() {
    const total = Number(item.quantity) * Number(item.unitPrice);
    setForm((prev: any) => ({
      ...prev,
      items: [...(prev.items || []), { ...item, total }],
    }));
    setItem({ serviceId: "", description: "", quantity: 1, unitPrice: 0, total: 0, hsnSac: "", gstRate: 0 });
  }

  async function onCreate(close: () => void) {
    setMessage(null);
    try {
      if (!metadataOnly && (!form.employeeIds || form.employeeIds.length === 0)) {
        toast.push("Please select at least one employee.", "error");
        return;
      }
      setSaving(true);
      if (editingId) {
        const payload = metadataOnly
          ? {
              poNumber: form.poNumber,
              poDate: form.poDate,
              startDate: form.startDate,
              endDate: form.endDate,
              isActive: form.isActive,
            }
          : form;
        await apiFetch(`/purchase-orders/${editingId}`, { method: "PUT", body: JSON.stringify(payload) });
        toast.push("Purchase order updated.", "success");
      } else {
        await apiFetch("/purchase-orders", { method: "POST", body: JSON.stringify(form) });
        toast.push("Purchase order created.", "success");
      }
      setForm({ items: [], employeeIds: [], serviceType: "SERVICES", billingType: "ONE_TIME" });
      setEditingId(null);
      setMetadataOnly(false);
      await load();
      close();
      setPanelOpen(false);
    } catch (err: any) {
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

  function startEdit(po: any) {
    setEditingId(po.id);
    setPanelOpen(true);
    setMetadataOnly(Boolean(po.immutableAt) || po.status !== "DRAFT");
    setForm({
      poNumber: po.poNumber,
      accountId: po.accountId,
      employeeIds: (po.employees || []).map((pe: any) => pe.employeeId),
      poDate: po.poDate?.slice(0, 10),
      startDate: po.startDate?.slice(0, 10),
      endDate: po.endDate?.slice(0, 10),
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
                </div>
                <div>
                  <label className="text-sm text-textMuted">Account</label>
                  <select className="input mt-2" disabled={metadataOnly} value={form.accountId || ""} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
                    <option value="">Select Account</option>
                    {accounts.filter((a) => a.isActive).map((a) => (
                      <option key={a.id} value={a.id}>{a.companyName}</option>
                    ))}
                  </select>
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
                </div>
                <div>
                  <label className="text-sm text-textMuted">PO Date</label>
                  <input className="input mt-2" type="date" value={form.poDate || ""} onChange={(e) => setForm({ ...form, poDate: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Start Date</label>
                  <input className="input mt-2" type="date" value={form.startDate || ""} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">End Date</label>
                  <input className="input mt-2" type="date" value={form.endDate || ""} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm text-textMuted">Status</label>
                  <select className="input mt-2" disabled={metadataOnly} value={form.status || "DRAFT"} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="DRAFT">DRAFT</option>
                    <option value="SUBMITTED">SUBMITTED</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm text-textMuted">Service Type</label>
                  <select className="input mt-2" disabled={metadataOnly} value={form.serviceType || "SERVICES"} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
                    <option value="GOODS">GOODS</option>
                    <option value="SERVICES">SERVICES</option>
                    <option value="TRAVEL">TRAVEL</option>
                  </select>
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
                <ul className="mt-2 text-sm text-textMuted">
                  {(form.items || []).map((i: any, idx: number) => (
                    <li key={idx}>{i.description} - {i.quantity} x {formatCurrency(i.unitPrice || 0)} = {formatCurrency(i.total || 0)}</li>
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
                      className="cell-title text-primary underline text-left"
                      type="button"
                      onClick={() => { window.location.href = `/purchase-orders/${po.id}`; }}
                    >
                      {highlight(po.poNumber, search)}
                    </button>
                    <span className="cell-subtle">{po.account?.companyName || "-"}</span>
                  </div>
                ),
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
                  <div className="cell-stack">
                    <span className="cell-title">
                      {highlight((po.employees || []).map((pe: any) => pe.employee?.name).join(", "), search)}
                    </span>
                    <span className="cell-subtle">{(po.employees || []).length} selected</span>
                  </div>
                ),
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
              },
              {
                key: "servicePeriod",
                header: "Service Period",
                render: (po) => (
                  <div className="cell-stack">
                    <span className="cell-title">
                      {formatDate(po.startDate)} – {formatDate(po.endDate)}
                    </span>
                  </div>
                ),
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
                className: "amount-cell",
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
                className: "amount-cell",
              },
              {
                key: "status",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <BadgeCheck className="h-4 w-4" />
                    Status
                  </span>
                ),
                render: (po) => (
                  <span className={`badge ${po.status === "CLOSED" ? "badge-muted" : "badge-success"}`}>
                    {po.status || "DRAFT"}
                  </span>
                ),
              },
              {
                key: "billingType",
                header: "Billing Type",
                render: (po) => (
                  <div className="cell-stack">
                    <span className="cell-title">{po.billingType || "-"}</span>
                    {po.billingType === "REIMBURSEMENT_LIMIT" && (
                      <span className="cell-subtle">Limit: {formatCurrency(po.reimbursementLimit || 0)}</span>
                    )}
                  </div>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (po) => (
                  <div className="flex gap-2">
                    <button className="btn-edit" type="button" onClick={() => startEdit(po)}>
                      <Edit2 className="h-4 w-4" />
                      Edit
                    </button>
                    <button
                      className="btn-delete"
                      type="button"
                      onClick={() => onDelete(po.id)}
                      disabled={po.status !== "DRAFT"}
                      title={po.status === "DRAFT" ? "" : "Submitted documents cannot be deleted. Cancel if required."}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </button>
                  </div>
                ),
              },
            ]}
            data={pos.filter((po) => {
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
    </AppShell>
  );
}
