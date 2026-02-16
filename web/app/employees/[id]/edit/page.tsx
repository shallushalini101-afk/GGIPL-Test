"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { PageShell } from "../../../../components/PageShell";
import { apiFetch } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { EmployeeForm } from "../../../../components/employees/EmployeeForm";

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export default function EditEmployeePage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (id) {
      load();
    }
  }, [id]);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/employees/${id}`);
      setEmployee({
        ...data,
        contact: Array.isArray(data.contact) ? data.contact.join(", ") : (data.contact || ""),
      });
    } catch (err: any) {
      toast.push(err.message || "Failed to load employee details.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function onSave(data: any) {
    try {
      setSaving(true);
      const payload = {
        ...data,
        contact: parsePhoneList(data.contact),
      };
      await apiFetch(`/employees/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      toast.push("Employee updated successfully.", "success");
      router.push(`/employees/${id}`);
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

  if (!employee) {
    return (
      <AppShell>
        <div className="section-card">Employee not found.</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageShell title="Edit Employee">
        <EmployeeForm
          initialData={employee}
          onSubmit={onSave}
          saving={saving}
          mode="edit"
          onCancel={() => router.back()}
        />
      </PageShell>
    </AppShell>
  );
}
