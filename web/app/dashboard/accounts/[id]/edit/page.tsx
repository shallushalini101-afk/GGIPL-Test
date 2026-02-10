"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../../../components/AppShell";
import { apiFetch } from "../../../../../lib/api";
import { extractFieldErrors } from "../../../../../lib/validationErrors";
import { useToast } from "../../../../../components/ToastProvider";
import { INDIA_STATES } from "../../../../../lib/indiaStates";

export default function EditAccountPage() {
  const params = useParams();
  const id = params?.id as string;
  const [form, setForm] = useState<any>({ isActive: true, state: "Karnataka", stateCode: "29" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/accounts");
    const account = (data || []).find((a: any) => a.id === id);
    if (account) {
      setForm({ ...account });
    }
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  async function onSave() {
    setFieldErrors({});
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}Z[A-Z0-9]{1}$/;
    const phoneRegex = /^(\+91[- ]?)?[6-9][0-9]{9}$/;
    const nameRegex = /^[A-Za-z][A-Za-z .'-]*$/;
    if (!form.companyName || !form.pan || !form.gstNumber) {
      toast.push("Company Name, PAN, GST Number are required.", "error");
      return;
    }
    if (!panRegex.test(form.pan)) {
      toast.push("Invalid PAN format.", "error");
      return;
    }
    if (!gstRegex.test(form.gstNumber)) {
      toast.push("Invalid GSTIN format.", "error");
      return;
    }
    if (form.phoneNumber && !phoneRegex.test(form.phoneNumber)) {
      toast.push("Phone must be a valid Indian number.", "error");
      return;
    }
    if (form.contactPerson && !nameRegex.test(form.contactPerson)) {
      toast.push("Contact Person name is invalid.", "error");
      return;
    }
    try {
      setSaving(true);
      await apiFetch(`/accounts/${id}`, {
        method: "PUT",
        body: JSON.stringify(form),
      });
      toast.push("Account updated.", "success");
      window.location.href = "/dashboard/accounts";
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        toast.push(err.message || "Duplicate PAN/GSTIN.", "error");
        return;
      }
      toast.push(err.message || "Failed to save account.", "error");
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
          <div className="section-title">Edit Account</div>

          <div className="form-section-title-muted">Company Information</div>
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

          <div className="form-section-title-muted">Contact Information</div>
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

          <div className="form-section-title-muted">Address Details</div>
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

          <div className="form-section-title-muted">GST Jurisdiction Details</div>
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

          <div className="mt-4 flex gap-3">
            <button className="btn-save" onClick={onSave} disabled={saving}>
              {saving ? "Saving..." : "Update Account"}
            </button>
            <button className="btn-ghost" type="button" onClick={() => { window.location.href = "/dashboard/accounts"; }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

