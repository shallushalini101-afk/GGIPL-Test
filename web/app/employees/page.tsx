"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { employeeSchema } from "../../lib/validators";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, Edit2, Trash2, IdCard, Eye } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [form, setForm] = useState<any>({});
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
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
    const data = await apiFetch<any[]>("/employees");
    setEmployees(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(close: () => void) {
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
      if (editingId) {
        await apiFetch(`/employees/${editingId}`, { method: "PUT", body: JSON.stringify(parsed.data) });
        toast.push("Employee updated successfully.", "success");
      } else {
        await apiFetch("/employees", { method: "POST", body: JSON.stringify(parsed.data) });
        toast.push("Employee created successfully.", "success");
      }
      setForm({});
      setEditingId(null);
      await load();
      close();
      setPanelOpen(false);
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create employee.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    try {
      await apiFetch(`/employees/${id}`, { method: "DELETE" });
      toast.push("Employee deactivated.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete employee.", "error");
    }
  }

  function startEdit(employee: any) {
    setEditingId(employee.id);
    setPanelOpen(true);
    setFieldErrors({});
    setForm({
      employeeCode: employee.employeeCode,
      name: employee.name,
      department: employee.department,
      contact: employee.contact,
      address: employee.address || "",
      email: employee.email || "",
      bankName: employee.bankName || "",
      ifscCode: employee.ifscCode || "",
      accountNumber: employee.accountNumber || "",
      branchName: employee.branchName || "",
      dateOfBirth: employee.dateOfBirth ? employee.dateOfBirth.slice(0, 10) : "",
      aadharNumber: employee.aadharNumber || "",
      panNumber: employee.panNumber || "",
      pfAccountNumber: employee.pfAccountNumber || "",
      uanNumber: employee.uanNumber || "",
      esiNumber: employee.esiNumber || "",
      isActive: employee.isActive,
    });
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <ExpandableCreatePanel title="Employees" open={panelOpen} onOpenChange={setPanelOpen}>
          {(close) => (
            <>
              <div className="form-section-title">Employee Details</div>
              <div className="form-grid">
                <div>
                  <label className="text-sm text-textMuted">Employee Code</label>
                  <input className="input mt-2" value={form.employeeCode || ""} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
                  {fieldErrors.employeeCode && <div className="form-error mt-1">{fieldErrors.employeeCode}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Employee Name</label>
                  <input className="input mt-2" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Department</label>
                  <input className="input mt-2" value={form.department || ""} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                  {fieldErrors.department && <div className="form-error mt-1">{fieldErrors.department}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Contact Number</label>
                  <input className="input mt-2" value={form.contact || ""} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
                  {fieldErrors.contact && <div className="form-error mt-1">{fieldErrors.contact}</div>}
                </div>
                <div className="col-span-2">
                  <label className="text-sm text-textMuted">Address</label>
                  <input className="input mt-2" value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  {fieldErrors.address && <div className="form-error mt-1">{fieldErrors.address}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Email</label>
                  <input className="input mt-2" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
                </div>
              </div>

              <div className="form-section-title">Bank Details</div>
              <div className="form-grid">
                <div>
                  <label className="text-sm text-textMuted">Bank Name</label>
                  <input className="input mt-2" value={form.bankName || ""} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                  {fieldErrors.bankName && <div className="form-error mt-1">{fieldErrors.bankName}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">IFSC Code</label>
                  <input className="input mt-2" value={form.ifscCode || ""} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} />
                  {fieldErrors.ifscCode && <div className="form-error mt-1">{fieldErrors.ifscCode}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Account Number</label>
                  <input className="input mt-2" value={form.accountNumber || ""} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
                  {fieldErrors.accountNumber && <div className="form-error mt-1">{fieldErrors.accountNumber}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Branch Name</label>
                  <input className="input mt-2" value={form.branchName || ""} onChange={(e) => setForm({ ...form, branchName: e.target.value })} />
                  {fieldErrors.branchName && <div className="form-error mt-1">{fieldErrors.branchName}</div>}
                </div>
              </div>

              <div className="form-section-title">Statutory Details</div>
              <div className="form-grid">
                <div>
                  <label className="text-sm text-textMuted">Date of Birth</label>
                  <input className="input mt-2" type="date" value={form.dateOfBirth || ""} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
                  {fieldErrors.dateOfBirth && <div className="form-error mt-1">{fieldErrors.dateOfBirth}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">Aadhar Number</label>
                  <input className="input mt-2" value={form.aadharNumber || ""} onChange={(e) => setForm({ ...form, aadharNumber: e.target.value })} />
                  {fieldErrors.aadharNumber && <div className="form-error mt-1">{fieldErrors.aadharNumber}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">PAN Number</label>
                  <input className="input mt-2" value={form.panNumber || ""} onChange={(e) => setForm({ ...form, panNumber: e.target.value })} />
                  {fieldErrors.panNumber && <div className="form-error mt-1">{fieldErrors.panNumber}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">PF Account Number</label>
                  <input className="input mt-2" value={form.pfAccountNumber || ""} onChange={(e) => setForm({ ...form, pfAccountNumber: e.target.value })} />
                  {fieldErrors.pfAccountNumber && <div className="form-error mt-1">{fieldErrors.pfAccountNumber}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">UAN Number</label>
                  <input className="input mt-2" value={form.uanNumber || ""} onChange={(e) => setForm({ ...form, uanNumber: e.target.value })} />
                  {fieldErrors.uanNumber && <div className="form-error mt-1">{fieldErrors.uanNumber}</div>}
                </div>
                <div>
                  <label className="text-sm text-textMuted">ESI Number</label>
                  <input className="input mt-2" value={form.esiNumber || ""} onChange={(e) => setForm({ ...form, esiNumber: e.target.value })} />
                  {fieldErrors.esiNumber && <div className="form-error mt-1">{fieldErrors.esiNumber}</div>}
                </div>
                <label className="flex items-center gap-2 text-sm text-textMuted">
                  <input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                  Active
                </label>
              </div>
              {message && <div className="form-error mt-2">{message}</div>}
              <div className="mt-4 flex gap-3">
                <button className="btn-icon" onClick={() => onCreate(close)} disabled={saving}>
                  {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
                  <span>{saving ? "Saving..." : editingId ? "Update Employee" : "Create Employee"}</span>
                </button>
                <button className="btn-ghost" type="button" onClick={() => { close(); setPanelOpen(false); }}>Cancel</button>
              </div>
            </>
          )}
        </ExpandableCreatePanel>

        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <IdCard className="h-5 w-5" />
              Employee List
            </h2>
            <SearchInput className="max-w-sm" placeholder="Search employees..." value={search} onChange={setSearch} />
            {loading && <LoadingSpinner />}
          </div>
          <DataTable
            columns={[
              {
                key: "code",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <IdCard className="h-4 w-4" />
                    Code
                  </span>
                ),
                render: (e) => highlight(e.employeeCode, search),
              },
              { key: "name", header: "Name", render: (e) => highlight(e.name, search) },
              { key: "department", header: "Department", render: (e) => highlight(e.department, search) },
              { key: "contact", header: "Contact", render: (e) => highlight(e.contact, search) },
              { key: "status", header: "Status", render: (e) => (e.isActive ? "Active" : "Inactive") },
              {
                key: "actions",
                header: "Actions",
                render: (e) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Eye className="h-4 w-4" />}
                      tooltip="View Details"
                      onClick={() => (window.location.href = `/employees/${e.id}`)}
                      ariaLabel="View Details"
                    />
                    <IconButton
                      icon={<Edit2 className="h-4 w-4" />}
                      tooltip="Edit Employee"
                      onClick={() => startEdit(e)}
                      ariaLabel="Edit Employee"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip="Delete Employee"
                      onClick={() => onDelete(e.id)}
                      ariaLabel="Delete Employee"
                    />
                  </div>
                ),
              },
            ]}
            data={employees.filter((e) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [e.employeeCode, e.name, e.department, e.contact].some((v: string) =>
                v.toLowerCase().includes(q)
              );
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
