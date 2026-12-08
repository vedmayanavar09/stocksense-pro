"use client";

import { AlertTriangle, ArrowRight, ChevronRight, IndianRupee, Package, ShieldCheck, X } from "lucide-react";
import { useRef } from "react";
import { formatDays, formatINR, formatQty } from "@/lib/format";
import type { DatasetId, ExpiryRescuePlan, KpiSummary, OptimizerResult, SkuAnalysis } from "@/lib/types";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { NearExpiryBadge, StatusPill } from "./StatusPill";
import { MetricTooltip } from "./Tooltip";

export type KpiCardKey = "inventory" | "alerts" | "risk" | "profit";

interface KpiRowProps {
  datasetId: DatasetId;
  mounted?: boolean;
  kpis: KpiSummary;
  activeDrawer: KpiCardKey | null;
  onSelectCard: (key: KpiCardKey | null) => void;
  analyses: SkuAnalysis[];
  rescues: ExpiryRescuePlan[];
  optimizer: OptimizerResult;
  onJumpToOverviewLowStock: () => void;
  onJumpToOverviewAll: () => void;
  onJumpToRescue: () => void;
  onJumpToOptimizer: () => void;
}

export function KpiRow({
  datasetId,
  mounted = true,
  kpis,
  activeDrawer,
  onSelectCard,
  analyses,
  rescues,
  optimizer,
  onJumpToOverviewLowStock,
  onJumpToOverviewAll,
  onJumpToRescue,
  onJumpToOptimizer,
}: KpiRowProps) {
  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocus(activeDrawer !== null, drawerRef, () => onSelectCard(null));

  const cards: Array<{
    key: KpiCardKey;
    label: string;
    tip: string;
    value: string;
    hint: string;
    icon: typeof Package;
    accent: string;
    iconTint: string;
  }> = [
    {
      key: "inventory",
      label: "Total inventory value",
      tip: "Total purchase cost value (current stock × unit cost) across all SKUs on hand.",
      value: formatINR(kpis.inventoryValue),
      hint: `${kpis.skuCount} SKUs on hand`,
      icon: Package,
      accent: "border-l-[#4F46E5] dark:border-l-[#6366F1]",
      iconTint: "text-[#4F46E5] dark:text-indigo-400",
    },
    {
      key: "alerts",
      label: "Critical stockout alerts",
      tip: "SKUs whose days of stock cover are shorter than the adjusted supplier lead time.",
      value: String(kpis.criticalCount),
      hint:
        kpis.warningCount === 1
          ? "1 more SKU is below its reorder point"
          : `${kpis.warningCount} more SKUs are below their reorder point`,
      icon: AlertTriangle,
      accent:
        kpis.criticalCount > 0
          ? "border-l-red-500 dark:border-l-red-500"
          : "border-l-emerald-500 dark:border-l-emerald-500",
      iconTint: kpis.criticalCount > 0 ? "text-red-500" : "text-emerald-500",
    },
    {
      key: "risk",
      label: "Capital at expiry / dead-stock risk",
      tip: "Cost value locked in near-expiry batches (≤30 days) or excess cover above 60 days.",
      value: formatINR(kpis.capitalAtRisk),
      hint: kpis.rescueCount === 1 ? "1 clearance action" : `${kpis.rescueCount} clearance actions`,
      icon: IndianRupee,
      accent:
        kpis.capitalAtRisk > 0
          ? "border-l-amber-500 dark:border-l-amber-500"
          : "border-l-emerald-500 dark:border-l-emerald-500",
      iconTint: kpis.capitalAtRisk > 0 ? "text-amber-500" : "text-emerald-500",
    },
    {
      key: "profit",
      label: "Profit protected by optimizer",
      tip: "Total gross profit defended by the funded purchase order within your current restock budget.",
      value: formatINR(kpis.profitProtected),
      hint: `Spending ${formatINR(kpis.budgetSpent)} of the restock budget`,
      icon: ShieldCheck,
      accent: "border-l-blue-600 dark:border-l-blue-500",
      iconTint: "text-blue-600 dark:text-blue-400",
    },
  ];

  const sortedByValue = [...analyses].sort((a, b) => b.inventoryValue - a.inventoryValue);
  const lowStockRows = [...analyses]
    .filter((row) => row.stockRiskStatus === "Critical" || row.stockRiskStatus === "Warning")
    .sort((a, b) => {
      if (a.stockRiskStatus !== b.stockRiskStatus) {
        return a.stockRiskStatus === "Critical" ? -1 : 1;
      }
      return (a.daysUntilStockout ?? 999) - (b.daysUntilStockout ?? 999);
    });

  return (
    <>
      <section
        key={mounted ? datasetId : "initial"}
        aria-label="KPI summary"
        className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {cards.map((card, index) => {
          const Icon = card.icon;
          const selected = activeDrawer === card.key;
          return (
            <div
              key={mounted ? `${datasetId}-${index}` : `initial-${index}`}
              className={mounted ? "animate-kpi-cascade" : "opacity-0 motion-reduce:opacity-100"}
              style={mounted ? { animationDelay: `${index * 100}ms` } : undefined}
            >
              <button
                type="button"
                onClick={() => onSelectCard(selected ? null : card.key)}
                onMouseMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
                  event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
                }}
                aria-expanded={selected}
                className={`kpi-spotlight group h-full w-full cursor-pointer rounded-2xl border border-[#E2E8F0] border-l-4 bg-white p-4 text-left shadow-card transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:-translate-y-1 hover:border-indigo-300/80 hover:shadow-md active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-indigo-500/50 ${card.accent} ${
                  selected ? "ring-2 ring-[#4F46E5] dark:ring-[#6366F1]" : ""
                }`}
              >
                <div className="relative z-10 flex items-center justify-between gap-2 text-sm font-medium text-slate-600 dark:text-gray-300">
                  <span className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${card.iconTint}`} aria-hidden />
                    <MetricTooltip label={card.label} tip={card.tip} side="bottom" align="start" />
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-gray-400"
                    aria-hidden
                  />
                </div>
                <p className="relative z-10 mt-3 text-2xl font-semibold tabular-nums tracking-tight text-[#0F172A] dark:text-[#F3F4F6]">
                  {card.value}
                </p>
                <div className="relative z-10 mt-1 flex items-center justify-between gap-2">
                  <p className="text-sm text-slate-500 dark:text-gray-400">{card.hint}</p>
                  <span className="text-xs font-medium text-[#4F46E5] opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none dark:text-indigo-300">
                    Breakdown
                  </span>
                </div>
              </button>
            </div>
          );
        })}
      </section>

      {activeDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) onSelectCard(null);
          }}
        >
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="kpi-drawer-title"
            tabIndex={-1}
            className="animate-ss-slide-right flex h-full w-full max-w-xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl dark:border-[#374151] dark:bg-[#1F2937]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4 dark:border-[#374151]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
                  KPI Breakdown
                </p>
                <h2 id="kpi-drawer-title" className="mt-0.5 text-lg font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  {activeDrawer === "inventory" && `Total Inventory Value · ${formatINR(kpis.inventoryValue)}`}
                  {activeDrawer === "alerts" &&
                    `Low Stock Alerts · ${kpis.criticalCount} Critical, ${kpis.warningCount} Warning`}
                  {activeDrawer === "risk" && `Capital at Risk · ${formatINR(kpis.capitalAtRisk)}`}
                  {activeDrawer === "profit" && `Profit Protected · ${formatINR(kpis.profitProtected)}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectCard(null)}
                aria-label="Close KPI breakdown drawer"
                className="rounded-lg p-1.5 text-slate-500 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {activeDrawer === "inventory" && (
                <div className="space-y-2.5">
                  {sortedByValue.map((row) => (
                    <div
                      key={row.sku.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-gray-400">
                            {row.sku.sku}
                          </span>
                          <StatusPill status={row.stockRiskStatus} />
                          {row.isNearExpiry && <NearExpiryBadge daysToExpiry={row.daysToExpiry} />}
                        </div>
                        <p className="truncate text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">
                          {row.sku.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-gray-400">
                          {formatQty(row.sku.currentStock)} units × {formatINR(row.sku.unitCost)}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                        {formatINR(row.inventoryValue)}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {activeDrawer === "alerts" && (
                <div className="space-y-2.5">
                  {lowStockRows.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-sm text-slate-600 dark:border-[#374151] dark:text-gray-300">
                      No Critical or Warning low-stock SKUs right now.
                    </p>
                  ) : (
                    lowStockRows.map((row) => (
                      <div
                        key={row.sku.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-gray-400">
                              {row.sku.sku}
                            </span>
                            <StatusPill status={row.stockRiskStatus} />
                            {row.isNearExpiry && <NearExpiryBadge daysToExpiry={row.daysToExpiry} />}
                          </div>
                          <p className="mt-1 text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">
                            {row.sku.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-gray-400">
                            Stock {formatQty(row.sku.currentStock)} · ROP {formatQty(Math.ceil(row.reorderPoint))} · Cover{" "}
                            {formatDays(row.daysUntilStockout)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">
                            {formatINR(row.dailyProfitAtRisk)}/d
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-gray-400">at risk</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeDrawer === "risk" && (
                <div className="space-y-2.5">
                  {rescues.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-sm text-slate-600 dark:border-[#374151] dark:text-gray-300">
                      No capital is currently locked in near-expiry or dead-stock SKUs.
                    </p>
                  ) : (
                    rescues.map((plan) => (
                      <div
                        key={plan.skuId}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-gray-400">
                              {plan.sku}
                            </span>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                              {plan.discountPercent}% off
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">{plan.name}</p>
                          <p className="text-xs text-slate-500 dark:text-gray-400">
                            Clear {formatQty(plan.unitsToClear)} units · Recover {formatINR(plan.recoverableCash)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                            {formatINR(plan.lockedCapital)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-gray-400">locked</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeDrawer === "profit" && (
                <div className="space-y-3">
                  {optimizer.orders.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-sm text-slate-600 dark:border-[#374151] dark:text-gray-300">
                      No purchase order lines funded at the current budget ({formatINR(optimizer.budget)}).
                    </p>
                  ) : (
                    optimizer.orders.map((order) => (
                      <div
                        key={order.skuId}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-gray-400">
                              {order.sku}
                            </span>
                            <StatusPill status={order.riskStatus} />
                          </div>
                          <p className="mt-1 text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">{order.name}</p>
                          <p className="text-xs text-slate-500 dark:text-gray-400">
                            Buy {formatQty(order.recommendedQty)} units · Spend {formatINR(order.orderCost)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            +{formatINR(order.profitProtected)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-gray-400">protected</p>
                        </div>
                      </div>
                    ))
                  )}
                  {optimizer.deferred.length > 0 && (
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {optimizer.deferred.length} additional item(s) remain partially or fully deferred under the current{" "}
                      {formatINR(optimizer.budget)} budget.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] px-5 py-4 dark:border-[#374151]">
              <button
                type="button"
                onClick={() => onSelectCard(null)}
                className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeDrawer;
                  onSelectCard(null);
                  if (target === "alerts") onJumpToOverviewLowStock();
                  else if (target === "risk") onJumpToRescue();
                  else if (target === "profit") onJumpToOptimizer();
                  else onJumpToOverviewAll();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
              >
                {activeDrawer === "inventory" && "Open Portfolio Overview"}
                {activeDrawer === "alerts" && "Open Low-Stock View"}
                {activeDrawer === "risk" && "Open Expiry & Dead-Stock Rescue"}
                {activeDrawer === "profit" && "Open Budget Optimizer"}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
