"use client";

import { ArrowRight, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatINR, formatQty } from "@/lib/format";
import type { ExpiryRescuePlan, OptimizerResult, SkuAnalysis } from "@/lib/types";
import { Tooltip } from "./Tooltip";

interface ExecutiveBriefMenuProps {
  analyses: SkuAnalysis[];
  optimizer: OptimizerResult;
  rescues: ExpiryRescuePlan[];
  onOpenOptimizer: () => void;
  onOpenRescue: () => void;
}

export function ExecutiveBriefMenu({
  analyses,
  optimizer,
  rescues,
  onOpenOptimizer,
  onOpenRescue,
}: ExecutiveBriefMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const topOrder = optimizer.orders[0];
  const topDeferred = optimizer.deferred[0];
  const criticalCount = analyses.filter((row) => row.stockRiskStatus === "Critical").length;

  let reorderSentence: string;
  if (topOrder) {
    reorderSentence = `Immediate reorder priority: allocate ${formatINR(topOrder.orderCost)} for ${formatQty(topOrder.recommendedQty)} units of ${topOrder.name} (${topOrder.sku}) to protect ${formatINR(topOrder.profitProtected)} in margin.`;
  } else if (topDeferred) {
    reorderSentence = `Immediate reorder priority: ${criticalCount > 0 ? `${criticalCount} critical SKU(s) need restocking` : "at-risk SKUs need restocking"}, starting with ${topDeferred.name} (${topDeferred.sku}), though the current budget cannot fund a full unit yet.`;
  } else {
    reorderSentence =
      "Immediate reorder priority: stock cover is healthy across all active SKUs with no critical or warning shortfalls.";
  }

  const expiryFirst = rescues.find((plan) => plan.daysToExpiry !== null);
  const topClearance = expiryFirst ?? rescues[0];

  let rescueSentence: string;
  if (topClearance) {
    const reasonTag =
      topClearance.daysToExpiry !== null
        ? topClearance.daysToExpiry < 0
          ? `expired ${Math.abs(topClearance.daysToExpiry)}d ago`
          : topClearance.daysToExpiry === 0
            ? "expires today"
            : `expires in ${topClearance.daysToExpiry}d`
        : "carries excess dead stock";
    rescueSentence = `Top clearance action: mark down ${topClearance.name} (${topClearance.sku}, ${reasonTag}) by ${topClearance.discountPercent}% across ${formatQty(topClearance.unitsToClear)} units to recover ~${formatINR(topClearance.recoverableCash)}.`;
  } else {
    rescueSentence = "Top clearance action: no batches are nearing expiry or exceeding the 60-day cover ceiling.";
  }

  const hasUrgentAction = Boolean(topOrder || topDeferred || topClearance);

  return (
    <div ref={containerRef} className="relative">
      <Tooltip content="Open live 2-sentence Executive Action Brief with quick actions." side="bottom" align="end">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Executive Action Brief"
          className={`relative inline-flex items-center justify-center rounded-lg border px-2.5 py-2 text-sm font-medium transition-colors duration-200 ease-out motion-reduce:transition-none ${
            open
              ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-[#6366F1] dark:bg-indigo-950/60 dark:text-indigo-300"
              : "border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50 dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:bg-slate-700"
          }`}
        >
          <Sparkles className="h-4 w-4 text-[#4F46E5] dark:text-[#818CF8]" aria-hidden />
          <span className="ml-1.5 hidden text-xs font-semibold md:inline">Brief</span>
          {hasUrgentAction && (
            <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5" aria-hidden>
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#4F46E5] ring-2 ring-white dark:bg-[#6366F1] dark:ring-[#111827]" />
            </span>
          )}
        </button>
      </Tooltip>

      {open && (
        <div
          role="dialog"
          aria-label="Executive Action Brief"
          className="animate-ss-pop absolute right-0 top-full z-50 mt-2 w-[min(92vw,380px)] rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xl dark:border-[#374151] dark:bg-[#1F2937]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#4F46E5] p-1.5 text-white dark:bg-[#6366F1]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
                  Executive Action Brief
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400">
                  Live summary for current simulator state
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Executive Action Brief"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]">
            <p>{reorderSentence}</p>
            <p className="border-t border-[#E2E8F0] pt-2 dark:border-[#374151]">{rescueSentence}</p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenOptimizer();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 py-2 text-xs font-semibold text-white transition-colors duration-200 ease-out hover:bg-indigo-700 motion-reduce:transition-none dark:bg-[#6366F1] dark:hover:bg-indigo-500"
            >
              Budget Optimizer
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenRescue();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:bg-gray-800"
            >
              Expiry Rescue
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
