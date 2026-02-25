"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { PageShell } from "../../../components/PageShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { companySettingsSchema, invoiceSettingsSchema } from "../../../lib/validators";
import { GST_STATE_MAP, GST_STATE_CODES, getStateCode } from "../../../lib/indiaStates";
import { useToast } from "../../../components/ToastProvider";
import { Edit3 } from "lucide-react";

export default function CompanySettingsPage() {
  const [form, setForm] = useState<any>({});
  const [invoiceForm, setInvoiceForm] = useState<any>({ taxCalculationMode: "TAX_EXCLUSIVE" });
  const [message, setMessage] = useState<string | null>(null);
  const [invoiceMessage, setInvoiceMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [invoiceFieldErrors, setInvoiceFieldErrors] = useState<Record<string, string>>({});
  const [role, setRole] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [invoiceSaving, setInvoiceSaving] = useState(false);
  const toast = useToast();
  const toFieldErrors = (issues: any[]) => {
    const next: Record<string, string> = {};
    for (const issue of issues) {
      const key = String(issue.path?.[0] ?? "root");
      if (!next[key]) next[key] = issue.message;
    }
    return next;
  };

  useEffect(() => {
    apiFetch<any>("/auth/me")
      .then((me) => setRole(me.role))
      .catch(() => setRole(null));

    apiFetch<any>("/company-settings")
      .then((data) => {
        // Migration: If state is a name, try to convert to code. Default to Karnataka (29).
        const rawState = data?.state;
        const stateCode = GST_STATE_MAP[rawState] ? rawState : (getStateCode(rawState) || "29");
        setForm({
          ...(data || {}),
          phone: Array.isArray(data?.phone) ? data.phone.join(", ") : (data?.phone || ""),
          state: stateCode,
          country: "India",
        });
      })
      .catch(() => setForm({ country: "India", state: "29" }));

    apiFetch<any>("/invoice-settings")
      .then((data) => {
        const rawState = data?.invoiceStateCode || data?.state;
        const stateCode = GST_STATE_MAP[rawState] ? rawState : (getStateCode(rawState) || "29");
        setInvoiceForm({
          ...(data || {}),
          invoicePhone: Array.isArray(data?.invoicePhone) ? data.invoicePhone.join(", ") : (data?.invoicePhone || ""),
          state: stateCode,
          city: data?.invoiceCity || data?.city || "",
          address: data?.invoiceAddress || data?.address || "",
          pincode: data?.invoicePincode || data?.pincode || "",
          country: data?.invoiceCountry || data?.country || "India",
          taxCalculationMode: data?.taxCalculationMode || "TAX_EXCLUSIVE",
        });
      })
      .catch(() => setInvoiceForm({ taxCalculationMode: "TAX_EXCLUSIVE", state: "29", country: "India" }));
  }, []);

  function updateField(key: string, value: string) {
    setForm((prev: any) => ({ ...prev, [key]: value }));
  }

  function updateInvoiceField(key: string, value: any) {
    setInvoiceForm((prev: any) => ({ ...prev, [key]: value }));
  }

  async function onSave() {
    setMessage(null);
    setFieldErrors({});
    const payload = { ...form, country: "India" };
    if (!payload.state) {
      payload.state = "29";
    }
    const parsed = companySettingsSchema.safeParse(payload);
    if (!parsed.success) {
      const next = toFieldErrors(parsed.error.issues);
      const first = parsed.error.issues[0]?.message || "Please fix the highlighted fields.";
      setFieldErrors(next);
      setMessage(first);
      toast.push(first, "error");
      return;
    }
    try {
      setSaving(true);
      await apiFetch("/company-settings", { method: "PUT", body: JSON.stringify(parsed.data) });
      setMessage("Saved.");
      toast.push("Company settings saved.", "success");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        const messages: string[] = [];
        if (fe.pan) messages.push("PAN already exists. Use a different PAN.");
        if (fe.gstin) messages.push("GSTIN already exists. Use a different GSTIN.");
        if (messages.length > 0) {
          toast.push(messages.join(" "), "error");
        }
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to save settings.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onSaveInvoiceSettings() {
    setInvoiceMessage(null);
    setInvoiceFieldErrors({});
    const payload = {
      ...invoiceForm,
      defaultCgstRate: Number(invoiceForm.defaultCgstRate),
      defaultSgstRate: Number(invoiceForm.defaultSgstRate),
      defaultIgstRate: Number(invoiceForm.defaultIgstRate),
    };
    if (!payload.state) payload.state = "29";
    payload.country = "India";

    const parsed = invoiceSettingsSchema.safeParse(payload);
    if (!parsed.success) {
      const next = toFieldErrors(parsed.error.issues);
      const first = parsed.error.issues[0]?.message || "Please fix the highlighted fields.";
      setInvoiceFieldErrors(next);
      setInvoiceMessage(first);
      toast.push(first, "error");
      return;
    }
    try {
      setInvoiceSaving(true);
      await apiFetch("/invoice-settings", { method: "PUT", body: JSON.stringify(parsed.data) });
      setInvoiceMessage("Saved.");
      toast.push("Invoice settings saved.", "success");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setInvoiceFieldErrors(fe);
        setInvoiceMessage(null);
        return;
      }
      setInvoiceMessage(err.message);
      toast.push(err.message || "Failed to save invoice settings.", "error");
    } finally {
      setInvoiceSaving(false);
    }
  }

  const canEditInvoiceSettings = role === "SUPER_ADMIN";

  return (
    <AppShell>
      <PageShell title="Company Settings" description="Manage your company profile and invoice settings.">
        <div className="space-y-6">
          <div className="section-card space-y-4">
            <div className="section-header">
              <h2 className="section-title">Company Profile</h2>
              <span className="text-sm text-textMuted">Basic information</span>
            </div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">Company Name</label>
                <input className="input mt-2" placeholder="e.g., GGIPL Pvt Ltd" value={form.companyName || ""} onChange={(e) => updateField("companyName", e.target.value)} />
                {fieldErrors.companyName && <div className="form-error mt-1">{fieldErrors.companyName}</div>}
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="text-sm text-textMuted">Address (optional)</label>
                <textarea className="input mt-2" placeholder="e.g., 12 MG Road, Bengaluru" value={form.address || ""} onChange={(e) => updateField("address", e.target.value)} />
                {fieldErrors.address && <div className="form-error mt-1">{fieldErrors.address}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">State</label>
                <select
                  className="input mt-2"
                  value={form.state || "29"}
                  onChange={(e) => updateField("state", e.target.value)}
                >
                  {GST_STATE_CODES.map((code) => (
                    <option key={code} value={code}>{GST_STATE_MAP[code]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm text-textMuted">Country</label>
                <input className="input mt-2 opacity-50 cursor-not-allowed" value="India" readOnly />
              </div>
              <div>
                <label className="text-sm text-textMuted">Pincode</label>
                <input className="input mt-2" placeholder="e.g., 560001" value={form.pincode || ""} onChange={(e) => updateField("pincode", e.target.value)} />
                {fieldErrors.pincode && <div className="form-error mt-1">{fieldErrors.pincode}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Phone (optional)</label>
                <input className="input mt-2" placeholder="e.g., 9876543210, 8765456765" value={form.phone || ""} onChange={(e) => updateField("phone", e.target.value)} />
                {fieldErrors.phone && <div className="form-error mt-1">{fieldErrors.phone}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Email (optional)</label>
                <input className="input mt-2" placeholder="e.g., billing@company.com" value={form.email || ""} onChange={(e) => updateField("email", e.target.value)} />
                {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">PAN</label>
                <input className="input mt-2" placeholder="e.g., ABCDE1234F" value={form.pan || ""} onChange={(e) => updateField("pan", e.target.value)} />
                {fieldErrors.pan && <div className="form-error mt-1">{fieldErrors.pan}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GSTIN</label>
                <input className="input mt-2" placeholder="e.g., 29ABCDE1234F1Z5" value={form.gstin || ""} onChange={(e) => updateField("gstin", e.target.value)} />
                {fieldErrors.gstin && <div className="form-error mt-1">{fieldErrors.gstin}</div>}
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="text-sm text-textMuted">Footer Notes (optional)</label>
                <textarea className="input mt-2" placeholder="Terms & Conditions..." value={form.invoiceFooterNotes || ""} onChange={(e) => updateField("invoiceFooterNotes", e.target.value)} />
                {fieldErrors.invoiceFooterNotes && <div className="form-error mt-1">{fieldErrors.invoiceFooterNotes}</div>}
              </div>
            </div>
            {message && <div className="form-error">{message}</div>}
            <button className="btn-action btn-action-save" onClick={onSave} disabled={saving}>
              {saving ? <div className="spinner" /> : <Edit3 className="h-4 w-4" />}
              <span>{saving ? "Saving..." : "Save Settings"}</span>
            </button>
          </div>

          <div className="section-card space-y-4">
            <div className="section-header">
              <h2 className="section-title">Invoice & GST Settings</h2>
              <span className="text-sm text-textMuted">Tax configuration</span>
            </div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">GST Range</label>
                <input className="input mt-2" placeholder="e.g., Range A" value={invoiceForm.gstRange || ""} onChange={(e) => updateInvoiceField("gstRange", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.gstRange && <div className="form-error mt-1">{invoiceFieldErrors.gstRange}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GST Division</label>
                <input className="input mt-2" placeholder="e.g., Division 1" value={invoiceForm.gstDivision || ""} onChange={(e) => updateInvoiceField("gstDivision", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.gstDivision && <div className="form-error mt-1">{invoiceFieldErrors.gstDivision}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">GST Commissionerate</label>
                <input className="input mt-2" placeholder="e.g., Bengaluru" value={invoiceForm.gstCommissionerate || ""} onChange={(e) => updateInvoiceField("gstCommissionerate", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.gstCommissionerate && <div className="form-error mt-1">{invoiceFieldErrors.gstCommissionerate}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Default CGST %</label>
                <input className="input mt-2" type="number" placeholder="e.g., 9" value={invoiceForm.defaultCgstRate ?? ""} onChange={(e) => updateInvoiceField("defaultCgstRate", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.defaultCgstRate && <div className="form-error mt-1">{invoiceFieldErrors.defaultCgstRate}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Default SGST %</label>
                <input className="input mt-2" type="number" placeholder="e.g., 9" value={invoiceForm.defaultSgstRate ?? ""} onChange={(e) => updateInvoiceField("defaultSgstRate", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.defaultSgstRate && <div className="form-error mt-1">{invoiceFieldErrors.defaultSgstRate}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Default IGST %</label>
                <input className="input mt-2" type="number" placeholder="e.g., 18" value={invoiceForm.defaultIgstRate ?? ""} onChange={(e) => updateInvoiceField("defaultIgstRate", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.defaultIgstRate && <div className="form-error mt-1">{invoiceFieldErrors.defaultIgstRate}</div>}
              </div>
              <div className="col-span-1 sm:col-span-2">
                <div className="text-sm mb-2 text-textMuted">Tax Calculation Mode</div>
                <label className="mr-4 text-sm">
                  <input
                    type="radio"
                    name="taxMode"
                    value="TAX_EXCLUSIVE"
                    checked={invoiceForm.taxCalculationMode === "TAX_EXCLUSIVE"}
                    onChange={(e) => updateInvoiceField("taxCalculationMode", e.target.value)}
                    disabled={!canEditInvoiceSettings}
                  />{" "}
                  TAX_EXCLUSIVE
                </label>
                <label className="text-sm">
                  <input
                    type="radio"
                    name="taxMode"
                    value="TAX_INCLUSIVE"
                    checked={invoiceForm.taxCalculationMode === "TAX_INCLUSIVE"}
                    onChange={(e) => updateInvoiceField("taxCalculationMode", e.target.value)}
                    disabled={!canEditInvoiceSettings}
                  />{" "}
                  TAX_INCLUSIVE
                </label>
              </div>
              <div>
                <label className="text-sm text-textMuted">Invoice Phone</label>
                <input className="input mt-2" placeholder="e.g., 9876543210, 8765456765" value={invoiceForm.invoicePhone || ""} onChange={(e) => updateInvoiceField("invoicePhone", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.invoicePhone && <div className="form-error mt-1">{invoiceFieldErrors.invoicePhone}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Invoice Email</label>
                <input className="input mt-2" placeholder="e.g., billing@company.com" value={invoiceForm.invoiceEmail || ""} onChange={(e) => updateInvoiceField("invoiceEmail", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.invoiceEmail && <div className="form-error mt-1">{invoiceFieldErrors.invoiceEmail}</div>}
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="text-sm text-textMuted">Invoice Address</label>
                <textarea className="input mt-2" placeholder="e.g., 12 MG Road, Bengaluru" value={invoiceForm.address || ""} onChange={(e) => updateInvoiceField("address", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.address && <div className="form-error mt-1">{invoiceFieldErrors.address}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Invoice City</label>
                <input className="input mt-2" placeholder="e.g., Bengaluru" value={invoiceForm.city || ""} onChange={(e) => updateInvoiceField("city", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.city && <div className="form-error mt-1">{invoiceFieldErrors.city}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Invoice State</label>
                <select
                  className="input mt-2"
                  value={invoiceForm.state || "29"}
                  onChange={(e) => updateInvoiceField("state", e.target.value)}
                  disabled={!canEditInvoiceSettings}
                >
                  {GST_STATE_CODES.map((code) => (
                    <option key={code} value={code}>{GST_STATE_MAP[code]}</option>
                  ))}
                </select>
                {invoiceFieldErrors.state && <div className="form-error mt-1">{invoiceFieldErrors.state}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Invoice Pincode</label>
                <input className="input mt-2" placeholder="e.g., 560001" value={invoiceForm.pincode || ""} onChange={(e) => updateInvoiceField("pincode", e.target.value)} disabled={!canEditInvoiceSettings} />
                {invoiceFieldErrors.pincode && <div className="form-error mt-1">{invoiceFieldErrors.pincode}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Invoice Country</label>
                <input className="input mt-2 opacity-50 cursor-not-allowed" value="India" readOnly />
              </div>
            </div>
            {invoiceMessage && <div className="form-error">{invoiceMessage}</div>}
            <button className="btn-action btn-action-save" onClick={onSaveInvoiceSettings} disabled={!canEditInvoiceSettings || invoiceSaving}>
              {invoiceSaving ? <div className="spinner" /> : <Edit3 className="h-4 w-4" />}
              <span>{invoiceSaving ? "Saving..." : "Save Invoice Settings"}</span>
            </button>
            {!canEditInvoiceSettings && <div className="text-xs text-textMuted">Only SUPER_ADMIN can edit invoice settings.</div>}
          </div>
        </div>
      </PageShell>
    </AppShell>
  );
}
