"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { PageShell } from "../../../components/PageShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { EmployeeForm } from "../../../components/employees/EmployeeForm";

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export default function CreateEmployeePage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function onCreate(data: any) {
    try {
      setSaving(true);
      const payload = {
        ...data,
        contact: parsePhoneList(data.contact),
      };
      await apiFetch("/employees", { method: "POST", body: JSON.stringify(payload) });
      toast.push("Employee created successfully.", "success");
      router.push("/employees");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageShell title="Create Employee">
        <EmployeeForm
          onSubmit={onCreate}
          saving={saving}
          mode="create"
          onCancel={() => router.back()}
        />
      </PageShell>
    </AppShell>
  );
}
