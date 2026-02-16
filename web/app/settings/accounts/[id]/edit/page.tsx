"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../../components/AppShell";
import { apiFetch } from "../../../../../lib/api";
import { extractFieldErrors } from "../../../../../lib/validationErrors";
import { useToast } from "../../../../../components/ToastProvider";
import { GST_STATE_MAP, GST_STATE_CODES, getStateCode } from "../../../../../lib/indiaStates";

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export default function EditAccountPage() {
  const router = useRouter();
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
      // Convert phoneNumber array from DB to string for UI
      const phoneNumber = Array.isArray(account.phoneNumber) && account.phoneNumber.length > 0
        ? account.phoneNumber.join(", ")
        : "";
      setForm({ ...account, phoneNumber });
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
    const nextErrors: Record<string, string> = {};
    if (!form.companyName || String(form.companyName).trim().length === 0) {
      nextErrors.companyName = "Company Name is required.";
    }
    if (!form.pan || String(form.pan).trim().length === 0) {
      nextErrors.pan = "PAN is required.";
    } else if (!panRegex.test(form.pan)) {
      nextErrors.pan = "Invalid PAN format.";
    }
    if (!form.gstNumber || String(form.gstNumber).trim().length === 0) {
      nextErrors.gstNumber = "GST Number is required.";
    } else if (!gstRegex.test(form.gstNumber)) {
      nextErrors.gstNumber = "Invalid GSTIN format.";
    }
    const phoneList = parsePhoneList(form.phoneNumber);
    if (phoneList.length === 0) {
      nextErrors.phoneNumber = "Phone Number is required.";
    } else if (!phoneList.every((phone) => phoneRegex.test(phone))) {
      nextErrors.phoneNumber = "Each phone must be a valid Indian number.";
    }
    if (form.contactPerson && !nameRegex.test(form.contactPerson)) {
      nextErrors.contactPerson = "Contact Person name is invalid.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.push(Object.values(nextErrors)[0], "error");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        email: form.email && form.email.trim().length > 0 ? form.email : undefined,
        phoneNumber: phoneList,
        contactPerson: form.contactPerson && form.contactPerson.trim().length > 0 ? form.contactPerson : undefined,
      };
      await apiFetch(`/accounts/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      toast.push("Account saved successfully", "success");
      router.push("/settings/accounts");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        const messages: string[] = [];
        if (fe.pan) messages.push("PAN already exists. Use a different PAN.");
        if (fe.gstNumber) messages.push("GSTIN already exists. Use a different GSTIN.");
        toast.push(messages.join(" ") || err.message || "Duplicate PAN/GSTIN.", "error");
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
              <input className="input mt-2" placeholder="e.g., GGIPL Pvt Ltd" value={form.companyName || ""} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              {fieldErrors.companyName && <div className="form-error mt-1">{fieldErrors.companyName}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">PAN</label>
              <input className="input mt-2" placeholder="e.g., ABCDE1234F" value={form.pan || ""} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} />
              {fieldErrors.pan && <div className="form-error mt-1">{fieldErrors.pan}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Number</label>
              <input className="input mt-2" placeholder="e.g., 29ABCDE1234F1Z5" value={form.gstNumber || ""} onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })} />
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
              <label className="text-sm text-textMuted">Email (optional)</label>
              <input className="input mt-2" placeholder="e.g., accounts@company.com" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Phone Number</label>
              <input className="input mt-2" placeholder="e.g., 9876543210, 8765456765" value={form.phoneNumber || ""} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
              {fieldErrors.phoneNumber && <div className="form-error mt-1">{fieldErrors.phoneNumber}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Contact Person (optional)</label>
              <input className="input mt-2" placeholder="e.g., Rohit Mehta" value={form.contactPerson || ""} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
              {fieldErrors.contactPerson && <div className="form-error mt-1">{fieldErrors.contactPerson}</div>}
            </div>
          </div>

          <div className="form-section-title-muted">Address Details</div>
          <div className="form-grid">
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Address (optional)</label>
              <input className="input mt-2" placeholder="e.g., 12 MG Road, Bengaluru" value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              {fieldErrors.address && <div className="form-error mt-1">{fieldErrors.address}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">City (optional)</label>
              <input className="input mt-2" placeholder="e.g., Bengaluru" value={form.city || ""} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              {fieldErrors.city && <div className="form-error mt-1">{fieldErrors.city}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">State (optional)</label>
              <select
                className="input mt-2"
                value={form.state || "Karnataka"}
                onChange={(e) => {
                  const state = e.target.value;
                  const code = getStateCode(state) || "";
                  setForm({ ...form, state, stateCode: code });
                }}
              >
                {GST_STATE_CODES.map((code) => (
                  <option key={code} value={GST_STATE_MAP[code]}>{GST_STATE_MAP[code]}</option>
                ))}
              </select>
              {fieldErrors.state && <div className="form-error mt-1">{fieldErrors.state}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">State Code (optional)</label>
              <input className="input mt-2" value={form.stateCode || ""} readOnly />
              {fieldErrors.stateCode && <div className="form-error mt-1">{fieldErrors.stateCode}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Pincode (optional)</label>
              <input className="input mt-2" placeholder="e.g., 560001" value={form.pincode || ""} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
              {fieldErrors.pincode && <div className="form-error mt-1">{fieldErrors.pincode}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Country</label>
              <input className="input mt-2 opacity-50 cursor-not-allowed" value="India" readOnly />
            </div>
          </div>

          <div className="form-section-title-muted">GST Jurisdiction Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">GST Jurisdiction (optional)</label>
              <input className="input mt-2" placeholder="e.g., Bengaluru North" value={form.gstJurisdiction || ""} onChange={(e) => setForm({ ...form, gstJurisdiction: e.target.value })} />
              {fieldErrors.gstJurisdiction && <div className="form-error mt-1">{fieldErrors.gstJurisdiction}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Range (optional)</label>
              <input className="input mt-2" placeholder="e.g., Range A" value={form.gstRange || ""} onChange={(e) => setForm({ ...form, gstRange: e.target.value })} />
              {fieldErrors.gstRange && <div className="form-error mt-1">{fieldErrors.gstRange}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Division (optional)</label>
              <input className="input mt-2" placeholder="e.g., Division 1" value={form.gstDivision || ""} onChange={(e) => setForm({ ...form, gstDivision: e.target.value })} />
              {fieldErrors.gstDivision && <div className="form-error mt-1">{fieldErrors.gstDivision}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Commissionerate (optional)</label>
              <input className="input mt-2" placeholder="e.g., Bengaluru" value={form.gstCommissionerate || ""} onChange={(e) => setForm({ ...form, gstCommissionerate: e.target.value })} />
              {fieldErrors.gstCommissionerate && <div className="form-error mt-1">{fieldErrors.gstCommissionerate}</div>}
            </div>
          </div>

          <div className="mt-4 flex gap-3">
            <button className="btn-save" onClick={onSave} disabled={saving}>
              {saving ? "Saving..." : "Update Account"}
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
