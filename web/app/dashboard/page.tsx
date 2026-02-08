import { AppShell } from "../../components/AppShell";
import { DashboardCard } from "../../components/DashboardCard";
import {
  Building2,
  Users,
  BriefcaseBusiness,
  ClipboardList,
  Receipt,
  Plane,
  FileText,
  Layers3,
  LayoutGrid,
  Sparkles,
} from "lucide-react";

const cards = [
  { title: "Company Settings", desc: "Profile, GST, and billing info", icon: Building2, href: "/company-settings" },
  { title: "Users", desc: "Roles and access control", icon: Users, href: "/users" },
  { title: "Employees", desc: "Manage employee records", icon: BriefcaseBusiness, href: "/employees" },
  { title: "Accounts", desc: "Ledger and accounts overview", icon: LayoutGrid, href: "/dashboard/accounts" },
  { title: "Services", desc: "Service catalog setup", icon: Layers3, href: "/dashboard/services" },
  { title: "Travel Dashboard", desc: "Travel expense insights", icon: Sparkles, href: "/dashboard/travel-dashboard" },
  { title: "Purchase Orders", desc: "PO lifecycle tracking", icon: ClipboardList, href: "/purchase-orders" },
  { title: "Invoices", desc: "Billing and IRN status", icon: Receipt, href: "/invoices" },
  { title: "Credit Notes", desc: "GST adjustments and refunds", icon: FileText, href: "/credit-notes" },
  { title: "Debit Notes", desc: "GST additions and corrections", icon: FileText, href: "/debit-notes" },
  { title: "Travel Invoices", desc: "Expense reimbursements", icon: Plane, href: "/travel-invoices" },
  { title: "Audit Logs", desc: "Activity and history", icon: FileText, href: "/audit-logs" },
];

export default function DashboardPage() {
  return (
    <AppShell>
      <section className="dashboard-root">
        <main className="dashboard-content">
          <div className="dashboard-grid">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <DashboardCard
                  key={card.title}
                  title={card.title}
                  description={card.desc}
                  icon={<Icon className="h-6 w-6" />}
                  href={card.href}
                />
              );
            })}
          </div>
        </main>
      </section>
    </AppShell>
  );
}
