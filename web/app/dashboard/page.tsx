import { AppShell } from "../../components/AppShell";
import { DashboardCard } from "../../components/DashboardCard";
import { PageShell } from "../../components/PageShell";
import {
  ClipboardList,
  Receipt,
  ReceiptText,
  BarChart3,
  UserSquare2,
  Settings,
  Wallet,
} from "lucide-react";

const cards = [
  { title: "Invoices", icon: Receipt, href: "/invoices", color: "text-[#E30000]" },
  { title: "Purchase Orders", icon: ClipboardList, href: "/purchase-orders", color: "text-[#22C55E]" },
  { title: "TR Invoices", icon: ReceiptText, href: "/tr-invoices", color: "text-[#F59E0B]" },
  { title: "Travel Dashboard", icon: BarChart3, href: "/dashboard/travel-dashboard", color: "text-[#2D9CDB]" },
  { title: "Employee Dashboard", icon: Wallet, href: "/dashboard/employee-dashboard", color: "text-[#8B5CF6]" },
  { title: "Settings", icon: Settings, href: "/settings", color: "text-[#1F2937]" },
];

export default function DashboardPage() {
  return (
    <AppShell>
      <PageShell title="Dashboard" description="Navigate quickly to core finance and admin modules.">
        <div className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <DashboardCard
                key={card.title}
                title={card.title}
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
