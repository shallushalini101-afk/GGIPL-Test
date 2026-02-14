"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { employeeSchema } from "../../../../lib/validators";
import { useToast } from "../../../../components/ToastProvider";
import { Plus } from "lucide-react";

export default function EditEmployeePage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  const [form, setForm] = useState<any>({});
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const toFieldErrors = (issues: any[]) => {
    const next: Record<string, string> = {};
    for (const issue of issues) {
      const key = String(issue.path?.[0] ?? "root");
      if (!next[key]) next[key] = issue.message;
    }
    return next;
  };

  async function load() {
    setLoading(true);
    const employee = await apiFetch<any>(`/employees/${id}`);
    setForm({
      name: employee.name,
      contact: employee.contact?.[0] || "",
      address: employee.address || "",
      email: employee.email || "",
      bankName: employee.bankName || "",
      ifscCode: employee.ifscCode || "",
      accountNumber: employee.accountNumber || "",
      branchName: employee.branchName || "",
      aadharNumber: employee.aadharNumber || "",
      panNumber: employee.panNumber || "",
      pfAccountNumber: employee.pfAccountNumber || "",
      uanNumber: employee.uanNumber || "",
      esiNumber: employee.esiNumber || "",
      isActive: employee.isActive,
    });
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  async function onSave() {
    setMessage(null);
    setFieldErrors({});
    const parsed = employeeSchema.safeParse(form);
    if (!parsed.success) {
      setMessage("Invalid employee data");
      setFieldErrors(toFieldErrors(parsed.error.issues));
      toast.push("Please fill all required fields.", "error");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...parsed.data,
        contact: parsed.data.contact ? [parsed.data.contact.trim()] : []
      };
      await apiFetch(`/employees/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      toast.push("Employee updated successfully.", "success");
      router.push("/employees");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to update employee.", "error");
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
          <div className="section-title">Edit Employee</div>

          <div className="form-section-title">Employee Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Employee Name</label>
              <input className="input mt-2" placeholder="e.g., Arjun Nair" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Contact Number (optional)</label>
              <input className="input mt-2" placeholder="e.g., 9876543210" value={form.contact || ""} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
              {fieldErrors.contact && <div className="form-error mt-1">{fieldErrors.contact}</div>}
            </div>
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Address (optional)</label>
              <input className="input mt-2" placeholder="e.g., 12 MG Road, Bengaluru" value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              {fieldErrors.address && <div className="form-error mt-1">{fieldErrors.address}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Email (optional)</label>
              <input className="input mt-2" placeholder="e.g., arjun@company.com" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Country</label>
              <input className="input mt-2 opacity-50 cursor-not-allowed" value="India" readOnly />
            </div>
          </div>

          <div className="form-section-title">Bank Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Bank Name</label>
              <input className="input mt-2" placeholder="e.g., HDFC Bank" value={form.bankName || ""} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
              {fieldErrors.bankName && <div className="form-error mt-1">{fieldErrors.bankName}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">IFSC Code</label>
              <input className="input mt-2" placeholder="e.g., HDFC0001234" value={form.ifscCode || ""} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} />
              {fieldErrors.ifscCode && <div className="form-error mt-1">{fieldErrors.ifscCode}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Account Number</label>
              <input className="input mt-2" placeholder="e.g., 12345678901" value={form.accountNumber || ""} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
              {fieldErrors.accountNumber && <div className="form-error mt-1">{fieldErrors.accountNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Branch Name</label>
              <input className="input mt-2" placeholder="e.g., MG Road" value={form.branchName || ""} onChange={(e) => setForm({ ...form, branchName: e.target.value })} />
              {fieldErrors.branchName && <div className="form-error mt-1">{fieldErrors.branchName}</div>}
            </div>
          </div>

          <div className="form-section-title">Statutory Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Aadhar Number (optional)</label>
              <input className="input mt-2" placeholder="e.g., 123412341234" value={form.aadharNumber || ""} onChange={(e) => setForm({ ...form, aadharNumber: e.target.value })} />
              {fieldErrors.aadharNumber && <div className="form-error mt-1">{fieldErrors.aadharNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">PAN Number (optional)</label>
              <input className="input mt-2" placeholder="e.g., ABCDE1234F" value={form.panNumber || ""} onChange={(e) => setForm({ ...form, panNumber: e.target.value })} />
              {fieldErrors.panNumber && <div className="form-error mt-1">{fieldErrors.panNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">PF Account Number (optional)</label>
              <input className="input mt-2" placeholder="e.g., PF123456" value={form.pfAccountNumber || ""} onChange={(e) => setForm({ ...form, pfAccountNumber: e.target.value })} />
              {fieldErrors.pfAccountNumber && <div className="form-error mt-1">{fieldErrors.pfAccountNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">UAN Number (optional)</label>
              <input className="input mt-2" placeholder="e.g., 123456789012" value={form.uanNumber || ""} onChange={(e) => setForm({ ...form, uanNumber: e.target.value })} />
              {fieldErrors.uanNumber && <div className="form-error mt-1">{fieldErrors.uanNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">ESI Number (optional)</label>
              <input className="input mt-2" placeholder="e.g., ES123456" value={form.esiNumber || ""} onChange={(e) => setForm({ ...form, esiNumber: e.target.value })} />
              {fieldErrors.esiNumber && <div className="form-error mt-1">{fieldErrors.esiNumber}</div>}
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
          {message && <div className="form-error mt-2">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-icon" onClick={onSave} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Update Employee"}</span>
            </button>
            <button className="btn-black" type="button" onClick={() => { router.back(); }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
