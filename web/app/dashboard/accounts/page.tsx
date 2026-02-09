"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { DataTable } from "../../../components/DataTable";
import { useToast } from "../../../components/ToastProvider";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";
import { Edit2, Trash2, Building2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { ExpandableCreatePanel } from "../../../components/ExpandableCreatePanel";
import { INDIA_STATES } from "../../../lib/indiaStates";

type Account = {
  id: string;
  companyName: string;
  pan: string;
  gstNumber: string;
  isActive: boolean;
  email: string;
  phoneNumber: string;
  contactPerson?: string | null;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  gstJurisdiction: string;
  gstRange: string;
  gstDivision: string;
  gstCommissionerate: string;
};

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Partial<Account>>({ isActive: true, state: "Karnataka", stateCode: "29" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const toast = useToast();

  async function load() {
    const data = await apiFetch<Account[]>("/accounts");
    setAccounts(data);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((a) =>
      [a.companyName, a.gstNumber, a.pan].some((v) => v.toLowerCase().includes(q))
    );
  }, [accounts, search]);

  async function onSave() {
    setFieldErrors({});
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}Z[A-Z0-9]{1}$/;
    const phoneRegex = /^(\+91[- ]?)?[6-9][0-9]{9}$/;
    const nameRegex = /^[A-Za-z][A-Za-z .'-]*$/;
    if (!form.companyName || !form.pan || !form.gstNumber) {
      toast.push("Company Name, PAN, GST Number are required.", "error");
      return false;
    }
    if (!panRegex.test(form.pan)) {
      toast.push("Invalid PAN format.", "error");
      return false;
    }
    if (!gstRegex.test(form.gstNumber)) {
      toast.push("Invalid GSTIN format.", "error");
      return false;
    }
    if (form.phoneNumber && !phoneRegex.test(form.phoneNumber)) {
      toast.push("Phone must be a valid Indian number.", "error");
      return false;
    }
    if (form.contactPerson && !nameRegex.test(form.contactPerson)) {
      toast.push("Contact Person name is invalid.", "error");
      return false;
    }
    try {
      setSaving(true);
      if (editingId) {
        await apiFetch(`/accounts/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(form),
        });
        toast.push("Account updated.", "success");
      } else {
        await apiFetch("/accounts", {
          method: "POST",
          body: JSON.stringify(form),
        });
        toast.push("Account created.", "success");
      }
      setForm({ isActive: true, state: "Karnataka", stateCode: "29" });
      setEditingId(null);
      await load();
      setPanelOpen(false);
      return true;
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return false;
      }
      toast.push(err.message || "Failed to save account.", "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this account?")) return;
    try {
      await apiFetch(`/accounts/${id}`, { method: "DELETE" });
      toast.push("Account deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete account.", "error");
    }
  }

  function startEdit(account: Account) {
    setEditingId(account.id);
    setPanelOpen(true);
    setFieldErrors({});
    setForm({ ...account });
  }

  return (
    <AppShell>
      <ExpandableCreatePanel title="Accounts" open={panelOpen} onOpenChange={setPanelOpen}>
        {(close) => (
          <>
            <div className="form-section-title">Company Information</div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">Company Name</label>
                <input className="input mt-2" value={form.companyName || ""} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                {fieldErrors.companyName && <div className="form-error mt-1">{fieldErrors.companyName}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">PAN</label>
                <input className="input mt-2" value={form.pan || ""} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} />
                {fieldErrors.pan && <div className="form-error mt-1">{fieldErrors.pan}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GST Number</label>
                <input className="input mt-2" value={form.gstNumber || ""} onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })} />
                {fieldErrors.gstNumber && <div className="form-error mt-1">{fieldErrors.gstNumber}</div>}
              </div>
              <label className="flex items-center gap-2 text-sm text-textMuted">
                <input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Active
              </label>
            </div>

            <div className="form-section-title">Contact Information</div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">Email</label>
                <input className="input mt-2" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Phone Number</label>
                <input className="input mt-2" value={form.phoneNumber || ""} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
                {fieldErrors.phoneNumber && <div className="form-error mt-1">{fieldErrors.phoneNumber}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Contact Person (optional)</label>
                <input className="input mt-2" value={form.contactPerson || ""} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
                {fieldErrors.contactPerson && <div className="form-error mt-1">{fieldErrors.contactPerson}</div>}
              </div>
            </div>

            <div className="form-section-title">Address Details</div>
            <div className="form-grid">
              <div className="col-span-2">
                <label className="text-sm text-textMuted">Address</label>
                <input className="input mt-2" value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                {fieldErrors.address && <div className="form-error mt-1">{fieldErrors.address}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">City</label>
                <input className="input mt-2" value={form.city || ""} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                {fieldErrors.city && <div className="form-error mt-1">{fieldErrors.city}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">State</label>
                <select
                  className="input mt-2"
                  value={form.state || "Karnataka"}
                  onChange={(e) => {
                    const state = e.target.value;
                    const code = INDIA_STATES.find((s) => s.name === state)?.code || "";
                    setForm({ ...form, state, stateCode: code });
                  }}
                >
                  {INDIA_STATES.map((s) => (
                    <option key={s.code} value={s.name}>{s.name}</option>
                  ))}
                </select>
                {fieldErrors.state && <div className="form-error mt-1">{fieldErrors.state}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">State Code</label>
                <input className="input mt-2" value={form.stateCode || ""} readOnly />
                {fieldErrors.stateCode && <div className="form-error mt-1">{fieldErrors.stateCode}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Pincode</label>
                <input className="input mt-2" value={form.pincode || ""} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
                {fieldErrors.pincode && <div className="form-error mt-1">{fieldErrors.pincode}</div>}
              </div>
            </div>

            <div className="form-section-title">GST Jurisdiction Details</div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">GST Jurisdiction</label>
                <input className="input mt-2" value={form.gstJurisdiction || ""} onChange={(e) => setForm({ ...form, gstJurisdiction: e.target.value })} />
                {fieldErrors.gstJurisdiction && <div className="form-error mt-1">{fieldErrors.gstJurisdiction}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GST Range</label>
                <input className="input mt-2" value={form.gstRange || ""} onChange={(e) => setForm({ ...form, gstRange: e.target.value })} />
                {fieldErrors.gstRange && <div className="form-error mt-1">{fieldErrors.gstRange}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GST Division</label>
                <input className="input mt-2" value={form.gstDivision || ""} onChange={(e) => setForm({ ...form, gstDivision: e.target.value })} />
                {fieldErrors.gstDivision && <div className="form-error mt-1">{fieldErrors.gstDivision}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GST Commissionerate</label>
                <input className="input mt-2" value={form.gstCommissionerate || ""} onChange={(e) => setForm({ ...form, gstCommissionerate: e.target.value })} />
                {fieldErrors.gstCommissionerate && <div className="form-error mt-1">{fieldErrors.gstCommissionerate}</div>}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                className="btn-save"
                onClick={async () => {
                  const ok = await onSave();
                  if (ok) close();
                }}
                disabled={saving}
              >
                {saving ? "Saving..." : editingId ? "Update Account" : "Create Account"}
              </button>
              {editingId && (
                <button className="btn-ghost" type="button" onClick={() => { setEditingId(null); setForm({ isActive: true, state: "Karnataka", stateCode: "29" }); close(); setPanelOpen(false); }}>
                  Cancel
                </button>
              )}
            </div>
          </>
        )}
      </ExpandableCreatePanel>

      <div className="section-card space-y-4">
        <div className="section-header">
          <h2 className="section-title flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Account List
          </h2>
          <SearchInput className="max-w-sm" placeholder="Search accounts..." value={search} onChange={setSearch} />
        </div>
        <DataTable
          columns={[
            {
              key: "name",
              header: (
                <span className="inline-flex items-center gap-2">
                  <Building2 className="h-4 w-4" />
                  Company
                </span>
              ),
              render: (a) => highlight(a.companyName, search),
            },
            { key: "gst", header: "GSTIN", render: (a) => highlight(a.gstNumber, search) },
            { key: "pan", header: "PAN", render: (a) => highlight(a.pan, search) },
            { key: "status", header: "Status", render: (a) => (a.isActive ? "Active" : "Inactive") },
            {
              key: "actions",
              header: "Actions",
              render: (a) => (
                <div className="table-actions">
                  <IconButton
                    icon={<Edit2 className="h-4 w-4" />}
                    tooltip="Edit Account"
                    onClick={() => startEdit(a)}
                    ariaLabel="Edit Account"
                  />
                  <IconButton
                    icon={<Trash2 className="h-4 w-4" />}
                    tooltip="Delete Account"
                    onClick={() => onDelete(a.id)}
                    ariaLabel="Delete Account"
                  />
                </div>
              ),
            },
          ]}
          data={filtered}
        />
      </div>
    </AppShell>
  );
}
