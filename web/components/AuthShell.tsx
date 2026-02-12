import Link from "next/link";
import type { ReactNode } from "react";
import { AppIcon } from "./AppIcon";

type AuthShellProps = {
  title: string;
  children: ReactNode;
};

export function AuthShell({ title, children }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-auth flex flex-col">
      <header className="auth-header">
        <AppIcon className="auth-brand flex items-center gap-3" imgClassName="h-10 w-auto" />
        <nav className="auth-nav">
          <Link className="auth-link" href="/">
            Login
          </Link>
          <Link className="auth-link" href="/register">
            Register
          </Link>
        </nav>
      </header>
      <main className="auth-main flex-1">
        <section className="auth-card">
          <div className="auth-card-title">{title}</div>
          <div className="auth-card-body">{children}</div>
        </section>
      </main>
      <footer className="px-6 py-4 text-center text-sm text-textMuted">
        © 2026 GG Instruments Pvt Ltd. All rights reserved.
      </footer>
    </div>
  );
}
