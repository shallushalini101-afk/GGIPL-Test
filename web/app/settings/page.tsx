import { AppShell } from "../../components/AppShell";
import { DashboardCard } from "../../components/DashboardCard";
import { Building2, Users, LayoutGrid, Layers3, FileText } from "lucide-react";

const cards = [
  { title: "Company Settings", desc: "Profile, GST, and billing info", icon: Building2, href: "/company-settings" },
  { title: "Accounts", desc: "Ledger and accounts overview", icon: LayoutGrid, href: "/dashboard/accounts" },
  { title: "Service Types", desc: "Service catalog setup", icon: Layers3, href: "/dashboard/services" },
  { title: "Users", desc: "Roles and access control", icon: Users, href: "/users" },
  // Hidden from UI for now.
  { title: "Audit Logs", desc: "Activity and history", icon: FileText, href: "/audit-logs", hidden: true },
];

export default function SettingsPage() {
  return (
    <AppShell>
      <section className="dashboard-root">
        <main className="dashboard-content">
          <div className="dashboard-grid">
            {cards.filter((card) => !card.hidden).map((card) => {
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
