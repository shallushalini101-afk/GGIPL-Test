"use client";

import { useRouter } from "next/navigation";

export function AppIcon() {
  const router = useRouter();

  function goHome() {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
      router.push("/dashboard");
      return;
    }
    router.push("/login");
  }

  return (
    <button
      type="button"
      onClick={goHome}
      className="flex items-center gap-3 text-xl font-bold text-textPrimary"
      aria-label="GG Instruments Pvt Ltd"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#0F172A] text-white shadow-sm">
        <span className="text-sm font-black tracking-tight">GG</span>
      </span>
      <span className="text-[#0F172A]">GG Instruments Pvt Ltd</span>
    </button>
  );
}
