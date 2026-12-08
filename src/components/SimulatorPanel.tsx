"use client";

import { ArrowRight, RotateCcw, SlidersHorizontal, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { optimizeReorder } from "@/lib/engine";
import { formatDays, formatINR, formatQty } from "@/lib/format";
import type { SkuAnalysis } from "@/lib/types";
import { StatusPill } from "./StatusPill";
import { MetricTooltip, Tooltip } from "./Tooltip";

interface SimulatorPanelProps {
  demandPct: number;
  leadDelay: number;
  baselineAnalyses: SkuAnalysis[];
  simulatedAnalyses: SkuAnalysis[];
  onDemandPct: (value: number) => void;
  onLeadDelay: (value: number) => void;
  onApplyScenario: (demandPct: number, leadDelay: number) => void;
  onReset: () => void;
}

function summarizeImpact(analyses: SkuAnalysis[]) {
  const full = optimizeReorder(analyses, 1_000_000_000);
  const criticalCount = analyses.filter((row) => row.stockRiskStatus === "Critical").length;
  const dailyRisk = analyses.reduce((sum, row) => sum + row.dailyProfitAtRisk, 0);
  const dailyProfitOpportunity = analyses.reduce(
    (sum, row) => sum + Math.max(0, row.unitMargin) * row.forecastDailyDemand,
    0,
  );
  return {
    criticalCount,
    dailyRisk,
    dailyProfitOpportunity,
    restockNeeded: full.spent,
  };
}

export function SimulatorPanel({
  demandPct,
  leadDelay,
  baselineAnalyses,
  simulatedAnalyses,
  onDemandPct,
  onLeadDelay,
  onApplyScenario,
  onReset,
}: SimulatorPanelProps) {
  const scenarioOn = demandPct !== 0 || leadDelay !== 0;
  const demandLabel = demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`;

  const baseline = useMemo(() => summarizeImpact(baselineAnalyses), [baselineAnalyses]);
  const simulated = useMemo(() => summarizeImpact(simulatedAnalyses), [simulatedAnalyses]);

  const recommendation = useMemo(() => {
    const rising = [...baselineAnalyses]
      .filter((row) => row.forecast.trendFactor > 1.05 && row.forecastDailyDemand > 0)
      .sort((a, b) => b.forecast.trendFactor - a.forecast.trendFactor);

    const falling = [...baselineAnalyses]
      .filter((row) => row.forecast.trendFactor < 0.95 && row.forecastDailyDemand > 0)
      .sort((a, b) => a.forecast.trendFactor - b.forecast.trendFactor);

    const avgLead =
      baselineAnalyses.length > 0
        ? baselineAnalyses.reduce((sum, row) => sum + row.sku.leadTimeDays, 0) / baselineAnalyses.length
        : 5;

    const recDemandPct = rising.length >= 2 ? 25 : avgLead >= 10 ? 20 : 25;
    const recLeadDelay = avgLead >= 10 ? 5 : 3;

    // Fast-moving, high-margin SKUs with tight cover that should be pre-bought ahead of a surge
    const advanceBuyCandidates = [...baselineAnalyses]
      .filter((row) => row.forecastDailyDemand > 0 && row.unitMargin > 0)
      .sort((a, b) => {
        const scoreA =
          (Math.max(0, a.unitMargin) * a.forecastDailyDemand) /
          Math.max(1, (a.daysUntilStockout ?? 30) / Math.max(1, a.adjustedLeadTime));
        const scoreB =
          (Math.max(0, b.unitMargin) * b.forecastDailyDemand) /
          Math.max(1, (b.daysUntilStockout ?? 30) / Math.max(1, b.adjustedLeadTime));
        return scoreB - scoreA;
      })
      .slice(0, 3);

    const trendSentence =
      rising.length > 0
        ? `${rising
            .slice(0, 2)
            .map((r) => `${r.sku.name} (${r.sku.category}, +${Math.round((r.forecast.trendFactor - 1) * 100)}% trend)`)
            .join(" and ")} ${rising.length === 1 ? "is" : "are"} accelerating based on 7-day sales.`
        : falling.length > 0
          ? `${falling[0].sku.name} (${falling[0].sku.category}) is cooling (${Math.round((falling[0].forecast.trendFactor - 1) * 100)}% trend), while other active SKUs are steady.`
          : "7-day unit sales are steady across active SKUs, so stockout vulnerability comes mainly from tight lead-time buffers.";

    const advanceBuySentence =
      advanceBuyCandidates.length > 0
        ? `Buy in advance right now: ${advanceBuyCandidates
            .map((r) => `${r.sku.name} (${r.sku.sku})`)
            .join(", ")} so you capture the extra surge profit instead of losing sales to stockouts.`
        : "No fast-moving items need advance restocking right now.";

    return {
      recDemandPct,
      recLeadDelay,
      trendSentence,
      advanceBuySentence,
      risingCount: rising.length,
      fallingCount: falling.length,
    };
  }, [baselineAnalyses]);

  const impactedRows = useMemo(() => {
    const baseById = new Map(baselineAnalyses.map((row) => [row.sku.id, row]));
    return simulatedAnalyses
      .map((sim) => {
        const base = baseById.get(sim.sku.id);
        return { base, sim };
      })
      .filter(({ base, sim }) => {
        if (!base) return false;
        return (
          base.stockRiskStatus !== sim.stockRiskStatus ||
          Math.abs(sim.dailyProfitAtRisk - base.dailyProfitAtRisk) > 1 ||
          (base.daysUntilStockout !== null &&
            sim.daysUntilStockout !== null &&
            Math.abs(base.daysUntilStockout - sim.daysUntilStockout) >= 0.5)
        );
      })
      .sort((a, b) => b.sim.dailyProfitAtRisk - a.sim.dailyProfitAtRisk)
      .slice(0, 6);
  }, [baselineAnalyses, simulatedAnalyses]);

  const opportunityDelta = simulated.dailyProfitOpportunity - baseline.dailyProfitOpportunity;
  const criticalDelta = simulated.criticalCount - baseline.criticalCount;
  const riskDelta = simulated.dailyRisk - baseline.dailyRisk;
  const budgetDelta = simulated.restockNeeded - baseline.restockNeeded;
  const recommendedApplied =
    demandPct === recommendation.recDemandPct && leadDelay === recommendation.recLeadDelay;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-12">
        <section
          aria-label="Simulation controls"
          className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card dark:border-[#374151] dark:bg-[#1F2937] lg:col-span-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-lg bg-[#4F46E5]/10 p-2 text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-indigo-300">
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  Disruption Sliders
                </h3>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-gray-400">
                  Adjust expected demand shifts and supplier delays to stress-test profit upside, risk, and purchase orders.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span role="status" aria-live="polite">
                {scenarioOn ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                    Scenario active
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-[#111827] dark:text-gray-300">
                    Baseline
                  </span>
                )}
              </span>
              <Tooltip content="Reset demand surge and lead-time delay sliders back to baseline (0% and +0 days)." align="end">
                <button
                  type="button"
                  onClick={onReset}
                  disabled={!scenarioOn}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Reset
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="mt-6 space-y-6">
            <label className="block">
              <span className="flex items-center justify-between gap-3 text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">
                Demand surge / festival mode
                <span className="text-base font-semibold tabular-nums text-[#4F46E5] dark:text-indigo-300">
                  {demandLabel}
                </span>
              </span>
              <input
                className="mt-3 w-full"
                type="range"
                min={-30}
                max={100}
                step={5}
                value={demandPct}
                aria-label="Demand surge or festival mode, from minus 30 percent to plus 100 percent"
                onChange={(event) => onDemandPct(Number(event.target.value))}
              />
              <span className="mt-1 flex justify-between text-xs text-slate-500 dark:text-gray-400">
                <span>-30% slowdown</span>
                <span>0% baseline</span>
                <span>+100% festival surge</span>
              </span>
            </label>

            <label className="block">
              <span className="flex items-center justify-between gap-3 text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">
                Supplier lead-time delay
                <span className="text-base font-semibold tabular-nums text-[#4F46E5] dark:text-indigo-300">
                  +{leadDelay} days
                </span>
              </span>
              <input
                className="mt-3 w-full"
                type="range"
                min={0}
                max={14}
                step={1}
                value={leadDelay}
                aria-label="Supplier lead-time delay, from 0 to 14 days"
                onChange={(event) => onLeadDelay(Number(event.target.value))}
              />
              <span className="mt-1 flex justify-between text-xs text-slate-500 dark:text-gray-400">
                <span>+0 days on-time</span>
                <span>+7 days</span>
                <span>+14 days disruption</span>
              </span>
            </label>
          </div>
        </section>

        <section
          aria-label="Before versus simulated impact"
          className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card dark:border-[#374151] dark:bg-[#1F2937] lg:col-span-6"
        >
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
            Before vs. Simulated Impact
          </h3>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-gray-400">
            Both sides of the scenario: capture extra surge profit if stocked, or lose margin if unstocked.
          </p>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
                  <MetricTooltip
                    label="Projected Daily Profit Opportunity (if stocked)"
                    tip="Total daily gross profit achievable across the store if all simulated demand is kept in stock."
                  />
                </p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    opportunityDelta > 1
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                      : opportunityDelta < -1
                        ? "bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                        : "bg-slate-200 text-slate-700 dark:bg-[#1F2937] dark:text-gray-300"
                  }`}
                >
                  {opportunityDelta > 1
                    ? `+${formatINR(opportunityDelta)} upside`
                    : opportunityDelta < -1
                      ? formatINR(opportunityDelta)
                      : "Baseline"}
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                <span>{formatINR(baseline.dailyProfitOpportunity)}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                <span className={opportunityDelta > 1 ? "text-emerald-600 dark:text-emerald-400" : ""}>
                  {formatINR(simulated.dailyProfitOpportunity)}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
                  <MetricTooltip
                    label="Unstocked Profit at Risk"
                    tip="Daily gross margin currently exposed to stockouts or expiry bleed if you do not restock in time."
                  />
                </p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    riskDelta > 1
                      ? "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200"
                      : riskDelta < -1
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                        : "bg-slate-200 text-slate-700 dark:bg-[#1F2937] dark:text-gray-300"
                  }`}
                >
                  {riskDelta > 0 ? `+${formatINR(riskDelta)}` : formatINR(riskDelta)}
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                <span>{formatINR(baseline.dailyRisk)}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                <span>{formatINR(simulated.dailyRisk)}</span>
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
                  <MetricTooltip
                    label="Critical SKUs"
                    tip="Number of SKUs whose cover is shorter than the adjusted supplier lead time."
                  />
                </p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    criticalDelta > 0
                      ? "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200"
                      : criticalDelta < 0
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                        : "bg-slate-200 text-slate-700 dark:bg-[#1F2937] dark:text-gray-300"
                  }`}
                >
                  {criticalDelta > 0 ? `+${criticalDelta}` : criticalDelta}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                <span>{baseline.criticalCount}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                <span>{simulated.criticalCount}</span>
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#374151] dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
                  <MetricTooltip
                    label="Extra Restock Budget Needed"
                    tip="Total cash required to bring every Critical and Warning SKU back to its simulated reorder point."
                  />
                </p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    budgetDelta > 1
                      ? "bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                      : budgetDelta < -1
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                        : "bg-slate-200 text-slate-700 dark:bg-[#1F2937] dark:text-gray-300"
                  }`}
                >
                  {budgetDelta > 0 ? `+${formatINR(budgetDelta)}` : formatINR(budgetDelta)}
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                <span>{formatINR(baseline.restockNeeded)}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                <span>{formatINR(simulated.restockNeeded)}</span>
              </p>
            </div>
          </div>
        </section>
      </div>

      <section
        aria-label="Demand and risk recommendation"
        className="overflow-visible rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card dark:border-[#374151] dark:bg-[#1F2937]"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 shrink-0 rounded-lg bg-[#4F46E5] p-2 text-white dark:bg-[#6366F1]">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  Demand &amp; Risk Recommendation
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-[#111827] dark:text-gray-300">
                  {recommendation.risingCount > 0 ? (
                    <TrendingUp className="h-3 w-3 text-emerald-500" aria-hidden />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-slate-400" aria-hidden />
                  )}
                  {recommendation.risingCount} rising · {recommendation.fallingCount} cooling
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-gray-300">
                {recommendation.trendSentence} {recommendation.advanceBuySentence} Suggested stress test:{" "}
                <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  +{recommendation.recDemandPct}% Demand Surge, +{recommendation.recLeadDelay} days Delay
                </strong>
                .
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <Tooltip
              content={`Set simulator sliders to +${recommendation.recDemandPct}% demand surge and +${recommendation.recLeadDelay} days lead-time delay.`}
              align="end"
            >
              <button
                type="button"
                onClick={() => onApplyScenario(recommendation.recDemandPct, recommendation.recLeadDelay)}
                disabled={recommendedApplied}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
                <span>{recommendedApplied ? "Recommended Scenario Active" : "Apply Recommended Scenario"}</span>
              </button>
            </Tooltip>
          </div>
        </div>
      </section>

      {scenarioOn && (
        <section
          aria-label="Top simulated SKU shifts"
          className="animate-ss-fade rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card dark:border-[#374151] dark:bg-[#1F2937]"
        >
          <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
            Most Impacted SKUs Under Active Scenario
          </h3>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-gray-400">
            Highest-exposure SKUs comparing baseline vs. simulated demand ({demandLabel}) and lead-time delay (+{leadDelay}d).
          </p>

          {impactedRows.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-gray-400">
              No significant status or cover shifts detected for the active slider values.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {impactedRows.map(({ base, sim }) => (
                <div
                  key={sim.sku.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition-colors duration-150 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#111827] dark:hover:border-gray-500"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-gray-400">
                      {sim.sku.sku}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {base && base.stockRiskStatus !== sim.stockRiskStatus && (
                        <>
                          <StatusPill status={base.stockRiskStatus} />
                          <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden />
                        </>
                      )}
                      <StatusPill status={sim.stockRiskStatus} />
                    </div>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-medium text-[#0F172A] dark:text-[#F3F4F6]">
                    {sim.sku.name}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-gray-400">
                    Cover: {formatDays(base?.daysUntilStockout ?? null)} → {formatDays(sim.daysUntilStockout)} · ROP{" "}
                    {formatQty(Math.ceil(sim.reorderPoint))}
                  </p>
                  <p className="mt-1 text-xs font-medium tabular-nums text-red-600 dark:text-red-400">
                    Risk/day: {formatINR(sim.dailyProfitAtRisk)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
