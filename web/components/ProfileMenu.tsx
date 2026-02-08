"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, User } from "lucide-react";
import { apiFetch } from "../lib/api";
import { usePathname, useRouter } from "next/navigation";

export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("Admin");
  const router = useRouter();
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiFetch<{ name?: string; role?: string }>("/auth/me")
      .then((me) => setLabel(me.name || me.role || "Admin"))
      .catch(() => setLabel("Admin"));
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!open) return;
      const target = event.target as Node;
      if (containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  async function logout() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      window.location.href = "/login";
    } else {
      router.push("/login");
    }
  }

  function goProfile() {
    setOpen(false);
    router.push("/profile");
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        className="flex items-center gap-2 px-3 py-2 border border-border rounded-md text-sm text-textPrimary"
        onClick={() => setOpen((prev) => !prev)}
        type="button"
      >
        <User className="h-6 w-6 text-textMuted" />
        <span className="text-sm">{label}</span>
        <ChevronDown className={`h-4 w-4 transition duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-40 rounded-lg border border-border bg-white shadow-sm">
          <button
            className="w-full px-4 py-2 text-left text-sm text-textPrimary hover:bg-[color:var(--primary-soft)]"
            type="button"
            onClick={goProfile}
          >
            Profile
          </button>
          <button className="w-full px-4 py-2 text-left text-sm text-textPrimary hover:bg-[color:var(--primary-soft)]" type="button" onClick={logout}>
            Logout
          </button>
        </div>
      )}
    </div>
  );
}
