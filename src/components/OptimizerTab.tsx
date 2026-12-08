"use client";

import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  IndianRupee,
  Minus,
  Plus,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatINR, formatNumber, formatQty } from "@/lib/format";
import type {
  DeferredRecommendation,
  OptimizerResult,
  ReorderRecommendation,
  SkuAnalysis,
} from "@/lib/types";
import { AbcBadge, NearExpiryBadge, StatusPill } from "./StatusPill";
import { HeaderTooltip, MetricTooltip, Tooltip } from "./Tooltip";

interface OptimizerTabProps {
  optimizer: OptimizerResult;
  analyses?: SkuAnalysis[];
  budget: number;
  defaultBudget: number;
  nearExpiryById?: Map<string, number | null>;
  onBudgetChange: (value: number) => void;
  onExportPurchaseOrder: (orders?: ReorderRecommendation[]) => void;
  onExportDeferred: (rows?: DeferredRecommendation[]) => void;
}

interface EffectiveOrderRow extends ReorderRecommendation {
  optimalQty: number;
  currentQty: number;
  unitCostPaise: number;
  unitMarginPaise: number;
  isForceIncluded: boolean;
}

interface SwapLeg {
  skuId: string;
  sku: string;
  name: string;
  fromQty: number;
  toQty: number;
  freedCash: number;
  profitDelta: number;
  profitPerRupee: number;
  action: "skip" | "trim";
}

interface SmartSwapPlan {
  targetSkuId: string;
  targetSku: string;
  targetName: string;
  fromQty: number;
  targetQty: number;
  fullIdealQty: number;
  additionalQty: number;
  additionalCost: number;
  additionalProfit: number;
  deficit: number;
  swaps: SwapLeg[];
  totalFreed: number;
  afterSwapSpent: number;
  afterSwapRemaining: number;
  netProfitDelta: number;
  exceedsSingleBudget: boolean;
}

function getUnitMetricsPaise(
  skuId: string,
  order: ReorderRecommendation | undefined,
  deferred: DeferredRecommendation | undefined,
  analysis: SkuAnalysis | undefined,
): { unitCostPaise: number; unitMarginPaise: number; profitPerRupee: number } {
  if (analysis) {
    const unitCostPaise = Math.max(0, Math.round(analysis.sku.unitCost * 100));
    const unitMarginPaise = Math.max(0, Math.round(analysis.sku.sellingPrice * 100) - unitCostPaise);
    const ratio = unitCostPaise > 0 ? unitMarginPaise / unitCostPaise : unitMarginPaise > 0 ? Number.POSITIVE_INFINITY : 0;
    return { unitCostPaise, unitMarginPaise, profitPerRupee: ratio };
  }
  if (order) {
    const unitCostPaise = Math.max(0, Math.round(order.unitCost * 100));
    const unitMarginPaise =
      order.recommendedQty > 0 ? Math.max(0, Math.round((order.profitProtected * 100) / order.recommendedQty)) : 0;
    return { unitCostPaise, unitMarginPaise, profitPerRupee: order.profitPerRupee };
  }
  if (deferred && deferred.unfilledQty > 0) {
    const unitCostPaise = Math.max(0, Math.round((deferred.unfilledCost * 100) / deferred.unfilledQty));
    const unitMarginPaise = Math.max(0, Math.round((deferred.profitLeftUnprotected * 100) / deferred.unfilledQty));
    const ratio = unitCostPaise > 0 ? unitMarginPaise / unitCostPaise : unitMarginPaise > 0 ? Number.POSITIVE_INFINITY : 0;
    return { unitCostPaise, unitMarginPaise, profitPerRupee: ratio };
  }
  return { unitCostPaise: 0, unitMarginPaise: 0, profitPerRupee: 0 };
}

