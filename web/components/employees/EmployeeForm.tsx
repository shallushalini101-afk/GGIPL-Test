"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { employeeSchema } from "../../lib/validators";
import { useToast } from "../../components/ToastProvider";
import { extractFieldErrors } from "../../lib/validationErrors";
import { Plus, Save } from "lucide-react";

interface EmployeeFormProps {
    initialData?: any;
    onSubmit: (data: any) => Promise<void>;
    saving: boolean;
    mode: "create" | "edit";
    onCancel: () => void;
}

export function EmployeeForm({ initialData = {}, onSubmit, saving, mode, onCancel }: EmployeeFormProps) {
    const [form, setForm] = useState<any>(initialData);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [message, setMessage] = useState<string | null>(null);
    const toast = useToast();

    const toFieldErrors = (issues: any[]) => {
        const next: Record<string, string> = {};
        for (const issue of issues) {
            const key = String(issue.path?.[0] ?? "root");
            if (!next[key]) next[key] = issue.message;
        }
        return next;
    };

    const handleSubmit = async () => {
        setMessage(null);
        setFieldErrors({});

        // For schema validation, we might need to adjust based on mode if necessary,
        // but typically employee schema applies to both. 
        // Ensuring numeric fields or specific formats are handled.

        // Schema validation
        const parsed = employeeSchema.safeParse(form);
        if (!parsed.success) {
            setMessage("Invalid employee data");
            setFieldErrors(toFieldErrors(parsed.error.issues));
            toast.push("Please fill all required fields.", "error");
            return;
        }

        try {
            await onSubmit(form);
        } catch (err: any) {
            const fe = extractFieldErrors(err);
            if (fe) {
                setFieldErrors(fe);
                setMessage(null);
            } else {
                setMessage(err.message);
                toast.push(err.message || `Failed to ${mode} employee.`, "error");
            }
        }
    };

    return (
        <div className="bg-white rounded-md border border-border p-4 sm:p-6 space-y-6 max-w-4xl">
            <div className="space-y-4">
                <div className="form-section-title">Employee Details</div>
                <div className="form-grid">
                    <div>
                        <label className="text-sm text-textMuted">Employee Name</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., Arjun Nair"
                            value={form.name || ""}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                        />
                        {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">Contact Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., 9876543210, 8765456765"
                            value={form.contact || ""}
                            onChange={(e) => setForm({ ...form, contact: e.target.value })}
                        />
                        {fieldErrors.contact && <div className="form-error mt-1">{fieldErrors.contact}</div>}
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                        <label className="text-sm text-textMuted">Address</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., 12 MG Road, Bengaluru"
                            value={form.address || ""}
                            onChange={(e) => setForm({ ...form, address: e.target.value })}
                        />
                        {fieldErrors.address && <div className="form-error mt-1">{fieldErrors.address}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">Email</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., arjun@company.com"
                            value={form.email || ""}
                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                        />
                        {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">Country</label>
                        <input className="input mt-2 opacity-50 cursor-not-allowed" value="India" readOnly />
                    </div>
                </div>
            </div>

            <div className="space-y-4">
                <div className="form-section-title">Bank Details</div>
                <div className="form-grid">
                    <div>
                        <label className="text-sm text-textMuted">Bank Name</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., HDFC Bank"
                            value={form.bankName || ""}
                            onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                        />
                        {fieldErrors.bankName && <div className="form-error mt-1">{fieldErrors.bankName}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">IFSC Code</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., HDFC0001234"
                            value={form.ifscCode || ""}
                            onChange={(e) => setForm({ ...form, ifscCode: e.target.value })}
                        />
                        {fieldErrors.ifscCode && <div className="form-error mt-1">{fieldErrors.ifscCode}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">Account Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., 12345678901"
                            value={form.accountNumber || ""}
                            onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                        />
                        {fieldErrors.accountNumber && <div className="form-error mt-1">{fieldErrors.accountNumber}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">Branch Name</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., MG Road"
                            value={form.branchName || ""}
                            onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                        />
                        {fieldErrors.branchName && <div className="form-error mt-1">{fieldErrors.branchName}</div>}
                    </div>
                </div>
            </div>

            <div className="space-y-4">
                <div className="form-section-title">Statutory Details</div>
                <div className="form-grid">
                    <div>
                        <label className="text-sm text-textMuted">Aadhar Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., 123412341234"
                            value={form.aadharNumber || ""}
                            onChange={(e) => setForm({ ...form, aadharNumber: e.target.value })}
                        />
                        {fieldErrors.aadharNumber && <div className="form-error mt-1">{fieldErrors.aadharNumber}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">PAN Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., ABCDE1234F"
                            value={form.panNumber || ""}
                            onChange={(e) => setForm({ ...form, panNumber: e.target.value })}
                        />
                        {fieldErrors.panNumber && <div className="form-error mt-1">{fieldErrors.panNumber}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">PF Account Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., PF123456"
                            value={form.pfAccountNumber || ""}
                            onChange={(e) => setForm({ ...form, pfAccountNumber: e.target.value })}
                        />
                        {fieldErrors.pfAccountNumber && <div className="form-error mt-1">{fieldErrors.pfAccountNumber}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">UAN Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., 123456789012"
                            value={form.uanNumber || ""}
                            onChange={(e) => setForm({ ...form, uanNumber: e.target.value })}
                        />
                        {fieldErrors.uanNumber && <div className="form-error mt-1">{fieldErrors.uanNumber}</div>}
                    </div>
                    <div>
                        <label className="text-sm text-textMuted">ESI Number</label>
                        <input
                            className="input mt-2"
                            placeholder="e.g., ES123456"
                            value={form.esiNumber || ""}
                            onChange={(e) => setForm({ ...form, esiNumber: e.target.value })}
                        />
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
            </div>

            {message && <div className="form-error mt-2">{message}</div>}

            <div className="mt-6 flex flex-col sm:flex-row gap-3">
                <button
                    className={`btn-action w-full sm:w-auto justify-center ${mode === "create" ? "btn-action-create" : "btn-action-save"}`}
                    onClick={handleSubmit}
                    disabled={saving}
                >
                    {saving ? <div className="spinner" /> : (mode === "create" ? <Plus className="h-5 w-5" /> : <Save className="h-5 w-5" />)}
                    <span>{saving ? "Saving..." : mode === "create" ? "Create Employee" : "Save Changes"}</span>
                </button>
                <button className="btn-black w-full sm:w-auto justify-center" type="button" onClick={onCancel}>
                    Cancel
                </button>
            </div>
        </div>
    );
}
