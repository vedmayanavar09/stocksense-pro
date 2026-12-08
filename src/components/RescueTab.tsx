"use client";

import { Check, Clock, Flame, Minus, PackageX, Pencil, Plus, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatINR, formatNumber, formatQty } from "@/lib/format";
import type { ExpiryRescuePlan, RescueTrigger } from "@/lib/types";
import { MetricTooltip } from "./Tooltip";

export interface RescueMarkdownOverride {
  discountPercent?: number;
  applied?: boolean;
}

interface RescueTabProps {
  plans: ExpiryRescuePlan[];
  sellingPriceById: Map<string, number>;
  overrides: Record<string, RescueMarkdownOverride>;
  onChangeOverride: (skuId: string, next: RescueMarkdownOverride) => void;
  onEditSku?: (skuId: string) => void;
}

const TRIGGER_META: Record<RescueTrigger, { label: string; badgeClass: string; borderClass: string }> = {
  expiry: {
    label: "Near Expiry",
    badgeClass: "bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950",
    borderClass: "border-t-amber-500 dark:border-t-amber-500",
  },
  both: {
    label: "Expiry + Overstock",
    badgeClass: "bg-red-600 text-white dark:bg-red-500",
    borderClass: "border-t-red-500 dark:border-t-red-500",
  },
  "dead-stock": {
    label: "Dead Stock / Overstock",
    badgeClass: "bg-blue-600 text-white dark:bg-blue-500",
    borderClass: "border-t-blue-600 dark:border-t-blue-500",
  },
};

function clampDiscount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(70, Math.max(0, Math.round(value)));
}

function computeLiveRecovery(unitsToClear: number, sellingPrice: number, discountPercent: number): number {
  const pricePaise = Math.max(0, Math.round(sellingPrice * 100));
  const recoverablePaise = Math.round(unitsToClear * pricePaise * (1 - discountPercent / 100));
  return recoverablePaise / 100;
}

function formatExpiryTag(daysToExpiry: number | null): string | null {
  if (daysToExpiry === null) return null;
  if (daysToExpiry < 0) return `Expired ${Math.abs(daysToExpiry)}d ago`;
  if (daysToExpiry === 0) return "Expires today";
  return `Expires in ${daysToExpiry}d`;
}

function formatExcessTag(excessCoverDays: number | null): string | null {
  if (excessCoverDays === null) return null;
  if (!Number.isFinite(excessCoverDays)) return "Zero 7-day sales";
  return `+${formatNumber(excessCoverDays, 0)}d excess cover`;
}

interface EnrichedRescuePlan extends ExpiryRescuePlan {
  sellingPrice: number;
  activeDiscount: number;
  discountedUnitPrice: number;
  liveRecoverableCash: number;
  isAiSuggested: boolean;
  isApplied: boolean;
}