function buildSmartSwapPlan(params: {
  targetDeferred: DeferredRecommendation;
  existingOrder: ReorderRecommendation | undefined;
  analysis: SkuAnalysis | undefined;
  effectiveOrders: EffectiveOrderRow[];
  qtyOverrides: Record<string, number>;
  budget: number;
  liveSpentPaise: number;
}): SmartSwapPlan | null {
  const { targetDeferred, existingOrder, analysis, effectiveOrders, qtyOverrides, budget, liveSpentPaise } = params;

  const { unitCostPaise, unitMarginPaise } = getUnitMetricsPaise(
    targetDeferred.skuId,
    existingOrder,
    targetDeferred,
    analysis,
  );
  const fullIdealQty = existingOrder ? existingOrder.idealQty : targetDeferred.unfilledQty;
  const fromQty = qtyOverrides[targetDeferred.skuId] ?? (existingOrder ? existingOrder.recommendedQty : 0);

  if (fromQty >= fullIdealQty) return null;

  const safeBudget = Number.isFinite(budget) ? Math.max(0, budget) : 0;
  const budgetPaise = Math.floor(safeBudget * 100 + 1e-9);

  if (unitCostPaise > budgetPaise) {
    const additionalQty = fullIdealQty - fromQty;
    return {
      targetSkuId: targetDeferred.skuId,
      targetSku: targetDeferred.sku,
      targetName: targetDeferred.name,
      fromQty,
      targetQty: fromQty,
      fullIdealQty,
      additionalQty,
      additionalCost: (additionalQty * unitCostPaise) / 100,
      additionalProfit: (additionalQty * unitMarginPaise) / 100,
      deficit: Math.max(0, (liveSpentPaise + additionalQty * unitCostPaise - budgetPaise) / 100),
      swaps: [],
      totalFreed: 0,
      afterSwapSpent: liveSpentPaise / 100,
      afterSwapRemaining: Math.max(0, (budgetPaise - liveSpentPaise) / 100),
      netProfitDelta: 0,
      exceedsSingleBudget: true,
    };
  }

  const maxAffordableTotal = unitCostPaise === 0 ? fullIdealQty : Math.floor(budgetPaise / unitCostPaise);
  const targetQty = Math.min(fullIdealQty, maxAffordableTotal);
  if (targetQty <= fromQty) {
    const additionalQty = fullIdealQty - fromQty;
    return {
      targetSkuId: targetDeferred.skuId,
      targetSku: targetDeferred.sku,
      targetName: targetDeferred.name,
      fromQty,
      targetQty: fromQty,
      fullIdealQty,
      additionalQty,
      additionalCost: (additionalQty * unitCostPaise) / 100,
      additionalProfit: (additionalQty * unitMarginPaise) / 100,
      deficit: Math.max(0, (liveSpentPaise + additionalQty * unitCostPaise - budgetPaise) / 100),
      swaps: [],
      totalFreed: 0,
      afterSwapSpent: liveSpentPaise / 100,
      afterSwapRemaining: Math.max(0, (budgetPaise - liveSpentPaise) / 100),
      netProfitDelta: 0,
      exceedsSingleBudget: true,
    };
  }

  const additionalQty = targetQty - fromQty;
  const additionalCostPaise = additionalQty * unitCostPaise;
  const deficitPaise = Math.max(0, liveSpentPaise + additionalCostPaise - budgetPaise);
  if (deficitPaise <= 0) return null;

  const swapCandidates = effectiveOrders
    .filter((row) => row.skuId !== targetDeferred.skuId && row.currentQty > 0 && row.unitCostPaise > 0)
    .sort((a, b) => {
      const aInf = !Number.isFinite(a.profitPerRupee);
      const bInf = !Number.isFinite(b.profitPerRupee);
      if (aInf !== bInf) return aInf ? 1 : -1;
      if (a.profitPerRupee !== b.profitPerRupee) return a.profitPerRupee - b.profitPerRupee;
      if (a.profitProtected !== b.profitProtected) return a.profitProtected - b.profitProtected;
      return a.sku.localeCompare(b.sku);
    });

  let stillNeededPaise = deficitPaise;
  let totalFreedPaise = 0;
  const swaps: SwapLeg[] = [];

  for (const cand of swapCandidates) {
    if (stillNeededPaise <= 0) break;
    const unitsToCut = Math.min(cand.currentQty, Math.ceil(stillNeededPaise / cand.unitCostPaise));
    if (unitsToCut <= 0) continue;
    const toQty = cand.currentQty - unitsToCut;
    const freedPaise = unitsToCut * cand.unitCostPaise;
    const profitDelta = -((unitsToCut * cand.unitMarginPaise) / 100);
    stillNeededPaise -= freedPaise;
    totalFreedPaise += freedPaise;
    swaps.push({
      skuId: cand.skuId,
      sku: cand.sku,
      name: cand.name,
      fromQty: cand.currentQty,
      toQty,
      freedCash: freedPaise / 100,
      profitDelta,
      profitPerRupee: cand.profitPerRupee,
      action: toQty === 0 ? "skip" : "trim",
    });
  }

  const additionalProfit = (additionalQty * unitMarginPaise) / 100;
  const afterSwapSpentPaise = Math.max(0, liveSpentPaise - totalFreedPaise + additionalCostPaise);
  const netProfitDelta = additionalProfit + swaps.reduce((sum, leg) => sum + leg.profitDelta, 0);

  return {
    targetSkuId: targetDeferred.skuId,
    targetSku: targetDeferred.sku,
    targetName: targetDeferred.name,
    fromQty,
    targetQty,
    fullIdealQty,
    additionalQty,
    additionalCost: additionalCostPaise / 100,
    additionalProfit,
    deficit: deficitPaise / 100,
    swaps,
    totalFreed: totalFreedPaise / 100,
    afterSwapSpent: afterSwapSpentPaise / 100,
    afterSwapRemaining: Math.max(0, (budgetPaise - afterSwapSpentPaise) / 100),
    netProfitDelta,
    exceedsSingleBudget: false,
  };
}

