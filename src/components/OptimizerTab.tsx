"use client";

import { AlertCircle, CheckCircle2, Download, IndianRupee, RotateCcw, ShoppingCart, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { formatINR, formatNumber, formatQty } from "@/lib/format";
import type { OptimizerResult } from "@/lib/types";
import { AbcBadge, NearExpiryBadge, StatusPill } from "./StatusPill";
import { HeaderTooltip, MetricTooltip, Tooltip } from "./Tooltip";

interface OptimizerTabProps {
  optimizer: OptimizerResult;
  budget: number;
  defaultBudget: number;
  nearExpiryById?: Map<string, number | null>;
  onBudgetChange: (value: number) => void;
  onExportPurchaseOrder: () => void;
  onExportDeferred: () => void;
}

export function OptimizerTab({
  optimizer,
  budget,
  defaultBudget,
  nearExpiryById,
  onBudgetChange,
  onExportPurchaseOrder,
  onExportDeferred,
}: OptimizerTabProps) {
  const totalDemandCost =
    optimizer.spent + optimizer.deferred.reduce((sum, row) => sum + row.unfilledCost, 0);
  const rawMax = Math.max(defaultBudget * 2, Math.ceil(totalDemandCost * 1.1), 50000);
  const sliderMax = Math.ceil(rawMax / 5000) * 5000;
  const sliderStep = sliderMax >= 300000 ? 2500 : 500;
  const utilizationPct = optimizer.budget > 0 ? Math.min(100, (optimizer.spent / optimizer.budget) * 100) : 0;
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
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
              {formatINR(optimizer.spent)}
            </p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-gray-700">
              <div
                className="h-full rounded-full bg-[#4F46E5] transition-[width] duration-200 ease-out motion-reduce:transition-none dark:bg-[#6366F1]"
                style={{ width: `${utilizationPct}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
              {formatNumber(utilizationPct, 0)}% of budget used
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Remaining cash"
                tip="Unspent restock budget remaining after purchasing all affordable whole units."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
              {formatINR(optimizer.remaining)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">Unspent buffer</p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Profit protected"
                tip="Total gross margin defended by purchasing these recommended reorder quantities."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatINR(optimizer.totalProfitProtected)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">Gross margin defended</p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
            <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
              <MetricTooltip
                label="Line items"
                tip="Count of at-risk SKUs funded on the purchase order vs. deferred due to the budget cap."
              />
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
              {optimizer.orders.length} funded · {optimizer.deferred.length} deferred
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
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Optimal Purchase Order</h3>
              <p className="text-sm text-slate-500 dark:text-gray-400">
                {optimizer.orders.length === 0
                  ? "No purchase lines generated for the current budget and risk state."
                  : `${optimizer.orders.length} priority SKU${optimizer.orders.length === 1 ? "" : "s"} totaling ${formatINR(optimizer.spent)}`}
              </p>
            </div>
          </div>
          <Tooltip content="Download the funded purchase order lines as a CSV file ready for suppliers." align="end">
            <button
              type="button"
              onClick={onExportPurchaseOrder}
              disabled={optimizer.orders.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-sm font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
            >
              <Download className="h-4 w-4" aria-hidden />
              Export Purchase Order CSV
            </button>
          </Tooltip>
        </div>

        {optimizer.orders.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-sm text-slate-600 dark:border-[#374151] dark:bg-[#111827] dark:text-gray-300">
            {optimizer.deferred.length > 0
              ? "The available budget cannot fund a single whole unit of any at-risk SKU. Increase the budget slider above to build a purchase order."
              : "No SKUs are currently in Critical or Warning status under the active simulator settings."}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[980px] w-full border-collapse text-left text-sm">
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
                      tip="Whole units funded by the budget toward reaching this SKU's reorder point."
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
                </tr>
              </thead>
              <tbody>
                {optimizer.orders.map((order) => {
                  const expiryDays = nearExpiryById?.get(order.skuId);
                  return (
                    <tr
                      key={order.skuId}
                      className="border-b border-slate-100 align-top transition-colors duration-150 ease-out hover:bg-indigo-50/40 motion-reduce:transition-none dark:border-[#374151]/70 dark:hover:bg-gray-800/70"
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
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                        <span className="font-semibold">{formatQty(order.recommendedQty)}</span>
                        {order.recommendedQty < order.idealQty && (
                          <span className="block text-xs text-amber-600 dark:text-amber-400">
                            of {formatQty(order.idealQty)} needed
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
            {optimizer.deferred.length === 0 ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden />
            ) : (
              <AlertCircle className="h-5 w-5 text-amber-500" aria-hidden />
            )}
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                Deferred &amp; Partially Funded Items
              </h3>
              <p className="text-sm text-slate-500 dark:text-gray-400">
                {optimizer.deferred.length === 0
                  ? "Every at-risk SKU is fully funded up to its reorder point."
                  : `${optimizer.deferred.length} item${optimizer.deferred.length === 1 ? "" : "s"} left short of reorder point due to the budget cap.`}
              </p>
            </div>
          </div>
          {optimizer.deferred.length > 0 && (
            <Tooltip content="Download the unfunded or partially deferred SKU shortfalls as a CSV file." align="end">
              <button
                type="button"
                onClick={onExportDeferred}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <Download className="h-4 w-4" aria-hidden />
                Export Deferred CSV
              </button>
            </Tooltip>
          )}
        </div>

        {optimizer.deferred.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[820px] w-full border-collapse text-left text-sm">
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
                </tr>
              </thead>
              <tbody>
                {optimizer.deferred.map((item) => {
                  const expiryDays = nearExpiryById?.get(item.skuId);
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
