"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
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
        <div className="section-card space-y-2">
          <div className="form-error">{loadError}</div>
          <button className="btn-ghost" type="button" onClick={() => load()}>
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const initials = (employee.name || "E").slice(0, 1).toUpperCase();

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <div className="section-card space-y-4">
              <div className="flex flex-col items-center text-center">
                <div className="h-20 w-20 rounded-full bg-[color:var(--accent)] text-textPrimary flex items-center justify-center text-2xl font-bold">
                  {initials}
                </div>
                <div className="mt-3 text-lg font-semibold">{employee.name}</div>
                <div className="flex items-center gap-2 mt-1">
                  <div className="text-xs text-textMuted">Employee</div>
                  <span className={`badge ${employee.isActive ? "badge-success" : "badge-muted"}`}>
                    {employee.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
              <button
                className="btn-icon w-full"
                type="button"
                onClick={() => setShowEdit(true)}
              >
                <Edit2 className="h-4 w-4" />
                <span>Edit Profile</span>
              </button>
            </div>

            <div className="section-card space-y-3">
              <div className="text-sm font-semibold">Contact Details</div>
              <div className="text-sm"><span className="text-textMuted">Phone:</span> {employee.contact || "-"}</div>
              <div className="text-sm"><span className="text-textMuted">Email:</span> {employee.email || "-"}</div>
              <div className="text-sm"><span className="text-textMuted">Address:</span> {employee.address || "-"}</div>
            </div>

            <div className="section-card space-y-3">
              <div className="text-sm font-semibold">Bank Details</div>
              <div className="text-sm"><span className="text-textMuted">Bank:</span> {employee.bankName || "-"}</div>
              <div className="text-sm"><span className="text-textMuted">A/C No:</span> {employee.accountNumber || "-"}</div>
              <div className="text-sm"><span className="text-textMuted">IFSC:</span> {employee.ifscCode || "-"}</div>
              <div className="text-sm"><span className="text-textMuted">Branch:</span> {employee.branchName || "-"}</div>
            </div>
          </div>

          <div className="section-card lg:col-span-2 space-y-4">
            <div className="section-title">Assignments</div>
            {assignments.length === 0 ? (
              <div className="text-sm text-textMuted">No POs assigned.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>PO Number</th>
                      <th>Company</th>
                      <th>Period</th>
                      <th>Status</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((po: any) => (
                      <tr key={po.id}>
                        <td className="text-red-700 font-semibold">{po.poNumber}</td>
                        <td>{po.account?.companyName || "-"}</td>
                        <td>{formatDate(po.validFrom)} &rarr; {formatDate(po.validTo)}</td>
                        <td>
                          <span className={`badge ${po.projectStatus === "CANCELLED"
                            ? "badge-danger"
                            : po.projectStatus === "COMPLETED"
                              ? "badge-muted"
                              : "badge-success"
                            }`}>{po.projectStatus || "ACTIVE"}</span>
                        </td>
                        <td className="text-right">
                          <div className="table-actions justify-end">
                            <IconButton
                              icon={<Eye className="h-4 w-4" />}
                              tooltip="View PO"
                              onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
                              ariaLabel="View PO"
                              className="icon-button-eye"
                            />
                          </div>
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
              className="w-full max-w-3xl rounded-lg bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="text-lg font-semibold">Edit Profile</div>
                <button
                  className="inline-flex items-center gap-2 rounded-md px-3 py-2 bg-sky-600 text-white hover:bg-sky-700 transition duration-150"
                  type="button"
                  onClick={() => setShowEdit(false)}
                  disabled={saving}
                >
                  Close
                </button>
              </div>
              <div className="mt-4 space-y-4">
                <div className="form-grid">
                  <div>
                    <label className="text-sm text-textMuted">Employee Name</label>
                    <input className="input mt-2" placeholder="e.g., Arjun Nair" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm text-textMuted">Contact Number</label>
                    <input className="input mt-2" placeholder="e.g., 9876543210" value={form.contact || ""} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
                  </div>
                  <div className="col-span-2">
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
                <div className="flex gap-3">
                  <button className="btn-icon" type="button" onClick={onSave} disabled={saving}>
                    {saving ? <div className="spinner" /> : null}
                    <span>{saving ? "Saving..." : "Save Profile"}</span>
                  </button>
                  <button className="btn-black" type="button" onClick={() => setShowEdit(false)} disabled={saving}>
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
