"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect } from "react";

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AppError({ error, reset }: AppErrorProps) {
  useEffect(() => {
    console.error("StockSense Pro runtime error:", error);
  }, [error]);

  function handleResetAndReload() {
    reset();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-10 text-[#0F172A] dark:bg-[#111827] dark:text-[#F3F4F6]">
      <section
        role="alert"
        aria-labelledby="error-boundary-title"
        className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-card dark:border-[#374151] dark:bg-[#1F2937]"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-xl bg-red-50 p-2.5 text-red-600 dark:bg-red-950/60 dark:text-red-400">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4F46E5] dark:text-indigo-400">
              StockSense Pro
            </p>
            <h1 id="error-boundary-title" className="mt-1 text-lg font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
              Something went wrong
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-gray-300">
              An unexpected error interrupted the workspace. Your saved inventory settings remain intact—try resetting
              the view or reloading the page.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#374151]">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:bg-gray-800"
          >
            Reload Page
          </button>
          <button
            type="button"
            onClick={handleResetAndReload}
            className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-indigo-700 motion-reduce:transition-none dark:bg-[#6366F1] dark:hover:bg-indigo-500"
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
            Reset / Reload
          </button>
        </div>
      </section>
    </div>
  );
}
