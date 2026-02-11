import { AppShell } from "../../components/AppShell";
import { DashboardCard } from "../../components/DashboardCard";
import {
  BriefcaseBusiness,
  ClipboardList,
  Receipt,
  Plane,
  Sparkles,
  Settings,
} from "lucide-react";

const cards = [
  { title: "Purchase Orders", desc: "PO lifecycle tracking", icon: ClipboardList, href: "/purchase-orders" },
  { title: "Travel Invoices", desc: "Expense reimbursements", icon: Plane, href: "/travel-invoices" },
  { title: "Invoices", desc: "Billing and IRN status", icon: Receipt, href: "/invoices" },
  { title: "Travel Dashboard", desc: "Travel expense insights", icon: Sparkles, href: "/dashboard/travel-dashboard" },
  { title: "Employees", desc: "Manage employee records", icon: BriefcaseBusiness, href: "/employees" },
  { title: "Settings", desc: "Company setup and access", icon: Settings, href: "/settings" },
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
