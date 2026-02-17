"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { DataTable } from "../../../components/DataTable";
import { useToast } from "../../../components/ToastProvider";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";
import { Edit2, Trash2, Building2, Plus } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";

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
  const router = useRouter();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    const data = await apiFetch<Account[]>("/accounts");
    setAccounts(data);
  }

  useEffect(() => {
    load();
  }, []);

  // Auto-refresh when page becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') load();
    };
    const handleFocus = () => load();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((a) =>
      [a.companyName, a.gstNumber, a.pan].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [accounts, search]);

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

  return (
    <AppShell>
      <div className="section-card space-y-4">
        <div className="section-header">
          <h2 className="section-title flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Accounts
          </h2>
          <div className="flex items-center gap-3">
            <SearchInput className="max-w-sm" placeholder="Search Company, GST, PAN, Email..." value={search} onChange={setSearch} />
            <button className="btn-action btn-action-create" onClick={() => { router.push("/settings/accounts/create"); }}>
              <Plus className="h-5 w-5" />
              <span>Create Account</span>
            </button>
          </div>
        </div>
        <DataTable
          columns={[
            { key: "name", header: "Company", sortable: true, sortBy: (a) => a.companyName, render: (a) => highlight(a.companyName, search) },
            { key: "pan", header: "PAN", sortable: true, render: (a) => highlight(a.pan, search) },
            { key: "gst", header: "GSTIN", sortable: true, sortBy: (a) => a.gstNumber, render: (a) => highlight(a.gstNumber, search) },
            { key: "status", header: "Status", sortable: true, render: (a) => (a.isActive ? "Active" : "Inactive") },
            {
              key: "actions",
              header: "Actions",
              render: (a) => (
                <div className="table-actions">
                  <IconButton
                    icon={<Edit2 className="h-4 w-4" />}
                    tooltip="Edit Account"
                    onClick={() => { router.push(`/settings/accounts/${a.id}/edit`); }}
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
