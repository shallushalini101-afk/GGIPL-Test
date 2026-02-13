import { AppShell } from "../../components/AppShell";
import { PageShell } from "../../components/PageShell";
import { CardGrid } from "../../components/CardGrid";
import { DashboardCard } from "../../components/DashboardCard";
import { Building2, Users, LayoutGrid, Layers3, FileText, Lock } from "lucide-react";

const cards = [
  { title: "Company Settings", desc: "Profile, GST, and billing info", icon: Building2, href: "/settings/company-settings", color: "text-blue-600" },
  { title: "Accounts", desc: "Ledger and accounts overview", icon: LayoutGrid, href: "/settings/accounts", color: "text-orange-500" },
  { title: "Service Types", desc: "Service catalog setup", icon: Layers3, href: "/settings/services", color: "text-violet-500" },
  { title: "Users", desc: "Roles and access control", icon: Users, href: "/settings/users", color: "text-red-500" },
];

export default function SettingsPage() {
  return (
    <AppShell>
      <PageShell title="Settings" description="Manage application settings and configurations.">
        <CardGrid>
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <DashboardCard
                key={card.title}
                title={card.title}
                description={card.desc}
                icon={<Icon className="h-6 w-6" />}
                href={card.href}
                iconColor={card.color}
              />
            );
          })}
        </CardGrid>
      </PageShell>
    </AppShell>
  );
}
