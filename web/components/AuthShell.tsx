import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppIcon } from "./AppIcon";

type AuthShellProps = {
  title: string;
  children: ReactNode;
};

export function AuthShell({ title, children }: AuthShellProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="auth-header">
        <div className="auth-brand">
          <AppIcon className="flex items-center gap-3" imgClassName="h-10 w-auto" />
        </div>
        <nav className="auth-nav">
          <Link
            className={`auth-link ${pathname === "/" ? "auth-link-active" : ""}`}
            href="/"
          >
            Login
          </Link>
          <Link
            className={`auth-link ${pathname === "/register" ? "auth-link-active" : ""}`}
            href="/register"
          >
            Register
          </Link>
        </nav>
      </header>
      <main className="auth-main">
        <section className="auth-card">
          <div className="auth-card-title">{title}</div>
          <div className="auth-card-body">{children}</div>
        </section>
      </main>
      <footer className="px-6 py-4 text-center text-sm text-textMuted bg-white border-t border-border">
        © 2026 GG Instruments Pvt Ltd. All rights reserved.
      </footer>
    </div>
  );
}
