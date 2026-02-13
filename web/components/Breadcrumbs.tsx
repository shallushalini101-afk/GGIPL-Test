"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutGrid,
  User,
  Users,
  FileText,
  Receipt,
  BriefcaseBusiness,
  ClipboardList,
  Plane,
  Settings,
} from "lucide-react";
import { breadcrumbLabelMap } from "../lib/breadcrumbs";
import { apiFetch } from "../lib/api";

function titleize(segment: string) {
  const override = breadcrumbLabelMap[segment];
  if (override) return override;
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  const [labelOverrides, setLabelOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    if (segments.length < 2) return;
    const uuidRegex = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

    const fetchLabelFor = async (parentSegment: string, idSegment: string, pathKey: string) => {
      try {
        if (parentSegment === "invoices") {
          const inv = await apiFetch<any>(`/invoices/${idSegment}`);
          if (inv?.invoiceNumber) setLabelOverrides((prev) => ({ ...prev, [pathKey]: inv.invoiceNumber }));
        } else if (parentSegment === "credit-notes") {
          const note = await apiFetch<any>(`/credit-notes/${idSegment}`);
          if (note?.creditNoteNumber) setLabelOverrides((prev) => ({ ...prev, [pathKey]: note.creditNoteNumber }));
        } else if (parentSegment === "debit-notes") {
          const note = await apiFetch<any>(`/debit-notes/${idSegment}`);
          if (note?.debitNoteNumber) setLabelOverrides((prev) => ({ ...prev, [pathKey]: note.debitNoteNumber }));
        } else if (parentSegment === "purchase-orders") {
          const po = await apiFetch<any>(`/purchase-orders/${idSegment}`);
          if (po?.poNumber) setLabelOverrides((prev) => ({ ...prev, [pathKey]: po.poNumber }));
        } else if (parentSegment === "employees") {
          const employee = await apiFetch<any>(`/employees/${idSegment}`);
          if (employee?.name) setLabelOverrides((prev) => ({ ...prev, [pathKey]: employee.name }));
        } else if (parentSegment === "tr-invoices" || parentSegment === "travel-invoices") {
          const tr = await apiFetch<any>(`/travel-invoices/${idSegment}`);
          if (tr?.trNumber) setLabelOverrides((prev) => ({ ...prev, [pathKey]: tr.trNumber }));
        }
      } catch {
        // noop
      }
    };

    const requests: Array<Promise<void>> = [];
    segments.forEach((segment, index) => {
      if (index === 0) return;
      if (!uuidRegex.test(segment)) return;
      const parentSegment = segments[index - 1];
      const pathKey = `/${segments.slice(0, index + 1).join("/")}`;
      if (labelOverrides[pathKey]) return;
      requests.push(fetchLabelFor(parentSegment, segment, pathKey));
    });

    if (requests.length > 0) Promise.all(requests).catch(() => undefined);
  }, [segments, labelOverrides]);

  const iconMap: Record<string, any> = {
    dashboard: LayoutGrid,
    users: Users,
    employees: BriefcaseBusiness,
    invoices: FileText,
    "credit-notes": Receipt,
    "debit-notes": Receipt,
    "purchase-orders": ClipboardList,
    "tr-invoices": Plane,
    "travel-invoices": Plane,
    accounts: LayoutGrid,
    profile: User,
    "audit-logs": FileText,
    settings: Settings,
    services: LayoutGrid,
  };

  const needsSettingsParent = false; // Now included in URL structure

  const crumbs = [{ href: "/dashboard", label: "Dashboard", isLast: segments.length === 0 }];

  if (needsSettingsParent) {
    crumbs.push({ href: "/settings", label: "Settings", isLast: false });
  }

  let currentPath = "";
  segments.forEach((segment, index) => {
    currentPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    if (segment === "dashboard" && crumbs.length >= 1) return;
    const override = labelOverrides[currentPath];
    crumbs.push({ href: currentPath, label: override || titleize(segment), isLast });
  });

  return (
    <div className="breadcrumbs">
      {crumbs.map((crumb, idx) => (
        <div key={`${crumb.href}-${idx}`} className="flex items-center gap-1">
          {idx > 0 && <span className="breadcrumb-separator">/</span>}
          {crumb.isLast ? (
            <span className="breadcrumb-current">{crumb.label}</span>
          ) : (
            <Link
              href={crumb.href}
              className={idx === 0 ? "breadcrumb-dashboard" : "breadcrumb-link"}
            >
              {crumb.label}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