function ClearanceCard({
  plan,
  onChangeOverride,
  onEditSku,
}: {
  plan: EnrichedRescuePlan;
  onChangeOverride: (next: RescueMarkdownOverride) => void;
  onEditSku?: (skuId: string) => void;
}) {
  const meta = TRIGGER_META[plan.trigger];
  const expiryTag = formatExpiryTag(plan.daysToExpiry);
  const excessTag = formatExcessTag(plan.excessCoverDays);
  const [discountText, setDiscountText] = useState(() => String(plan.activeDiscount));
  const [editingDiscount, setEditingDiscount] = useState(false);

  useEffect(() => {
    if (!editingDiscount) {
      setDiscountText(String(plan.activeDiscount));
    }
  }, [plan.activeDiscount, editingDiscount]);

  function setDiscount(nextValue: number) {
    const clamped = clampDiscount(nextValue);
    setDiscountText(String(clamped));
    onChangeOverride({
      discountPercent: clamped,
      applied: plan.isApplied,
    });
  }

  function handleDiscountInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    let raw = event.target.value;
    if (/^0+\d/.test(raw)) {
      raw = raw.replace(/^0+/, "");
    }
    if (raw === "") {
      setDiscountText("");
      onChangeOverride({ discountPercent: 0, applied: plan.isApplied });
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = clampDiscount(parsed);
    setDiscountText(parsed > 70 || parsed < 0 ? String(clamped) : raw);
    onChangeOverride({ discountPercent: clamped, applied: plan.isApplied });
  }

  function handleDiscountBlur() {
    setEditingDiscount(false);
    if (discountText.trim() === "") {
      setDiscountText("0");
      onChangeOverride({ discountPercent: 0, applied: plan.isApplied });
    } else {
      setDiscountText(String(plan.activeDiscount));
    }
  }

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border border-[#E2E8F0] border-t-4 bg-white p-4 shadow-card transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:-translate-y-0.5 hover:border-indigo-300/80 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-indigo-500/50 ${meta.borderClass}`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
          >
            {plan.trigger === "dead-stock" ? (
              <PackageX className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Clock className="h-3.5 w-3.5" aria-hidden />
            )}
            {meta.label}
          </span>

          {plan.isAiSuggested ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#4F46E5] dark:bg-indigo-950/70 dark:text-indigo-300">
              <Sparkles className="h-3 w-3" aria-hidden />
              AI Suggested: {plan.discountPercent}%
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onChangeOverride({ discountPercent: plan.discountPercent, applied: plan.isApplied })}
              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-slate-600 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-gray-300 dark:hover:bg-gray-800"
              title="Reset discount back to AI suggested markdown"
            >
              <RotateCcw className="h-3 w-3" aria-hidden />
              AI: {plan.discountPercent}%
            </button>
          )}
        </div>

        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
              {plan.sku}
            </span>
            {onEditSku && (
              <button
                type="button"
                onClick={() => onEditSku(plan.skuId)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[#4F46E5] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-indigo-300 dark:hover:bg-gray-700"
              >
                <Pencil className="h-3 w-3" aria-hidden />
                Edit SKU
              </button>
            )}
          </div>
          <h4 className="mt-0.5 text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">{plan.name}</h4>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {plan.category} · {plan.supplier}
          </p>
        </div>

        {(expiryTag || excessTag) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {expiryTag && (
              <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
                {expiryTag}
              </span>
            )}
            {excessTag && (
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200">
                {excessTag}
              </span>
            )}
          </div>
        )}

        <div className="mt-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Markdown %</span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDiscount(plan.activeDiscount - 5)}
                disabled={plan.activeDiscount <= 0}
                aria-label={`Decrease markdown for ${plan.sku} by 5 percent`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-slate-700 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-200 dark:hover:bg-gray-700"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden />
              </button>
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={70}
                  step={1}
                  value={discountText}
                  aria-label={`Markdown percentage for ${plan.sku}`}
                  onFocus={() => setEditingDiscount(true)}
                  onChange={handleDiscountInputChange}
                  onBlur={handleDiscountBlur}
                  className="h-7 w-14 rounded-md border border-[#E2E8F0] bg-white px-1.5 text-center text-xs font-semibold tabular-nums text-[#0F172A] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6]"
                />
                <span className="text-xs font-medium text-slate-500 dark:text-gray-400">%</span>
              </div>
              <button
                type="button"
                onClick={() => setDiscount(plan.activeDiscount + 5)}
                disabled={plan.activeDiscount >= 70}
                aria-label={`Increase markdown for ${plan.sku} by 5 percent`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-slate-700 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-200 dark:hover:bg-gray-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </div>

          <p className="mt-2 text-xs tabular-nums text-slate-600 dark:text-gray-300">
            Unit price:{" "}
            <span className="line-through text-slate-400 dark:text-gray-500">
              {formatINR(plan.sellingPrice)}
            </span>{" "}
            →{" "}
            <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
              Clearance {formatINR(plan.discountedUnitPrice)}
            </strong>
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-2.5 dark:border-[#374151]">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Units to clear</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                {formatQty(plan.unitsToClear)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-gray-400">of {formatQty(plan.currentStock)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Locked capital</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                {formatINR(plan.lockedCapital)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Recoverable</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatINR(plan.liveRecoverableCash)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 dark:border-[#374151]">
        <p className="text-xs leading-5 text-slate-600 dark:text-gray-300">{plan.narrative}</p>
        <button
          type="button"
          aria-pressed={plan.isApplied}
          onClick={() =>
            onChangeOverride({
              discountPercent: plan.activeDiscount,
              applied: !plan.isApplied,
            })
          }
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
            plan.isApplied
              ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
          }`}
        >
          <Check className="h-3.5 w-3.5" aria-hidden />
          {plan.isApplied ? `On ${plan.activeDiscount}% Markdown ✓` : "✓ Apply Markdown"}
        </button>
      </div>
    </article>
  );
}

export function RescueTab({
  plans,
  sellingPriceById,
  overrides,
  onChangeOverride,
  onEditSku,
}: RescueTabProps) {
  const [markdownAnnouncement, setMarkdownAnnouncement] = useState("");
  const { nearExpiryPlans, deadStockPlans, totals, topRecovery } = useMemo(() => {
    const enriched: EnrichedRescuePlan[] = plans.map((plan) => {
      const override = overrides[plan.skuId];
      const sellingPrice =
        sellingPriceById.get(plan.skuId) ??
        (plan.unitsToClear > 0 && plan.discountPercent < 100
          ? plan.recoverableCash / (plan.unitsToClear * (1 - plan.discountPercent / 100))
          : 0);
      const activeDiscount =
        override?.discountPercent !== undefined ? clampDiscount(override.discountPercent) : plan.discountPercent;
      const discountedUnitPrice = sellingPrice * (1 - activeDiscount / 100);
      const liveRecoverableCash = computeLiveRecovery(plan.unitsToClear, sellingPrice, activeDiscount);
      return {
        ...plan,
        sellingPrice,
        activeDiscount,
        discountedUnitPrice,
        liveRecoverableCash,
        isAiSuggested: activeDiscount === plan.discountPercent,
        isApplied: Boolean(override?.applied),
      };
    });

    const expiryList = enriched.filter((plan) => plan.trigger === "expiry" || plan.trigger === "both");
    const deadList = enriched.filter((plan) => plan.trigger === "dead-stock");
    const summary = enriched.reduce(
      (acc, plan) => {
        acc.locked += plan.lockedCapital;
        acc.recoverable += plan.liveRecoverableCash;
        acc.units += plan.unitsToClear;
        return acc;
      },
      { locked: 0, recoverable: 0, units: 0 },
    );
    const highestRecovery =
      enriched.length > 0
        ? [...enriched].sort((a, b) => b.liveRecoverableCash - a.liveRecoverableCash)[0]
        : null;

    return {
      nearExpiryPlans: expiryList,
      deadStockPlans: deadList,
      topRecovery: highestRecovery,
      totals: {
        ...summary,
        expiryLocked: expiryList.reduce((sum, p) => sum + p.lockedCapital, 0),
        expiryRecoverable: expiryList.reduce((sum, p) => sum + p.liveRecoverableCash, 0),
        deadLocked: deadList.reduce((sum, p) => sum + p.lockedCapital, 0),
        deadRecoverable: deadList.reduce((sum, p) => sum + p.liveRecoverableCash, 0),
        appliedCount: enriched.filter((p) => p.isApplied).length,
      },
    };
  }, [plans, overrides, sellingPriceById]);

  function handleCardOverride(plan: EnrichedRescuePlan, next: RescueMarkdownOverride) {
    if (next.applied !== plan.isApplied) {
      const pct = next.discountPercent ?? plan.activeDiscount;
      setMarkdownAnnouncement(
        next.applied
          ? `Applied ${pct}% markdown for ${plan.sku} (${plan.name}).`
          : `Removed active markdown for ${plan.sku} (${plan.name}).`,
      );
    }
    onChangeOverride(plan.skuId, next);
  }

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite">
        {markdownAnnouncement}
      </div>
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-slate-600 shadow-card dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-300 sm:text-sm">
        <Sparkles className="h-4 w-4 shrink-0 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
        <p>
          <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Smart Tip:</strong>{" "}
          {topRecovery ? (
            <>
              Highest-recovery clearance batch is{" "}
              <strong className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                {topRecovery.name} ({topRecovery.sku})
              </strong>{" "}
              — a {topRecovery.activeDiscount}% markdown across {formatQty(topRecovery.unitsToClear)} units recovers{" "}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {formatINR(topRecovery.liveRecoverableCash)}
              </span>
              .
            </>
          ) : (
            "No near-expiry batches or overstock items require clearance under the current settings."
          )}
        </p>
      </div>

      <section
        aria-label="Expiry and dead-stock rescue summary"
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-card transition-colors duration-200 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-gray-500 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-lg bg-[#4F46E5]/10 p-2 text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-indigo-300">
            <Flame className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Expiry &amp; Dead-Stock Rescue</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-gray-400">
              Adjust clearance markdowns (0%–70%) to preview live unit prices and cash recovery, then confirm active markdowns for your store team.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#374151] sm:grid-cols-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Locked capital at risk"
                tip="Cost value (units × unit cost) tied up in near-expiry batches or excess cover above 60 days."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatINR(totals.locked)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              Across {formatQty(totals.units)} units in {plans.length} SKU{plans.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Estimated cash recovery"
                tip="Live projected cash brought back by clearing these units at each card's active markdown %."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatINR(totals.recoverable)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              Updates live as you adjust markdowns
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Two-track breakdown"
                tip="Counts separated between time-sensitive batch expiries and non-expiring excess inventory, plus applied markdowns."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
              {nearExpiryPlans.length} near-expiry · {deadStockPlans.length} dead-stock
            </p>
            <p aria-live="polite" className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
              {totals.appliedCount} markdown{totals.appliedCount === 1 ? "" : "s"} confirmed active
            </p>
          </div>
        </div>
      </section>

      {plans.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center shadow-card dark:border-[#374151] dark:bg-[#1F2937]">
          <Sparkles className="mx-auto h-8 w-8 text-[#4F46E5] dark:text-indigo-300" aria-hidden />
          <h3 className="mt-3 text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
            No expiry or dead-stock clearance needed
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">
            All stocked items have over 30 days before expiry and stay within the 60-day cover ceiling.
          </p>
        </section>
      ) : (
        <>
          <section aria-label="Near-Expiry Batches (Urgent Clearance)" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-card dark:border-[#374151] dark:bg-[#1F2937]">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-amber-500/15 p-1.5 text-amber-600 dark:text-amber-400">
                  <Clock className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                    Near-Expiry Batches (Urgent Clearance)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    Batches expiring within 30 days. Markdown depth scales from 20% to 60% as expiry nears.
                  </p>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <span className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  {nearExpiryPlans.length} batch{nearExpiryPlans.length === 1 ? "" : "es"}
                </span>
                <span className="text-slate-500 dark:text-gray-400">
                  {" "}
                  · {formatINR(totals.expiryLocked)} locked · {formatINR(totals.expiryRecoverable)} recoverable
                </span>
              </div>
            </div>

            {nearExpiryPlans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-6 text-center text-sm text-slate-500 dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-400">
                No batches are expiring within the next 30 days.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {nearExpiryPlans.map((plan) => (
                  <ClearanceCard
                    key={plan.skuId}
                    plan={plan}
                    onChangeOverride={(next) => handleCardOverride(plan, next)}
                    onEditSku={onEditSku}
                  />
                ))}
              </div>
            )}
          </section>

          <section aria-label="Overstock & Dead-Stock (Capital Unlock)" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-card dark:border-[#374151] dark:bg-[#1F2937]">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-blue-500/15 p-1.5 text-blue-600 dark:text-blue-400">
                  <PackageX className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                    Overstock &amp; Dead-Stock (Capital Unlock)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    Non-expiring slow movers above the 60-day cover ceiling or with zero 7-day sales.
                  </p>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <span className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  {deadStockPlans.length} SKU{deadStockPlans.length === 1 ? "" : "s"}
                </span>
                <span className="text-slate-500 dark:text-gray-400">
                  {" "}
                  · {formatINR(totals.deadLocked)} locked · {formatINR(totals.deadRecoverable)} recoverable
                </span>
              </div>
            </div>

            {deadStockPlans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-6 text-center text-sm text-slate-500 dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-400">
                No overstock or dead-stock SKUs outside the 60-day healthy cover ceiling.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {deadStockPlans.map((plan) => (
                  <ClearanceCard
                    key={plan.skuId}
                    plan={plan}
                    onChangeOverride={(next) => handleCardOverride(plan, next)}
                    onEditSku={onEditSku}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
      </div>
    </>
  );
}