export function OptimizerTab({
  optimizer,
  analyses,
  budget,
  defaultBudget,
  nearExpiryById,
  onBudgetChange,
  onExportPurchaseOrder,
  onExportDeferred,
}: OptimizerTabProps) {
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [swapTargetSkuId, setSwapTargetSkuId] = useState<string | null>(null);

  useEffect(() => {
    setQtyOverrides({});
    setSwapTargetSkuId(null);
  }, [optimizer]);

  const analysisById = useMemo(() => {
    const map = new Map<string, SkuAnalysis>();
    if (analyses) {
      for (const row of analyses) {
        map.set(row.sku.id, row);
      }
    }
    return map;
  }, [analyses]);

  const ordersById = useMemo(() => {
    const map = new Map<string, ReorderRecommendation>();
    for (const order of optimizer.orders) {
      map.set(order.skuId, order);
    }
    return map;
  }, [optimizer.orders]);

  const deferredById = useMemo(() => {
    const map = new Map<string, DeferredRecommendation>();
    for (const item of optimizer.deferred) {
      map.set(item.skuId, item);
    }
    return map;
  }, [optimizer.deferred]);

  const effectiveOrders = useMemo<EffectiveOrderRow[]>(() => {
    const rows: EffectiveOrderRow[] = optimizer.orders.map((order) => {
      const analysis = analysisById.get(order.skuId);
      const deferredItem = deferredById.get(order.skuId);
      const { unitCostPaise, unitMarginPaise } = getUnitMetricsPaise(order.skuId, order, deferredItem, analysis);
      const currentQty = qtyOverrides[order.skuId] ?? order.recommendedQty;
      const orderCost = (currentQty * unitCostPaise) / 100;
      const profitProtected = (currentQty * unitMarginPaise) / 100;
      return {
        ...order,
        recommendedQty: currentQty,
        orderCost,
        profitProtected,
        optimalQty: order.recommendedQty,
        currentQty,
        unitCostPaise,
        unitMarginPaise,
        isForceIncluded: false,
      };
    });

    const forcedRows: EffectiveOrderRow[] = [];
    for (const item of optimizer.deferred) {
      if (ordersById.has(item.skuId)) continue;
      const overrideQty = qtyOverrides[item.skuId];
      if (overrideQty === undefined || overrideQty <= 0) continue;
      const analysis = analysisById.get(item.skuId);
      const { unitCostPaise, unitMarginPaise, profitPerRupee } = getUnitMetricsPaise(
        item.skuId,
        undefined,
        item,
        analysis,
      );
      forcedRows.push({
        skuId: item.skuId,
        sku: item.sku,
        name: item.name,
        category: item.category,
        supplier: analysis?.sku.supplier ?? "Primary supplier",
        abcClass: item.abcClass,
        riskStatus: item.riskStatus,
        recommendedQty: overrideQty,
        idealQty: item.unfilledQty,
        unitCost: unitCostPaise / 100,
        orderCost: (overrideQty * unitCostPaise) / 100,
        profitProtected: (overrideQty * unitMarginPaise) / 100,
        profitPerRupee,
        reason: `Force-included ${overrideQty} of ${item.unfilledQty} needed units.`,
        optimalQty: 0,
        currentQty: overrideQty,
        unitCostPaise,
        unitMarginPaise,
        isForceIncluded: true,
      });
    }

    forcedRows.sort((a, b) => b.profitPerRupee - a.profitPerRupee || a.sku.localeCompare(b.sku));
    return [...rows, ...forcedRows];
  }, [optimizer.orders, optimizer.deferred, analysisById, deferredById, ordersById, qtyOverrides]);

  const liveDeferred = useMemo<DeferredRecommendation[]>(() => {
    const rows: DeferredRecommendation[] = [];
    for (const item of optimizer.deferred) {
      const existingOrder = ordersById.get(item.skuId);
      const analysis = analysisById.get(item.skuId);
      const { unitCostPaise, unitMarginPaise } = getUnitMetricsPaise(item.skuId, existingOrder, item, analysis);
      const idealQty = existingOrder ? existingOrder.idealQty : item.unfilledQty;
      const currentQty = qtyOverrides[item.skuId] ?? (existingOrder ? existingOrder.recommendedQty : 0);
      const remainingUnfilled = Math.max(0, idealQty - currentQty);
      if (remainingUnfilled === 0) continue;
      rows.push({
        ...item,
        unfilledQty: remainingUnfilled,
        unfilledCost: (remainingUnfilled * unitCostPaise) / 100,
        profitLeftUnprotected: (remainingUnfilled * unitMarginPaise) / 100,
      });
    }
    return rows;
  }, [optimizer.deferred, ordersById, analysisById, qtyOverrides]);

  const liveSpentPaise = useMemo(
    () => effectiveOrders.reduce((sum, row) => sum + row.currentQty * row.unitCostPaise, 0),
    [effectiveOrders],
  );
  const liveSpent = liveSpentPaise / 100;
  const liveRemaining = optimizer.budget - liveSpent;
  const isOverBudget = liveRemaining < -1e-6;
  const liveProfitProtected = useMemo(
    () => effectiveOrders.reduce((sum, row) => sum + row.profitProtected, 0),
    [effectiveOrders],
  );
  const profitDeltaVsOptimal = liveProfitProtected - optimizer.totalProfitProtected;

  const activeExportOrders = useMemo<ReorderRecommendation[]>(
    () =>
      effectiveOrders
        .filter((row) => row.currentQty > 0)
        .map(({ optimalQty, currentQty, unitCostPaise: _uc, unitMarginPaise: _um, isForceIncluded, ...order }) => ({
          ...order,
          reason:
            currentQty === optimalQty
              ? order.reason
              : isForceIncluded
                ? `Force-included manually (${currentQty} of ${order.idealQty} needed units).`
                : `${order.reason} (Order quantity adjusted manually from ${optimalQty} to ${currentQty} units.)`,
        })),
    [effectiveOrders],
  );

  const hasCustomEdits = Object.keys(qtyOverrides).length > 0;

  const swapPlan = useMemo<SmartSwapPlan | null>(() => {
    if (!swapTargetSkuId) return null;
    const targetDeferred = deferredById.get(swapTargetSkuId);
    if (!targetDeferred) return null;
    return buildSmartSwapPlan({
      targetDeferred,
      existingOrder: ordersById.get(swapTargetSkuId),
      analysis: analysisById.get(swapTargetSkuId),
      effectiveOrders,
      qtyOverrides,
      budget: optimizer.budget,
      liveSpentPaise,
    });
  }, [swapTargetSkuId, deferredById, ordersById, analysisById, effectiveOrders, qtyOverrides, optimizer.budget, liveSpentPaise]);

  const totalDemandCost =
    optimizer.spent + optimizer.deferred.reduce((sum, row) => sum + row.unfilledCost, 0);
  const rawMax = Math.max(defaultBudget * 2, Math.ceil(totalDemandCost * 1.1), 50000);
  const sliderMax = Math.ceil(rawMax / 5000) * 5000;
  const sliderStep = sliderMax >= 300000 ? 2500 : 500;
  const utilizationPct = optimizer.budget > 0 ? Math.min(100, (liveSpent / optimizer.budget) * 100) : 0;
  const topPick = optimizer.orders[0];
  const topDeferredPick = optimizer.deferred[0];

  const [budgetText, setBudgetText] = useState(() => String(budget));
  const [editingBudget, setEditingBudget] = useState(false);

  useEffect(() => {
    if (!editingBudget) {
      setBudgetText(String(budget));
    }
  }, [budget, editingBudget]);

  function handleBudgetInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    let raw = event.target.value;
    if (/^0+\d/.test(raw)) {
      raw = raw.replace(/^0+/, "");
    }
    setBudgetText(raw);
    if (raw.trim() === "") {
      onBudgetChange(0);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onBudgetChange(Math.max(0, parsed));
    }
  }

  function handleBudgetBlur() {
    setEditingBudget(false);
    if (budgetText.trim() === "") {
      setBudgetText("0");
      onBudgetChange(0);
    } else {
      setBudgetText(String(budget));
    }
  }

  function setSkuQty(skuId: string, nextQty: number, optimalQty: number) {
    const safeQty = Math.max(0, Math.round(nextQty));
    setQtyOverrides((prev) => {
      if (safeQty === optimalQty) {
        if (!(skuId in prev)) return prev;
        const copy = { ...prev };
        delete copy[skuId];
        return copy;
      }
      return { ...prev, [skuId]: safeQty };
    });
  }

  function handleResetToOptimal() {
    setQtyOverrides({});
    setSwapTargetSkuId(null);
  }

  function handleForceInclude(item: DeferredRecommendation) {
    const existingOrder = ordersById.get(item.skuId);
    const analysis = analysisById.get(item.skuId);
    const { unitCostPaise } = getUnitMetricsPaise(item.skuId, existingOrder, item, analysis);
    const fullIdealQty = existingOrder ? existingOrder.idealQty : item.unfilledQty;
    const currentQty = qtyOverrides[item.skuId] ?? (existingOrder ? existingOrder.recommendedQty : 0);
    const additionalQty = Math.max(0, fullIdealQty - currentQty);
    if (additionalQty === 0) return;

    const safeBudget = Number.isFinite(optimizer.budget) ? Math.max(0, optimizer.budget) : 0;
    const budgetPaise = Math.floor(safeBudget * 100 + 1e-9);
    const additionalCostPaise = additionalQty * unitCostPaise;

    if (liveSpentPaise + additionalCostPaise <= budgetPaise) {
      setSkuQty(item.skuId, fullIdealQty, existingOrder ? existingOrder.recommendedQty : 0);
      setSwapTargetSkuId(null);
      return;
    }

    setSwapTargetSkuId(item.skuId);
  }

  function handleApplySmartSwap() {
    if (!swapPlan || swapPlan.exceedsSingleBudget) return;
    setQtyOverrides((prev) => {
      const next = { ...prev };
      for (const leg of swapPlan.swaps) {
        const optimal = ordersById.get(leg.skuId)?.recommendedQty ?? 0;
        if (leg.toQty === optimal) delete next[leg.skuId];
        else next[leg.skuId] = leg.toQty;
      }
      const targetOptimal = ordersById.get(swapPlan.targetSkuId)?.recommendedQty ?? 0;
      if (swapPlan.targetQty === targetOptimal) delete next[swapPlan.targetSkuId];
      else next[swapPlan.targetSkuId] = swapPlan.targetQty;
      return next;
    });
    setSwapTargetSkuId(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-slate-600 shadow-card dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-300 sm:text-sm">
        <Sparkles className="h-4 w-4 shrink-0 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
        <p>
          <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Smart Tip:</strong>{" "}
          {topPick ? (
            <>
              #1 Margin/₹ pick is <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">{topPick.name} ({topPick.sku})</strong> at{" "}
              {Number.isFinite(topPick.profitPerRupee) ? `${formatINR(topPick.profitPerRupee)}/₹` : "∞"} — buying{" "}
              {formatQty(topPick.recommendedQty)} units for {formatINR(topPick.orderCost)} protects{" "}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatINR(topPick.profitProtected)}</span>.
            </>
          ) : topDeferredPick ? (
            <>
              Top unfunded priority is <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">{topDeferredPick.name} ({topDeferredPick.sku})</strong> — raise the restock budget to start funding {formatQty(topDeferredPick.unfilledQty)} needed units.
            </>
          ) : (
            "All active SKUs have healthy cover above their reorder points right now."
          )}
        </p>
      </div>
      <section
        aria-label="Restock budget controls"
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-card transition-colors duration-200 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-gray-500 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 rounded-lg bg-[#4F46E5]/10 p-2 text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-indigo-300">
              <IndianRupee className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Budget Reorder Optimizer</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-gray-400">
                Allocates whole units across Critical and Warning SKUs ranked by margin protected per rupee spent, so every rupee defends the highest possible profit.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {totalDemandCost > 0 && (
              <Tooltip content="Set the restock budget to the exact amount required to fund 100% of Critical and Warning SKUs.">
                <button
                  type="button"
                  onClick={() => onBudgetChange(Math.ceil(totalDemandCost))}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
                >
                  Fund 100% ({formatINR(Math.ceil(totalDemandCost))})
                </button>
              </Tooltip>
            )}
            <Tooltip content={`Restore the default restock budget (${formatINR(defaultBudget)}) for this store.`} align="end">
              <button
                type="button"
                onClick={() => onBudgetChange(defaultBudget)}
                disabled={budget === defaultBudget}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Reset ({formatINR(defaultBudget)})
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-3 lg:items-end">
          <div className="lg:col-span-2">
            <label className="block">
              <span className="flex items-center justify-between gap-3 text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">
                <span>Available Restock Budget (₹)</span>
                <span className="text-base font-semibold tabular-nums text-[#4F46E5] dark:text-indigo-300">
                  {formatINR(budget)}
                </span>
              </span>
              <input
                className="mt-3 w-full"
                type="range"
                min={0}
                max={sliderMax}
                step={sliderStep}
                value={Math.min(budget, sliderMax)}
                aria-label="Available Restock Budget in INR"
                onChange={(event) => onBudgetChange(Number(event.target.value))}
              />
              <span className="mt-1 flex justify-between text-xs text-slate-500 dark:text-gray-400">
                <span>{formatINR(0)}</span>
                <span>{formatINR(sliderMax / 2)}</span>
                <span>{formatINR(sliderMax)}</span>
              </span>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-gray-400">
              Exact budget (₹)
            </span>
            <input
              type="number"
              min={0}
              step={100}
              value={budgetText}
              aria-label="Exact budget in INR"
              onFocus={() => setEditingBudget(true)}
              onChange={handleBudgetInputChange}
              onBlur={handleBudgetBlur}
              className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm font-medium tabular-nums text-[#0F172A] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
            />
          </label>
        </div>

        <div className="mt-5 grid gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#374151] sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Allocated PO spend"
                tip="Total purchase order cash allocated across Critical and Warning SKUs within the budget cap."
              />
            </p>
            <p
              className={`mt-1 text-lg font-semibold tabular-nums ${
                isOverBudget ? "text-red-600 dark:text-red-400" : "text-[#0F172A] dark:text-[#F3F4F6]"
              }`}
            >
              {formatINR(liveSpent)}
            </p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-gray-700">
              <div
                className={`h-full rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none ${
                  isOverBudget ? "bg-red-500" : "bg-[#4F46E5] dark:bg-[#6366F1]"
                }`}
                style={{ width: `${utilizationPct}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
              {isOverBudget
                ? `Over budget by ${formatINR(liveSpent - optimizer.budget)}`
                : `${formatNumber(utilizationPct, 0)}% of budget used`}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Remaining cash"
                tip="Unspent restock budget remaining after purchasing all affordable whole units."
              />
            </p>
            <p
              className={`mt-1 text-lg font-semibold tabular-nums ${
                isOverBudget ? "text-red-600 dark:text-red-400" : "text-[#0F172A] dark:text-[#F3F4F6]"
              }`}
            >
              {isOverBudget ? `-${formatINR(Math.abs(liveRemaining))}` : formatINR(Math.max(0, liveRemaining))}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              {isOverBudget ? "Exceeds budget cap" : "Unspent buffer"}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Profit protected"
                tip="Total gross margin defended by purchasing these recommended reorder quantities."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatINR(liveProfitProtected)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              {hasCustomEdits && Math.abs(profitDeltaVsOptimal) >= 0.01
                ? `${profitDeltaVsOptimal >= 0 ? "+" : "-"}${formatINR(Math.abs(profitDeltaVsOptimal))} vs optimal`
                : "Gross margin defended"}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Line items"
                tip="Count of at-risk SKUs funded on the purchase order vs. deferred due to the budget cap."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
              {activeExportOrders.length} funded · {liveDeferred.length} deferred
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              {totalDemandCost > 0 ? `Full restock needs ${formatINR(totalDemandCost)}` : "Portfolio fully stocked"}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Optimal purchase order"
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-card dark:border-[#374151] dark:bg-[#1F2937] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="h-5 w-5 text-[#4F46E5] dark:text-indigo-300" aria-hidden />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Optimal Purchase Order</h3>
                {hasCustomEdits && (
                  <span className="rounded-full bg-[#4F46E5]/10 px-2 py-0.5 text-xs font-semibold text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-indigo-300">
                    Custom PO
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 dark:text-gray-400">
                {activeExportOrders.length === 0
                  ? "No active purchase lines in the current order."
                  : `${activeExportOrders.length} priority SKU${activeExportOrders.length === 1 ? "" : "s"} totaling ${formatINR(liveSpent)}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tooltip content="Discard manual quantity edits, skips, and smart swaps to restore the optimal allocation." align="end">
              <button
                type="button"
                onClick={handleResetToOptimal}
                disabled={!hasCustomEdits}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Reset to Optimal
              </button>
            </Tooltip>
            <Tooltip content="Download the active purchase order lines as a CSV file ready for suppliers." align="end">
              <button
                type="button"
                onClick={() => onExportPurchaseOrder(activeExportOrders)}
                disabled={activeExportOrders.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-sm font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
              >
                <Download className="h-4 w-4" aria-hidden />
                Export Purchase Order CSV
              </button>
            </Tooltip>
          </div>
        </div>

        {effectiveOrders.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-sm text-slate-600 dark:border-[#374151] dark:bg-[#111827] dark:text-gray-300">
            {optimizer.deferred.length > 0
              ? "The available budget cannot fund a single whole unit of any at-risk SKU. Increase the budget slider above or Force Include a deferred item."
              : "No SKUs are currently in Critical or Warning status under the active simulator settings."}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[1040px] w-full border-collapse text-left text-sm">
              <caption className="sr-only">Optimal purchase order line items ranked by profit per rupee</caption>
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-slate-500 dark:border-[#374151] dark:text-gray-400">
                  <th className="sticky left-0 bg-white py-2 pr-3 font-semibold dark:bg-[#1F2937]">
                    <HeaderTooltip
                      label="SKU"
                      tip="Unique Stock Keeping Unit code identifying each product."
                      align="start"
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip
                      label="Product & supplier"
                      tip="Item name, category, and supplier receiving this purchase order line."
                      align="start"
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip
                      label="ABC"
                      tip="Revenue importance tier: A = top 80% of daily revenue, B = next 15%, C = remaining 5%."
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip
                      label="Status"
                      tip="Current stock-level urgency (Critical or Warning) plus Near Expiry flag if expiring within 30 days."
                      align="start"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Order qty"
                      tip="Use - / + to adjust order units live or Skip to exclude this line from the purchase order."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Unit cost"
                      tip="Purchase price paid to the supplier per unit (INR)."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Line cost"
                      tip="Total purchase cost for this line item (order quantity × unit cost)."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Profit protected"
                      tip="Gross margin defended by ordering these units before stockout (order quantity × unit margin)."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Margin / ₹"
                      tip="Gross profit protected for every ₹1 spent on this SKU; determines allocation rank."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip
                      label="Allocation rationale"
                      tip="Plain-English explanation of this SKU's priority rank and partial/full allocation."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {effectiveOrders.map((order) => {
                  const expiryDays = nearExpiryById?.get(order.skuId);
                  const isSkipped = order.currentQty === 0;
                  const isModified = order.currentQty !== order.optimalQty;
                  return (
                    <tr
                      key={order.skuId}
                      className={`border-b border-slate-100 align-top transition-colors duration-150 ease-out hover:bg-indigo-50/40 motion-reduce:transition-none dark:border-[#374151]/70 dark:hover:bg-gray-800/70 ${
                        isSkipped ? "opacity-60" : ""
                      }`}
                    >
                      <td className="sticky left-0 bg-white py-3 pr-3 font-semibold tabular-nums text-[#0F172A] dark:bg-[#1F2937] dark:text-[#F3F4F6]">
                        {order.sku}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">{order.name}</p>
                        <p className="text-xs text-slate-500 dark:text-gray-400">
                          {order.category} · {order.supplier}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <AbcBadge abc={order.abcClass} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill status={order.riskStatus} />
                          {expiryDays !== undefined && expiryDays !== null && (
                            <NearExpiryBadge daysToExpiry={expiryDays} />
                          )}
                          {order.isForceIncluded && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200">
                              Force-included
                            </span>
                          )}
                          {isSkipped && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-gray-700 dark:text-gray-200">
                              Skipped
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSkuQty(order.skuId, order.currentQty - 1, order.optimalQty)}
                            disabled={order.currentQty <= 0}
                            aria-label={`Decrease order quantity for ${order.sku}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-slate-700 transition-colors duration-150 hover:border-indigo-300 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#374151] dark:bg-[#111827] dark:text-gray-200 dark:hover:border-indigo-500/60 dark:hover:bg-gray-800"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden />
                          </button>
                          <span className="min-w-[2.25rem] text-center font-semibold">{formatQty(order.currentQty)}</span>
                          <button
                            type="button"
                            onClick={() => setSkuQty(order.skuId, order.currentQty + 1, order.optimalQty)}
                            aria-label={`Increase order quantity for ${order.sku}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-slate-700 transition-colors duration-150 hover:border-indigo-300 hover:bg-indigo-50 dark:border-[#374151] dark:bg-[#111827] dark:text-gray-200 dark:hover:border-indigo-500/60 dark:hover:bg-gray-800"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </div>
                        {!isSkipped && order.currentQty < order.idealQty && (
                          <span className="mt-0.5 block text-xs text-amber-600 dark:text-amber-400">
                            of {formatQty(order.idealQty)} needed
                          </span>
                        )}
                        {!isSkipped && order.currentQty > order.idealQty && (
                          <span className="mt-0.5 block text-xs text-indigo-600 dark:text-indigo-300">
                            +{formatQty(order.currentQty - order.idealQty)} above ROP
                          </span>
                        )}
                        {isModified && order.optimalQty > 0 && (
                          <span className="mt-0.5 block text-[11px] text-slate-400 dark:text-gray-400">
                            optimal: {formatQty(order.optimalQty)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-700 dark:text-gray-200">
                        {formatINR(order.unitCost)}
                      </td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                        {formatINR(order.orderCost)}
                      </td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatINR(order.profitProtected)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600 dark:text-gray-300">
                        {Number.isFinite(order.profitPerRupee) ? `${formatINR(order.profitPerRupee)}` : "∞"}
                      </td>
                      <td className="max-w-xs px-3 py-3 text-xs leading-5 text-slate-600 dark:text-gray-300">
                        {order.reason}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {isSkipped ? (
                          <button
                            type="button"
                            onClick={() => setSkuQty(order.skuId, order.optimalQty, order.optimalQty)}
                            aria-label={`Restore ${order.sku} to purchase order`}
                            className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-[#4F46E5] transition-colors duration-150 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                          >
                            Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSkuQty(order.skuId, 0, order.optimalQty)}
                            aria-label={
                              order.isForceIncluded
                                ? `Remove ${order.sku} from purchase order`
                                : `Skip ${order.sku} from purchase order`
                            }
                            className="inline-flex items-center rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors duration-150 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-[#374151] dark:text-gray-300 dark:hover:border-red-500/50 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                          >
                            {order.isForceIncluded ? "Remove" : "Skip"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-label="Deferred reorder items"
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-card dark:border-[#374151] dark:bg-[#1F2937] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {liveDeferred.length === 0 ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden />
            ) : (
              <AlertCircle className="h-5 w-5 text-amber-500" aria-hidden />
            )}
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                Deferred &amp; Partially Funded Items
              </h3>
              <p className="text-sm text-slate-500 dark:text-gray-400">
                {liveDeferred.length === 0
                  ? "Every at-risk SKU is fully funded up to its reorder point."
                  : `${liveDeferred.length} item${liveDeferred.length === 1 ? "" : "s"} left short of reorder point due to the budget cap.`}
              </p>
            </div>
          </div>
          {liveDeferred.length > 0 && (
            <Tooltip content="Download the unfunded or partially deferred SKU shortfalls as a CSV file." align="end">
              <button
                type="button"
                onClick={() => onExportDeferred(liveDeferred)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <Download className="h-4 w-4" aria-hidden />
                Export Deferred CSV
              </button>
            </Tooltip>
          )}
        </div>

        {swapPlan && (
          <div
            role="region"
            aria-label="Smart Swap Suggestion"
            className="animate-ss-fade mt-4 rounded-xl border border-indigo-200 border-l-4 border-l-[#4F46E5] bg-indigo-50/60 p-4 dark:border-indigo-500/40 dark:border-l-[#6366F1] dark:bg-indigo-950/30"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 rounded-lg bg-[#4F46E5]/15 p-1.5 text-[#4F46E5] dark:bg-[#6366F1]/25 dark:text-indigo-300">
                  <ArrowLeftRight className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                    Smart Swap Suggestion for {swapPlan.targetName} ({swapPlan.targetSku})
                  </h4>
                  {swapPlan.exceedsSingleBudget ? (
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-gray-300">
                      Including {formatQty(swapPlan.additionalQty)} additional units costs{" "}
                      <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                        {formatINR(swapPlan.additionalCost)}
                      </strong>
                      , and even 1 unit exceeds the current {formatINR(optimizer.budget)} restock budget. Raise the
                      Available Restock Budget above to fund this SKU.
                    </p>
                  ) : (
                    <>
                      <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-gray-300">
                        Adding {formatQty(swapPlan.additionalQty)} unit{swapPlan.additionalQty === 1 ? "" : "s"} (
                        {swapPlan.targetQty < swapPlan.fullIdealQty
                          ? `up to ${formatQty(swapPlan.targetQty)} of ${formatQty(swapPlan.fullIdealQty)} needed`
                          : `${formatQty(swapPlan.targetQty)} total`}
                        ) costs{" "}
                        <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                          {formatINR(swapPlan.additionalCost)}
                        </strong>
                        , which exceeds your {formatINR(optimizer.budget)} budget by{" "}
                        <strong className="font-semibold text-amber-700 dark:text-amber-300">
                          {formatINR(swapPlan.deficit)}
                        </strong>
                        . Trim or skip these lowest-Margin/₹ funded item{swapPlan.swaps.length === 1 ? "" : "s"} to stay
                        within budget:
                      </p>

                      {swapPlan.swaps.length > 0 && (
                        <ul className="mt-2.5 space-y-1.5">
                          {swapPlan.swaps.map((leg) => (
                            <li
                              key={leg.skuId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200/80 bg-white/90 px-3 py-2 text-xs dark:border-indigo-500/30 dark:bg-[#1F2937]"
                            >
                              <span className="text-[#0F172A] dark:text-[#F3F4F6]">
                                <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                                  {leg.action === "skip" ? "Skip" : "Trim"}
                                </span>
                                <strong className="font-semibold">{leg.sku}</strong> ({leg.name}):{" "}
                                <span className="tabular-nums">
                                  {formatQty(leg.fromQty)} → {formatQty(leg.toQty)} units
                                </span>
                              </span>
                              <span className="tabular-nums text-slate-600 dark:text-gray-300">
                                Frees <strong className="text-emerald-600 dark:text-emerald-400">{formatINR(leg.freedCash)}</strong> ·{" "}
                                {Number.isFinite(leg.profitPerRupee) ? `${formatINR(leg.profitPerRupee)}/₹` : "∞"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <p className="mt-2.5 text-xs text-slate-600 dark:text-gray-300">
                        Result after swap: PO spend{" "}
                        <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                          {formatINR(swapPlan.afterSwapSpent)}
                        </strong>{" "}
                        (leaving {formatINR(swapPlan.afterSwapRemaining)} cash) · Net profit impact{" "}
                        <strong
                          className={`font-semibold ${
                            swapPlan.netProfitDelta >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {swapPlan.netProfitDelta >= 0 ? "+" : "-"}
                          {formatINR(Math.abs(swapPlan.netProfitDelta))}
                        </strong>
                        .
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!swapPlan.exceedsSingleBudget && (
                  <button
                    type="button"
                    onClick={handleApplySmartSwap}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden />
                    Apply Smart Swap
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSwapTargetSkuId(null)}
                  aria-label="Dismiss Smart Swap Suggestion"
                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/80 hover:text-slate-800 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        )}

        {liveDeferred.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[900px] w-full border-collapse text-left text-sm">
              <caption className="sr-only">Items deferred or partially funded under the current restock budget</caption>
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-slate-500 dark:border-[#374151] dark:text-gray-400">
                  <th className="sticky left-0 bg-white py-2 pr-3 font-semibold dark:bg-[#1F2937]">
                    <HeaderTooltip
                      label="SKU"
                      tip="Unique Stock Keeping Unit code identifying each product."
                      align="start"
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip label="Product" tip="Product name and category." align="start" />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip
                      label="ABC"
                      tip="Revenue importance tier: A = top 80% of daily revenue, B = next 15%, C = remaining 5%."
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip label="Status" tip="Current stock-level urgency for this SKU." align="start" />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip label="Unfilled qty" tip="Units still needed to reach the reorder point." align="end" />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Cash needed"
                      tip="Additional budget required to purchase all unfilled units."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Unprotected profit"
                      tip="Gross margin left exposed while these units remain unfunded."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">
                    <HeaderTooltip
                      label="Why deferred"
                      tip="Reason this SKU was deferred or only partially funded."
                      align="end"
                    />
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {liveDeferred.map((item) => {
                  const expiryDays = nearExpiryById?.get(item.skuId);
                  const isSwapTarget = swapTargetSkuId === item.skuId;
                  return (
                    <tr
                      key={item.skuId}
                      className="border-b border-slate-100 align-top transition-colors duration-150 ease-out hover:bg-indigo-50/40 motion-reduce:transition-none dark:border-[#374151]/70 dark:hover:bg-gray-800/70"
                    >
                      <td className="sticky left-0 bg-white py-3 pr-3 font-semibold tabular-nums text-[#0F172A] dark:bg-[#1F2937] dark:text-[#F3F4F6]">
                        {item.sku}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">{item.name}</p>
                        <p className="text-xs text-slate-500 dark:text-gray-400">{item.category}</p>
                      </td>
                      <td className="px-3 py-3">
                        <AbcBadge abc={item.abcClass} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill status={item.riskStatus} />
                          {expiryDays !== undefined && expiryDays !== null && (
                            <NearExpiryBadge daysToExpiry={expiryDays} />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                        {formatQty(item.unfilledQty)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-700 dark:text-gray-200">
                        {formatINR(item.unfilledCost)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-red-600 dark:text-red-400">
                        {formatINR(item.profitLeftUnprotected)}
                      </td>
                      <td className="max-w-sm px-3 py-3 text-xs leading-5 text-slate-600 dark:text-gray-300">
                        {item.reason}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleForceInclude(item)}
                          aria-label={`Force include ${item.sku}`}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                            isSwapTarget
                              ? "border-[#4F46E5] bg-[#4F46E5] text-white dark:border-[#6366F1] dark:bg-[#6366F1]"
                              : "border-indigo-200 bg-indigo-50/80 text-[#4F46E5] hover:border-indigo-300 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                          }`}
                        >
                          Force Include
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
