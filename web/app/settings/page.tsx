import { AppShell } from "../../components/AppShell";
import { PageShell } from "../../components/PageShell";
import { DashboardCard } from "../../components/DashboardCard";
import { Building2, Users, LayoutGrid, Layers3, Receipt } from "lucide-react";

const cards = [
  { title: "Credit Notes", desc: "Manage credit note adjustments", icon: Receipt, href: "/settings/credit-notes", color: "text-[#2D9CDB]" },
  { title: "Debit Notes", desc: "Manage debit note adjustments", icon: Receipt, href: "/settings/debit-notes", color: "text-[#F59E0B]" },
  { title: "Employees", desc: "Manage employee master data", icon: Users, href: "/employees", color: "text-[#6366F1]" },
  { title: "Service Types", desc: "Service catalog setup", icon: Layers3, href: "/settings/services", color: "text-[#E30000]" },
  { title: "Users", desc: "Roles and access control", icon: Users, href: "/settings/users", color: "text-[#10B981]" },
  { title: "Accounts", desc: "Ledger and accounts overview", icon: LayoutGrid, href: "/settings/accounts", color: "text-[#F59E0B]" },
  { title: "Company Settings", desc: "Profile, GST, and billing info", icon: Building2, href: "/settings/company-settings", color: "text-[#2D9CDB]" },
];

export default function SettingsPage() {
  return (
    <AppShell>
      <PageShell title="Settings" description="Manage application settings and configurations.">
        <div className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <DashboardCard
                key={card.title}
                title={card.title}
                description={card.desc}
                icon={<Icon className="h-12 w-12" strokeWidth={2} />}
                href={card.href}
                iconColor={card.color}
                cardClassName="min-h-[180px] sm:min-h-[210px] rounded-md border border-[#E7E7E7] bg-[#FBFBFB] hover:border-[#DFDFDF] hover:shadow-sm hover:-translate-y-0"
                titleClassName="text-base font-medium text-[#1F2937]"
                iconClassName="mb-2"
              />
            );
          })}
        </div>
      </PageShell>
    </AppShell>
  );
}
