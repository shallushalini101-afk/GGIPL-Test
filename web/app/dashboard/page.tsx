import { AppShell } from "../../components/AppShell";
import { DashboardCard } from "../../components/DashboardCard";
import { CardGrid } from "../../components/CardGrid";
import {

  ClipboardList,
  Receipt,
  ReceiptText,
  BarChart3,
  UserSquare2,
  Building2,
  Layers,
  Users,
  Settings,
} from "lucide-react";

const cards = [
  { title: "Invoices", icon: Receipt, href: "/invoices", color: "text-red-500" },
  { title: "Purchase Orders", icon: ClipboardList, href: "/purchase-orders", color: "text-green-500" },
  { title: "TR Invoices", icon: ReceiptText, href: "/tr-invoices", color: "text-yellow-500" },
  { title: "Travel Dashboard", icon: BarChart3, href: "/dashboard/travel-dashboard", color: "text-blue-500" },
  { title: "Employees", icon: UserSquare2, href: "/employees", color: "text-blue-500" },
  { title: "Settings", icon: Settings, href: "/settings", color: "text-red-500" },
];

export default function DashboardPage() {
  return (
    <AppShell>
      <CardGrid>
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <DashboardCard
              key={card.title}
              title={card.title}
              description=""
              icon={<Icon className="h-8 w-8" />}
              href={card.href}
              iconColor={card.color}
            />
          );
        })}
      </CardGrid>
    </AppShell>
  );
}
