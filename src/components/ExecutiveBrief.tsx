"use client";

import { ArrowRight, Check, Copy, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatINR, formatQty } from "@/lib/format";
import type { ExpiryRescuePlan, OptimizerResult, SkuAnalysis } from "@/lib/types";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { Tooltip } from "./Tooltip";

type BriefSubTab = "action-plan" | "store-summary";

interface ExecutiveBriefMenuProps {
  storeName: string;
  demandPct?: number;
  leadDelay?: number;
  analyses: SkuAnalysis[];
  optimizer: OptimizerResult;
  rescues: ExpiryRescuePlan[];
  onOpenOptimizer: () => void;
  onOpenRescue: () => void;
}

interface ActionPlanData {
  storeName: string;
  scenarioLine: string | null;
  reorderBullets: string[];
  clearanceBullets: string[];
}

function getActionPlanData({
  storeName,
  demandPct,
  leadDelay,
  optimizer,
  rescues,
}: {
  storeName: string;
  demandPct: number;
  leadDelay: number;
  optimizer: OptimizerResult;
  rescues: ExpiryRescuePlan[];
}): ActionPlanData {
  const demandLabel = demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`;
  const scenarioLine =
    demandPct !== 0 || leadDelay !== 0
      ? `Simulated Scenario: ${demandLabel} demand, +${leadDelay}d lead-time delay`
      : null;

  const reorderBullets: string[] = [];
  if (optimizer.orders.length > 0) {
    for (const order of optimizer.orders.slice(0, 3)) {
      reorderBullets.push(
        `${order.name} (${order.sku}): Order ${formatQty(order.recommendedQty)} units — ${formatINR(order.orderCost)}`,
      );
    }
    if (optimizer.orders.length > 3) {
      reorderBullets.push(
        `+${optimizer.orders.length - 3} more SKU(s) funded (Total PO: ${formatINR(optimizer.spent)})`,
      );
    }
  } else if (optimizer.deferred.length > 0) {
    const topDef = optimizer.deferred[0];
    reorderBullets.push(
      `Unfunded priority: ${topDef.name} (${topDef.sku}) needs ${formatQty(topDef.unfilledQty)} units (${formatINR(topDef.unfilledCost)})`,
    );
  } else {
    reorderBullets.push("All SKUs are above reorder points.");
  }

  const nearExpiry = rescues.filter((plan) => plan.daysToExpiry !== null);
  const clearanceBullets: string[] = [];
  if (nearExpiry.length > 0) {
    for (const plan of nearExpiry.slice(0, 3)) {
      const expLabel =
        plan.daysToExpiry !== null && plan.daysToExpiry < 0
          ? `expired ${Math.abs(plan.daysToExpiry)}d ago`
          : plan.daysToExpiry === 0
            ? "expires today"
            : `${plan.daysToExpiry}d left`;
      clearanceBullets.push(
        `${plan.name} (${plan.sku}, ${expLabel}): ${plan.discountPercent}% markdown on ${formatQty(plan.unitsToClear)} units (~${formatINR(plan.recoverableCash)} recovery)`,
      );
    }
  } else {
    clearanceBullets.push("No batches expiring within 30 days.");
  }

  return { storeName, scenarioLine, reorderBullets, clearanceBullets };
}

function formatActionSummaryText(plan: ActionPlanData): string {
  const lines: string[] = [`*StockSense Pro — Daily Action Summary*`, `Store: ${plan.storeName}`];
  if (plan.scenarioLine) {
    lines.push(plan.scenarioLine);
  }
  lines.push("");
  lines.push("*Top Priority Reorders:*");
  for (const bullet of plan.reorderBullets) {
    lines.push(`- ${bullet}`);
  }
  lines.push("");
  lines.push("*Urgent Near-Expiry Clearances:*");
  for (const bullet of plan.clearanceBullets) {
    lines.push(`- ${bullet}`);
  }
  return lines.join("\n");
}

function formatStoreSummaryText({
  storeName,
  simulatorLabel,
  snapshot,
}: {
  storeName: string;
  simulatorLabel: string;
  snapshot: {
    totalInventoryValue: number;
    critical: number;
    warning: number;
    healthy: number;
    overstock: number;
    nearExpiry: number;
    profitProtected: number;
    dailyProfitAtRisk: number;
  };
}): string {
  return [
    `*StockSense Pro — Store Summary*`,
    `Store: ${storeName}`,
    `Scenario: ${simulatorLabel}`,
    `Total Inventory Value: ${formatINR(snapshot.totalInventoryValue)}`,
    `Status Breakdown: ${snapshot.critical} Critical · ${snapshot.warning} Warning · ${snapshot.healthy} Healthy · ${snapshot.overstock} Overstock · ${snapshot.nearExpiry} Near-Expiry`,
    `Profit Protected: ${formatINR(snapshot.profitProtected)}`,
    `Daily Profit at Risk: ${formatINR(snapshot.dailyProfitAtRisk)}/d`,
  ].join("\n");
}

export function ExecutiveBriefMenu({
  storeName,
  demandPct = 0,
  leadDelay = 0,
  analyses,
  optimizer,
  rescues,
  onOpenOptimizer,
  onOpenRescue,
}: ExecutiveBriefMenuProps) {
  const [open, setOpen] = useState(false);
  const [subTab, setSubTab] = useState<BriefSubTab>("action-plan");
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useDialogFocus(open, dialogRef, () => setOpen(false));

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const actionPlan = useMemo(
    () => getActionPlanData({ storeName, demandPct, leadDelay, optimizer, rescues }),
    [storeName, demandPct, leadDelay, optimizer, rescues],
  );

  const storeSnapshot = useMemo(() => {
    let totalInventoryValue = 0;
    let critical = 0;
    let warning = 0;
    let healthy = 0;
    let overstock = 0;
    let nearExpiry = 0;
    let dailyProfitAtRisk = 0;

    for (const row of analyses) {
      totalInventoryValue += row.inventoryValue;
      dailyProfitAtRisk += row.dailyProfitAtRisk;
      if (row.isNearExpiry) nearExpiry += 1;
      if (row.stockRiskStatus === "Critical") critical += 1;
      else if (row.stockRiskStatus === "Warning") warning += 1;
      else if (row.stockRiskStatus === "Healthy") healthy += 1;
      else if (row.stockRiskStatus === "Overstock") overstock += 1;
    }

    return {
      totalInventoryValue,
      critical,
      warning,
      healthy,
      overstock,
      nearExpiry,
      profitProtected: optimizer.totalProfitProtected,
      dailyProfitAtRisk,
    };
  }, [analyses, optimizer.totalProfitProtected]);

  const simulatorActive = demandPct !== 0 || leadDelay !== 0;
  const simulatorLabel = simulatorActive
    ? `Simulated (${demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`} demand, +${leadDelay}d delay)`
    : "Baseline (0% demand, +0d delay)";

  async function handleCopySummary() {
    const text =
      subTab === "action-plan"
        ? formatActionSummaryText(actionPlan)
        : formatStoreSummaryText({ storeName, simulatorLabel, snapshot: storeSnapshot });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  const hasUrgentAction = Boolean(
    optimizer.orders[0] || optimizer.deferred[0] || rescues.some((plan) => plan.daysToExpiry !== null),
  );

  function selectSubTab(next: BriefSubTab) {
    setSubTab(next);
    setCopied(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <Tooltip content="Open live Executive Action Brief & Store Summary." side="bottom" align="end">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Executive Action Brief"
          className={`relative inline-flex items-center justify-center rounded-lg border px-2.5 py-2 text-sm font-medium transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
            open
              ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-[#6366F1] dark:bg-indigo-950/60 dark:text-indigo-300"
              : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50 dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-slate-700"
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
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Executive Action Brief"
          tabIndex={-1}
          className="animate-ss-pop absolute right-0 top-full z-50 mt-2 w-[min(92vw,400px)] rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xl dark:border-[#374151] dark:bg-[#1F2937]"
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
                  Live brief &amp; WhatsApp action checklist
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Executive Action Brief"
              className="rounded-md p-1 text-slate-400 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 hover:text-slate-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Executive brief sections"
            className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 dark:border-[#374151] dark:bg-[#111827]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "action-plan"}
              onClick={() => selectSubTab("action-plan")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                subTab === "action-plan"
                  ? "bg-white text-[#4F46E5] shadow-xs dark:bg-[#1F2937] dark:text-indigo-300"
                  : "text-slate-600 hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-[#F3F4F6]"
              }`}
            >
              Action Plan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "store-summary"}
              onClick={() => selectSubTab("store-summary")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                subTab === "store-summary"
                  ? "bg-white text-[#4F46E5] shadow-xs dark:bg-[#1F2937] dark:text-indigo-300"
                  : "text-slate-600 hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-[#F3F4F6]"
              }`}
            >
              Store Summary
            </button>
          </div>

          {subTab === "action-plan" ? (
            <div
              role="tabpanel"
              aria-label="Action Plan"
              className="animate-tab-fade mt-3 space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
            >
              <div className="border-b border-[#E2E8F0] pb-2 dark:border-[#374151]">
                <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Store: {actionPlan.storeName}</p>
                {actionPlan.scenarioLine && (
                  <p className="mt-0.5 font-medium text-amber-700 dark:text-amber-300">{actionPlan.scenarioLine}</p>
                )}
              </div>

              <div>
                <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Top Priority Reorders:</p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700 dark:text-gray-300">
                  {actionPlan.reorderBullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-[#E2E8F0] pt-2 dark:border-[#374151]">
                <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Urgent Near-Expiry Clearances:</p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700 dark:text-gray-300">
                  {actionPlan.clearanceBullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div
              role="tabpanel"
              aria-label="Store Summary"
              className="animate-tab-fade mt-3 space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#E2E8F0] pb-2 dark:border-[#374151]">
                <span className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">{storeName}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    simulatorActive
                      ? "bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                      : "bg-slate-200 text-slate-700 dark:bg-[#1F2937] dark:text-gray-300"
                  }`}
                >
                  {simulatorLabel}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 dark:border-[#374151] dark:bg-[#1F2937]">
                <span className="text-slate-500 dark:text-gray-400">Total Inventory Value</span>
                <span className="text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                  {formatINR(storeSnapshot.totalInventoryValue)}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-center">
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-1 py-1.5 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">
                    {storeSnapshot.critical}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400">Critical</p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-1 py-1.5 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {storeSnapshot.warning}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400">Warning</p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-1 py-1.5 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {storeSnapshot.healthy}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400">Healthy</p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-1 py-1.5 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-sm font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {storeSnapshot.overstock}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400">Overstock</p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-1 py-1.5 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-sm font-semibold tabular-nums text-orange-600 dark:text-orange-400">
                    {storeSnapshot.nearExpiry}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400">Expiry</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-[11px] text-slate-500 dark:text-gray-400">Profit Protected</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatINR(storeSnapshot.profitProtected)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 dark:border-[#374151] dark:bg-[#1F2937]">
                  <p className="text-[11px] text-slate-500 dark:text-gray-400">Profit at Risk</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">
                    {formatINR(storeSnapshot.dailyProfitAtRisk)}/d
                  </p>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopySummary}
            className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
              copied
                ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-indigo-500/50 dark:hover:bg-gray-800"
            }`}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ) : (
              <Copy className="h-3.5 w-3.5 shrink-0 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
            )}
            <span aria-live="polite">
              {copied ? "Copied ✓" : subTab === "action-plan" ? "Copy Action Plan" : "Copy Store Summary"}
            </span>
          </button>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenOptimizer();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 py-2 text-xs font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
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
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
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
