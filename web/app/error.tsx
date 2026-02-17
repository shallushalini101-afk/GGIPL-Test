"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(5);

  useEffect(() => {
    const backTimer = setTimeout(() => router.back(), 5000);
    const refreshTimer = setInterval(() => {
      router.refresh();
    }, 3000);
    const tickTimer = setInterval(() => {
      setSeconds((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);
    return () => {
      clearTimeout(backTimer);
      clearInterval(refreshTimer);
      clearInterval(tickTimer);
    };
  }, [router]);

  const message = useMemo(() => {
    const raw = String(error?.message || "").trim();
    if (!raw) return "Something went wrong while loading this page.";
    return raw;
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-xl rounded-lg border border-border bg-white shadow-sm p-8">
        <div className="text-xs font-semibold uppercase tracking-wider text-red-600">Unexpected Error</div>
        <h1 className="mt-2 text-2xl font-semibold text-textPrimary">This page crashed</h1>
        <p className="mt-3 text-sm text-textMuted">{message}</p>
        <p className="mt-2 text-xs text-textMuted">Going back automatically in {seconds}s.</p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn-black" type="button" onClick={() => router.back()}>
            Go Back
          </button>
          <button className="btn-action btn-action-view" type="button" onClick={reset}>
            Try Again
          </button>
        </div>
      </div>
    </div>
  );
}
