"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  User,
  Users,
  FileText,
  Receipt,
  BriefcaseBusiness,
  ClipboardList,
  Plane,
} from "lucide-react";
import { breadcrumbLabelMap } from "../lib/breadcrumbs";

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

  const iconMap: Record<string, any> = {
    dashboard: LayoutGrid,
    users: Users,
    employees: BriefcaseBusiness,
    invoices: FileText,
    "credit-notes": Receipt,
    "debit-notes": Receipt,
    "purchase-orders": ClipboardList,
    "travel-invoices": Plane,
    accounts: LayoutGrid,
    profile: User,
    "audit-logs": FileText,
  };

  const crumbs = [{ href: "/dashboard", label: "Dashboard", isLast: segments.length === 0 }];
  let currentPath = "";
  segments.forEach((segment, index) => {
    currentPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    if (segment === "dashboard" && crumbs.length === 1) {
      return;
    }
    crumbs.push({ href: currentPath, label: titleize(segment), isLast });
  });

  return (
    <div className="breadcrumbs">
      {crumbs.map((crumb, idx) => (
        <div key={`${crumb.href}-${idx}`} className="flex items-center gap-2">
          {idx > 0 && <span className="breadcrumb-separator">/</span>}
          {(() => {
            const segment = crumb.href.split("/").filter(Boolean).slice(-1)[0] || "dashboard";
            const Icon = iconMap[segment];
            return Icon ? <Icon className="h-4 w-4 text-textMuted" /> : null;
          })()}
          {crumb.isLast ? (
            <span className="breadcrumb-current">{crumb.label}</span>
          ) : (
            <Link href={crumb.href}>{crumb.label}</Link>
          )}
        </div>
      ))}
    </div>
  );
}
