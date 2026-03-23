"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { PageShell } from "../../../components/PageShell";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { Edit2, Eye } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { formatDate } from "../../../lib/dateUtils";

export default function EmployeeDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [employee, setEmployee] = useState<any>(null);
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const toast = useToast();

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [data, poData] = await Promise.all([
        apiFetch<any>(`/employees/${id}`),
        apiFetch<any[]>("/purchase-orders").catch(() => []),
      ]);
      setEmployee(data);
      setPos(poData || []);
    } catch (err: any) {
      setLoadError(err.message || "Failed to load employee details.");
      toast.push(err.message || "Failed to load employee details.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  const assignments = useMemo(() => {
    if (!employee) return [];
    return (pos || []).filter((po) =>
      (po.employees || []).some((pe: any) => pe.employeeId === employee.id)
    );
  }, [pos, employee]);

  if (loading || (!employee && !loadError)) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }
  if (loadError && !employee) {
    return (
      <AppShell>
        <PageShell title="Error">
          <div className="section-card space-y-2">
            <div className="form-error">{loadError}</div>
            <button className="btn-ghost" type="button" onClick={() => load()}>
              Retry
            </button>
          </div>
        </PageShell>
      </AppShell>
    );
  }

  const initials = (employee.name || "E").slice(0, 1).toUpperCase();

  const PageShellActions = (
    <button
      className="btn-action btn-action-edit !bg-red-600 !border-red-600 hover:!bg-red-700 hover:!border-red-700 !text-white"
      onClick={() => router.push(`/employees/${id}/edit`)}
    >
      <Edit2 className="h-4 w-4" />
      <span>Edit</span>
    </button>
  );

  return (
    <AppShell>
      <PageShell
        title={employee.name}
        actions={PageShellActions}
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <div className="section-card">
              <div className="flex flex-col items-center text-center p-2">
                <div className="h-20 w-20 rounded-full bg-gray-900 text-white flex items-center justify-center text-2xl font-bold shadow-lg">
                  {initials}
                </div>
                <div className="mt-4">
                  <h3 className="text-lg font-bold text-gray-900">{employee.name}</h3>
                  <div className="flex items-center justify-center gap-2 mt-2">
                    <span className={`badge ${employee.isActive ? "badge-success" : "badge-muted"}`}>
                      {employee.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="section-card space-y-3">
              <div className="text-sm font-semibold border-b border-border pb-2 mb-2">Contact Details</div>
              <div className="grid grid-cols-1 gap-2 text-sm">
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Phone</div>
                  <div>{Array.isArray(employee.contact) ? employee.contact.join(", ") : (employee.contact || "-")}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Email</div>
                  <div>{employee.email || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Address</div>
                  <div className="break-words">{employee.address || "-"}</div>
                </div>
              </div>
            </div>

            <div className="section-card space-y-3">
              <div className="text-sm font-semibold border-b border-border pb-2 mb-2">Bank Details</div>
              <div className="grid grid-cols-1 gap-2 text-sm">
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Bank</div>
                  <div>{employee.bankName || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">A/C No</div>
                  <div className="font-mono text-xs sm:text-sm">{employee.accountNumber || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">IFSC</div>
                  <div className="font-mono text-xs sm:text-sm">{employee.ifscCode || "-"}</div>
                </div>
                <div>
                  <div className="text-xs text-textMuted uppercase tracking-wide">Branch</div>
                  <div>{employee.branchName || "-"}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="section-card lg:col-span-2">
            <div className="section-header">
              <h1 className="section-title">Project Assignments</h1>
              <div className="text-xs text-textMuted uppercase tracking-widest">Active & Past Purchase Orders</div>
            </div>
            {assignments.length === 0 ? (
              <div className="mt-6 text-center py-12 bg-gray-50/50 rounded-lg border border-dashed border-border">
                <div className="text-sm text-textMuted">No purchase orders assigned to this employee.</div>
              </div>
            ) : (
              <div className="table-responsive mt-4">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-32">PO Number</th>
                      <th>Company / Account</th>
                      <th className="w-48">Validity Period</th>
                      <th className="w-24">Status</th>
                      <th className="w-10 text-right" />
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((po: any) => (
                      <tr key={po.id}>
                        <td className="font-bold text-textPrimary">{po.poNumber}</td>
                        <td>
                          <div className="font-medium text-textPrimary">{po.account?.companyName || "-"}</div>
                          <div className="text-[10px] text-textMuted uppercase">{po.serviceType || "Service"}</div>
                        </td>
                        <td className="text-xs">
                          {formatDate(po.validFrom)} &ndash; {formatDate(po.validTo)}
                        </td>
                        <td>
                          <span className={`badge ${po.projectStatus === "CANCELLED"
                            ? "badge-danger"
                            : po.projectStatus === "COMPLETED"
                              ? "badge-muted"
                              : "badge-success"
                            }`}>{po.projectStatus || "ACTIVE"}</span>
                        </td>
                        <td className="text-right">
                          <IconButton
                            icon={<Eye className="h-4 w-4" />}
                            tooltip="View PO"
                            onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
                            ariaLabel="View PO"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </PageShell>
    </AppShell>
  );
}
