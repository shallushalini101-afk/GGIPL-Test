"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { DataTable } from "../../../components/DataTable";
import { LoadingSpinner } from "../../../components/LoadingSpinner";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any[]>("/audit-logs")
      .then((data) => setLogs(data))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="section-card">
        <div className="section-header">
          <h1 className="section-title">Audit Logs</h1>
          {loading && <LoadingSpinner />}
        </div>
        <DataTable
          columns={[
            { key: "time", header: "Time", render: (log) => log.timestamp?.slice(0, 19).replace("T", " ") },
            { key: "entity", header: "Entity", render: (log) => `${log.entityType} #${log.entityId.slice(0, 6)}` },
            { key: "action", header: "Action", render: (log) => log.action },
            { key: "user", header: "User", render: (log) => log.user?.name || "-" },
          ]}
          data={logs}
        />
      </div>
    </AppShell>
  );
}
