"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { companySettingsSchema, invoiceSettingsSchema } from "../../lib/validators";
import { INDIA_STATES } from "../../lib/indiaStates";
import { useToast } from "../../components/ToastProvider";
import { Edit3 } from "lucide-react";

export default function CompanySettingsPage() {
  const [form, setForm] = useState<any>({});
  const [invoiceForm, setInvoiceForm] = useState<any>({ taxCalculationMode: "TAX_EXCLUSIVE" });
  const [message, setMessage] = useState<string | null>(null);
  const [invoiceMessage, setInvoiceMessage] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [invoiceSaving, setInvoiceSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    apiFetch<any>("/auth/me")
      .then((me) => setRole(me.role))
      .catch(() => setRole(null));

    apiFetch<any>("/company-settings")
      .then((data) => setForm(data || { country: "India", state: "Karnataka" }))
      .catch(() => setForm({ country: "India", state: "Karnataka" }));

    apiFetch<any>("/invoice-settings")
      .then((data) => setInvoiceForm(data || { taxCalculationMode: "TAX_EXCLUSIVE" }))
      .catch(() => setInvoiceForm({ taxCalculationMode: "TAX_EXCLUSIVE" }));
  }, []);

  function updateField(key: string, value: string) {
    setForm((prev: any) => ({ ...prev, [key]: value }));
  }

  function updateInvoiceField(key: string, value: any) {
    setInvoiceForm((prev: any) => ({ ...prev, [key]: value }));
  }

  async function onSave() {
    setMessage(null);
    const payload = { ...form, country: "India" };
    if (!payload.state) {
      payload.state = "Karnataka";
    }
    const parsed = companySettingsSchema.safeParse(payload);
    if (!parsed.success) {
      setMessage("Please fill all required fields correctly.");
      toast.push("Please fill all required fields correctly.", "error");
      return;
    }
    try {
      setSaving(true);
      await apiFetch("/company-settings", { method: "PUT", body: JSON.stringify(parsed.data) });
      setMessage("Saved.");
      toast.push("Company settings saved.", "success");
    } catch (err: any) {
      setMessage(err.message);
      toast.push(err.message || "Failed to save settings.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onSaveInvoiceSettings() {
    setInvoiceMessage(null);
    const payload = {
      ...invoiceForm,
      defaultCgstRate: Number(invoiceForm.defaultCgstRate),
      defaultSgstRate: Number(invoiceForm.defaultSgstRate),
      defaultIgstRate: Number(invoiceForm.defaultIgstRate),
    };
    const parsed = invoiceSettingsSchema.safeParse(payload);
    if (!parsed.success) {
      setInvoiceMessage("Please fill invoice settings correctly.");
      toast.push("Please fill invoice settings correctly.", "error");
      return;
    }
    try {
      setInvoiceSaving(true);
      await apiFetch("/invoice-settings", { method: "PUT", body: JSON.stringify(parsed.data) });
      setInvoiceMessage("Saved.");
      toast.push("Invoice settings saved.", "success");
    } catch (err: any) {
      setInvoiceMessage(err.message);
      toast.push(err.message || "Failed to save invoice settings.", "error");
    } finally {
      setInvoiceSaving(false);
    }
  }

  const canEditInvoiceSettings = role === "SUPER_ADMIN";

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="section-header">
            <h1 className="section-title">Company Settings</h1>
            <span className="text-sm text-textMuted">Company profile</span>
          </div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Company Name</label>
              <input className="input mt-2" value={form.companyName || ""} onChange={(e) => updateField("companyName", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Legal Name</label>
              <input className="input mt-2" value={form.legalName || ""} onChange={(e) => updateField("legalName", e.target.value)} />
            </div>
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Address</label>
              <textarea className="input mt-2" value={form.address || ""} onChange={(e) => updateField("address", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">State</label>
              <select
                className="input mt-2"
                value={form.state || "Karnataka"}
                onChange={(e) => updateField("state", e.target.value)}
              >
                {INDIA_STATES.map((s) => (
                  <option key={s.code} value={s.name}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-textMuted">Country</label>
              <select className="input mt-2" value="India" disabled>
                <option value="India">India</option>
              </select>
            </div>
            <div>
              <label className="text-sm text-textMuted">Pincode</label>
              <input className="input mt-2" value={form.pincode || ""} onChange={(e) => updateField("pincode", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Phone</label>
              <input className="input mt-2" value={form.phone || ""} onChange={(e) => updateField("phone", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Email</label>
              <input className="input mt-2" value={form.email || ""} onChange={(e) => updateField("email", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">PAN</label>
              <input className="input mt-2" value={form.pan || ""} onChange={(e) => updateField("pan", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">GSTIN</label>
              <input className="input mt-2" value={form.gstin || ""} onChange={(e) => updateField("gstin", e.target.value)} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Logo URL</label>
              <input className="input mt-2" value={form.logoUrl || ""} onChange={(e) => updateField("logoUrl", e.target.value)} />
            </div>
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Invoice Footer Notes</label>
              <textarea className="input mt-2" value={form.invoiceFooterNotes || ""} onChange={(e) => updateField("invoiceFooterNotes", e.target.value)} />
            </div>
          </div>
          {message && <div className="form-error">{message}</div>}
          <button className="btn-icon" onClick={onSave} disabled={saving}>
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
              <input className="input mt-2" value={invoiceForm.gstRange || ""} onChange={(e) => updateInvoiceField("gstRange", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Division</label>
              <input className="input mt-2" value={invoiceForm.gstDivision || ""} onChange={(e) => updateInvoiceField("gstDivision", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">GST Commissionerate</label>
              <input className="input mt-2" value={invoiceForm.gstCommissionerate || ""} onChange={(e) => updateInvoiceField("gstCommissionerate", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Default CGST %</label>
              <input className="input mt-2" type="number" value={invoiceForm.defaultCgstRate ?? 0} onChange={(e) => updateInvoiceField("defaultCgstRate", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Default SGST %</label>
              <input className="input mt-2" type="number" value={invoiceForm.defaultSgstRate ?? 0} onChange={(e) => updateInvoiceField("defaultSgstRate", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Default IGST %</label>
              <input className="input mt-2" type="number" value={invoiceForm.defaultIgstRate ?? 0} onChange={(e) => updateInvoiceField("defaultIgstRate", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div className="col-span-2">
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
              <label className="text-sm text-textMuted">Invoice City</label>
              <input className="input mt-2" value={invoiceForm.invoiceCity || ""} onChange={(e) => updateInvoiceField("invoiceCity", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice State Code</label>
              <input className="input mt-2" value={invoiceForm.invoiceStateCode || ""} onChange={(e) => updateInvoiceField("invoiceStateCode", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Phone</label>
              <input className="input mt-2" value={invoiceForm.invoicePhone || ""} onChange={(e) => updateInvoiceField("invoicePhone", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
            <div>
              <label className="text-sm text-textMuted">Invoice Email</label>
              <input className="input mt-2" value={invoiceForm.invoiceEmail || ""} onChange={(e) => updateInvoiceField("invoiceEmail", e.target.value)} disabled={!canEditInvoiceSettings} />
            </div>
          </div>
          {invoiceMessage && <div className="form-error">{invoiceMessage}</div>}
          <button className="btn-icon" onClick={onSaveInvoiceSettings} disabled={!canEditInvoiceSettings || invoiceSaving}>
            {invoiceSaving ? <div className="spinner" /> : <Edit3 className="h-4 w-4" />}
            <span>{invoiceSaving ? "Saving..." : "Save Invoice Settings"}</span>
          </button>
          {!canEditInvoiceSettings && <div className="text-xs text-textMuted">Only SUPER_ADMIN can edit invoice settings.</div>}
        </div>
      </div>
    </AppShell>
  );
}
