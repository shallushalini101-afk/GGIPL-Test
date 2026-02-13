"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { PageShell } from "../../../components/PageShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency } from "../../../lib/formatCurrency";
import { Edit2, Eye } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";

export default function EmployeeDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [employee, setEmployee] = useState<any>(null);
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showEdit, setShowEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<any>({});
  const toast = useToast();

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [data, poData] = await Promise.all([
        apiFetch<any>(`/employees/${id}`),
        apiFetch<any[]>("/purchase-orders"),
      ]);
      setEmployee(data);
      setForm({
        name: data.name,
        contact: data.contact,
        address: data.address || "",
        email: data.email || "",
        bankName: data.bankName || "",
        ifscCode: data.ifscCode || "",
        accountNumber: data.accountNumber || "",
        branchName: data.branchName || "",
        aadharNumber: data.aadharNumber || "",
        panNumber: data.panNumber || "",
        pfAccountNumber: data.pfAccountNumber || "",
        uanNumber: data.uanNumber || "",
        esiNumber: data.esiNumber || "",
        isActive: data.isActive,
      });
      setPos(poData || []);
    } catch (err: any) {
      setLoadError(err.message || "Failed to load employee details.");
      toast.push(err.message || "Failed to load employee details.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  const assignments = useMemo(() => {
    if (!employee) return [];
    return (pos || []).filter((po) =>
      (po.employees || []).some((pe: any) => pe.employeeId === employee.id)
    );
  }, [pos, employee]);

  async function onSave() {
    try {
      setSaving(true);
      const updated = await apiFetch(`/employees/${id}`, { method: "PUT", body: JSON.stringify(form) });
      setEmployee(updated);
      toast.push("Employee updated.", "success");
      setShowEdit(false);
    } catch (err: any) {
      toast.push(err.message || "Failed to update employee.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading || (!employee && !loadError)) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }
  if (loadError && !employee) {
    return (
      <AppShell>
        <PageShell title="Error">
          <div className="section-card space-y-2">
            <div className="form-error">{loadError}</div>
            <button className="btn-ghost" type="button" onClick={() => load()}>
              Retry
            </button>
          </div>
        </PageShell>
      </AppShell>
    );
  }

  const initials = (employee.name || "E").slice(0, 1).toUpperCase();

  const PageShellActions = (
    <button
      className="btn-edit"
      type="button"
      onClick={() => setShowEdit(true)}
    >
      <Edit2 className="h-4 w-4" />
      <span>Edit Profile</span>
    </button>
  );

  return (
    <AppShell>
      <PageShell
        title={employee.name}
        actions={PageShellActions}
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <div className="section-card">
              <div className="flex flex-col items-center text-center p-2">
                <div className="h-20 w-20 rounded-full bg-gray-900 text-white flex items-center justify-center text-2xl font-bold shadow-lg">
                  {initials}
                </div>
                <div className="mt-4">
                  <h3 className="text-lg font-bold text-gray-900">{employee.name}</h3>
                  <div className="flex items-center justify-center gap-2 mt-2">
                    <span className={`badge ${employee.isActive ? "badge-success" : "badge-muted"}`}>
                      {employee.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="section-card space-y-3">
              <div className="text-sm font-semibold border-b border-border pb-2 mb-2">Contact Details</div>
              <div className="grid grid-cols-1 gap-2 text-sm">
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Phone</div>
                  <div>{employee.contact || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Email</div>
                  <div>{employee.email || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Address</div>
                  <div className="break-words">{employee.address || "-"}</div>
                </div>
              </div>
            </div>

            <div className="section-card space-y-3">
              <div className="text-sm font-semibold border-b border-border pb-2 mb-2">Bank Details</div>
              <div className="grid grid-cols-1 gap-2 text-sm">
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Bank</div>
                  <div>{employee.bankName || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">A/C No</div>
                  <div className="font-mono text-xs sm:text-sm">{employee.accountNumber || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">IFSC</div>
                  <div className="font-mono text-xs sm:text-sm">{employee.ifscCode || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Branch</div>
                  <div>{employee.branchName || "-"}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="section-card lg:col-span-2">
            <div className="section-header">
              <h1 className="section-title">Project Assignments</h1>
              <div className="text-xs text-textMuted uppercase tracking-widest">Active & Past Purchase Orders</div>
            </div>
            {assignments.length === 0 ? (
              <div className="mt-6 text-center py-12 bg-gray-50/50 rounded-lg border border-dashed border-border">
                <div className="text-sm text-textMuted">No purchase orders assigned to this employee.</div>
              </div>
            ) : (
              <div className="table-responsive mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-32">PO Number</th>
                      <th>Company / Account</th>
                      <th className="w-48">Validity Period</th>
                      <th className="w-24">Status</th>
                      <th className="w-10 text-right" />
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((po: any) => (
                      <tr key={po.id}>
                        <td className="font-bold text-textPrimary">{po.poNumber}</td>
                        <td>
                          <div className="font-medium text-textPrimary">{po.account?.companyName || "-"}</div>
                          <div className="text-[10px] text-textMuted uppercase">{po.serviceType || "Service"}</div>
                        </td>
                        <td className="text-xs">
                          {formatDate(po.validFrom)} &ndash; {formatDate(po.validTo)}
                        </td>
                        <td>
                          <span className={`badge ${po.projectStatus === "CANCELLED"
                            ? "badge-danger"
                            : po.projectStatus === "COMPLETED"
                              ? "badge-muted"
                              : "badge-success"
                            }`}>{po.projectStatus || "ACTIVE"}</span>
                        </td>
                        <td className="text-right">
                          <IconButton
                            icon={<Eye className="h-4 w-4" />}
                            tooltip="View PO"
                            onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
                            ariaLabel="View PO"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {showEdit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setShowEdit(false)}
          >
            <div
              className="w-full max-w-3xl rounded-lg bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="text-lg font-semibold">Edit Profile</div>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => setShowEdit(false)}
                  disabled={saving}
                >
                  Close
                </button>
              </div>
              <div className="space-y-4">
                <div className="form-grid">
                  <div>
                    <label className="text-sm text-textMuted">Employee Name</label>
                    <input className="input mt-2" placeholder="e.g., Arjun Nair" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Contact Number</label>
                    <input className="input mt-2" placeholder="e.g., 9876543210" value={form.contact || ""} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <label className="text-sm text-textMuted">Address</label>
                    <input className="input mt-2" placeholder="e.g., 12 MG Road, Bengaluru" value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Email</label>
                    <input className="input mt-2" placeholder="e.g., arjun@company.com" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Bank Name</label>
                    <input className="input mt-2" placeholder="e.g., HDFC Bank" value={form.bankName || ""} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">IFSC Code</label>
                    <input className="input mt-2" placeholder="e.g., HDFC0001234" value={form.ifscCode || ""} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Account Number</label>
                    <input className="input mt-2" placeholder="e.g., 12345678901" value={form.accountNumber || ""} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Branch Name</label>
                    <input className="input mt-2" placeholder="e.g., MG Road" value={form.branchName || ""} onChange={(e) => setForm({ ...form, branchName: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Status</label>
                    <select
                      className="input mt-2"
                      value={String(form.isActive ?? true)}
                      onChange={(e) => setForm({ ...form, isActive: e.target.value === "true" })}
                    >
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button className="btn-icon" type="button" onClick={onSave} disabled={saving}>
                    {saving ? <div className="spinner" /> : null}
                    <span>{saving ? "Saving..." : "Save Profile"}</span>
                  </button>
                  <button className="btn-ghost" type="button" onClick={() => setShowEdit(false)} disabled={saving}>
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </PageShell>
    </AppShell>
  );
}
