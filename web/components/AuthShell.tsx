import Link from "next/link";
import type { ReactNode } from "react";

type AuthShellProps = {
  title: string;
  children: ReactNode;
};

// import logo from "../src/assets/logo.png";

export function AuthShell({ title, children }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-auth flex flex-col">
      <header className="auth-header">
        <div className="auth-brand flex items-center gap-3">
          <img src="/gg-icon.png" alt="GG Instruments Pvt Ltd" className="h-8 w-8" />
        </div>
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
