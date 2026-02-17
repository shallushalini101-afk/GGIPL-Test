"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export default function GlobalError({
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
    if (!raw) return "A critical error occurred while rendering the application.";
    return raw;
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAFAFA] text-[#111111]">
        <div className="min-h-screen flex items-center justify-center px-6">
          <div className="w-full max-w-xl rounded-lg border border-[#DDDDDD] bg-white shadow-sm p-8">
            <div className="text-xs font-semibold uppercase tracking-wider text-red-600">Application Error</div>
            <h1 className="mt-2 text-2xl font-semibold">Something broke</h1>
            <p className="mt-3 text-sm text-[#6B6B6B]">{message}</p>
            <p className="mt-2 text-xs text-[#6B6B6B]">Going back automatically in {seconds}s.</p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-black text-white border border-black hover:bg-gray-900 transition duration-150 text-sm font-medium"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-blue-600 text-white border border-blue-600 hover:bg-blue-700 transition duration-150 text-sm font-medium"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
