"use client";

import { BarChart3, Pencil, Search, Table2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDays, formatINR, formatNumber, formatQty } from "@/lib/format";
import type { DatasetId, SkuAnalysis, SkuItem, StockRiskStatus } from "@/lib/types";
import { AbcBadge, NearExpiryBadge, StatusPill } from "./StatusPill";
import { HeaderTooltip } from "./Tooltip";

export type OverviewBucket = "all" | "low-stock" | "expiry" | "overstock" | "healthy";
export type OverviewViewMode = "analytics" | "table";

const STATUS_COLOR: Record<StockRiskStatus | "Near Expiry", string> = {
  Critical: "#EF4444",
  Warning: "#F59E0B",
  Healthy: "#10B981",
  Overstock: "#2563EB",
  "Near Expiry": "#F97316",
};

const STOCK_STATUS_ORDER: StockRiskStatus[] = ["Critical", "Warning", "Healthy", "Overstock"];

const DAY_LABELS = ["D-6", "D-5", "D-4", "D-3", "D-2", "Yesterday", "Latest"];

interface RunwayPoint {
  label: string;
  name: string;
  days: number;
  actual: number | null;
  status: StockRiskStatus;
  isNearExpiry: boolean;
}

function RunwayTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: RunwayPoint }> }) {
  if (!active || !payload?.[0]) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm shadow-lg dark:border-[#374151] dark:bg-[#1F2937]">
      <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">{point.name}</p>
      <p className="text-slate-600 dark:text-gray-300">
        {point.actual === null ? "No demand, so stock is not draining." : `${point.actual.toFixed(1)} days until stockout`}
      </p>
      <p className="text-slate-500 dark:text-gray-400">
        {point.status}
        {point.isNearExpiry ? " · Near Expiry" : ""}
      </p>
    </div>
  );
}

function ChartPlaceholder() {
  return <div className="h-full w-full rounded-xl bg-slate-100/70 dark:bg-gray-800/40" aria-hidden />;
}

interface OverviewTabProps {
  datasetId?: DatasetId;
  mounted?: boolean;
  analyses: SkuAnalysis[];
  view: OverviewViewMode;
  onViewChange: (view: OverviewViewMode) => void;
  bucket: OverviewBucket;
  onBucketChange: (bucket: OverviewBucket) => void;
  onEditSku?: (sku: SkuItem) => void;
  darkMode?: boolean;
}

export function OverviewTab({
  datasetId = "medcare",
  mounted = true,
  analyses,
  view,
  onViewChange,
  bucket,
  onBucketChange,
  onEditSku,
  darkMode = false,
}: OverviewTabProps) {
  const [query, setQuery] = useState("");
  const [abc, setAbc] = useState<"All" | "A" | "B" | "C">("All");

  const gridStroke = darkMode ? "#374151" : "#E2E8F0";
  const axisTickFill = darkMode ? "#D1D5DB" : "#475569";
  const chartTooltipStyle = darkMode
    ? { backgroundColor: "#1F2937", borderColor: "#374151", color: "#F3F4F6", borderRadius: "0.5rem" }
    : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", color: "#0F172A", borderRadius: "0.5rem" };

  const trend = DAY_LABELS.map((day, index) => ({
    day,
    units: analyses.reduce((sum, row) => sum + (row.sku.dailySales[index] ?? 0), 0),
  }));

  const runway: RunwayPoint[] = analyses
    .map((row) => ({
      label: row.sku.sku,
      name: row.sku.name,
      days: row.daysUntilStockout === null ? 90 : Math.min(90, row.daysUntilStockout),
      actual: row.daysUntilStockout,
      status: row.stockRiskStatus,
      isNearExpiry: row.isNearExpiry,
    }))
    .sort((a, b) => {
      if (a.actual === null && b.actual === null) return a.label.localeCompare(b.label);
      if (a.actual === null) return 1;
      if (b.actual === null) return -1;
      return a.actual - b.actual;
    });

  const riskCounts: Array<{ status: StockRiskStatus | "Near Expiry"; count: number }> = [
    ...STOCK_STATUS_ORDER.map((name) => ({
      status: name,
      count: analyses.filter((row) => row.stockRiskStatus === name).length,
    })),
    {
      status: "Near Expiry",
      count: analyses.filter((row) => row.isNearExpiry).length,
    },
  ];

  const bucketCounts = useMemo(
    () => ({
      all: analyses.length,
      "low-stock": analyses.filter((row) => row.stockRiskStatus === "Critical" || row.stockRiskStatus === "Warning").length,
      expiry: analyses.filter((row) => row.isNearExpiry).length,
      overstock: analyses.filter((row) => row.stockRiskStatus === "Overstock").length,
      healthy: analyses.filter((row) => row.stockRiskStatus === "Healthy").length,
    }),
    [analyses],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return analyses
      .filter((row) => {
        if (bucket === "low-stock") return row.stockRiskStatus === "Critical" || row.stockRiskStatus === "Warning";
        if (bucket === "expiry") return row.isNearExpiry;
        if (bucket === "overstock") return row.stockRiskStatus === "Overstock";
        if (bucket === "healthy") return row.stockRiskStatus === "Healthy";
        return true;
      })
      .filter((row) => (abc === "All" ? true : row.abcClass === abc))
      .filter((row) => {
        if (!needle) return true;
        const haystack = `${row.sku.sku} ${row.sku.name} ${row.sku.category} ${row.sku.supplier}`.toLowerCase();
        return haystack.includes(needle);
      })
      .sort(
        (a, b) =>
          STOCK_STATUS_ORDER.indexOf(a.stockRiskStatus) - STOCK_STATUS_ORDER.indexOf(b.stockRiskStatus) ||
          (a.daysUntilStockout ?? 999) - (b.daysUntilStockout ?? 999),
      );
  }, [analyses, query, bucket, abc]);

  const bucketPills: Array<{ id: OverviewBucket; label: string; count: number }> = [
    { id: "all", label: "All", count: bucketCounts.all },
    { id: "low-stock", label: "Low Stock (Critical & Warning)", count: bucketCounts["low-stock"] },
    { id: "expiry", label: "Expiry Risk", count: bucketCounts.expiry },
    { id: "overstock", label: "Overstock / Dead Stock", count: bucketCounts.overstock },
    { id: "healthy", label: "Healthy", count: bucketCounts.healthy },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Portfolio Overview views"
          className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-card dark:border-[#374151] dark:bg-[#1F2937]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "analytics"}
            onClick={() => onViewChange("analytics")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 sm:text-sm ${
              view === "analytics"
                ? "bg-[#4F46E5] text-white shadow-xs dark:bg-[#6366F1]"
                : "text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-[#F3F4F6]"
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden />
            <span>Visual Analytics</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "table"}
            onClick={() => onViewChange("table")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 sm:text-sm ${
              view === "table"
                ? "bg-[#4F46E5] text-white shadow-xs dark:bg-[#6366F1]"
                : "text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-[#F3F4F6]"
            }`}
          >
            <Table2 className="h-4 w-4" aria-hidden />
            <span className="tabular-nums">SKU Risk Table ({analyses.length})</span>
          </button>
        </div>

        {view === "analytics" ? (
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Showing 3 visual diagnostics · Switch to SKU Risk Table to search or edit rows
          </p>
        ) : (
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Showing {filtered.length} of {analyses.length} SKUs
          </p>
        )}
      </div>

      {view === "analytics" ? (
        <div role="tabpanel" aria-label="Visual Analytics" className="grid gap-5 xl:grid-cols-5">
          <section
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card transition-colors duration-200 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-gray-500 xl:col-span-3"
            aria-label="Stockout runway by SKU"
          >
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Stockout runway by SKU</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">
              Days of cover at the simulated demand. Bars cap at 90 for scale. Zero-demand SKUs sit at the cap.
            </p>
            <div className="mt-4 h-80 overflow-x-auto">
              <div className="h-full min-w-[680px]">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart key={datasetId} data={runway} margin={{ top: 8, right: 8, left: 0, bottom: 36 }}>
                      <CartesianGrid stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        angle={-40}
                        textAnchor="end"
                        height={60}
                        tick={{ fontSize: 11, fill: axisTickFill }}
                      />
                      <YAxis tick={{ fontSize: 11, fill: axisTickFill }} allowDecimals={false} />
                      <RechartsTooltip content={<RunwayTooltip />} />
                      <Bar
                        dataKey="days"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationBegin={0}
                        animationDuration={700}
                        animationEasing="ease-out"
                      >
                        {runway.map((point) => (
                          <Cell key={point.label} fill={STATUS_COLOR[point.status]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartPlaceholder />
                )}
              </div>
            </div>
          </section>

          <div className="grid gap-5 xl:col-span-2">
            <section
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card transition-colors duration-200 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-gray-500"
              aria-label="Risk category breakdown"
            >
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Risk category breakdown</h3>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Stock-level statuses plus independent 30-day Near Expiry count.
              </p>
              <div className="mt-3 h-40">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      key={datasetId}
                      data={riskCounts}
                      layout="vertical"
                      margin={{ top: 0, right: 12, left: 8, bottom: 0 }}
                    >
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: axisTickFill }} />
                      <YAxis type="category" dataKey="status" width={92} tick={{ fontSize: 11, fill: axisTickFill }} />
                      <RechartsTooltip
                        contentStyle={chartTooltipStyle}
                        labelStyle={{ color: darkMode ? "#F3F4F6" : "#0F172A", fontWeight: 600 }}
                        itemStyle={{ color: darkMode ? "#D1D5DB" : "#334155" }}
                        formatter={(value) => [`${value} SKUs`, "Count"]}
                      />
                      <Bar
                        dataKey="count"
                        radius={[0, 4, 4, 0]}
                        isAnimationActive={true}
                        animationBegin={0}
                        animationDuration={700}
                        animationEasing="ease-out"
                      >
                        {riskCounts.map((point) => (
                          <Cell key={point.status} fill={STATUS_COLOR[point.status]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartPlaceholder />
                )}
              </div>
            </section>

            <section
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-card transition-colors duration-200 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:hover:border-gray-500"
              aria-label="Seven day demand trend"
            >
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">7-day demand trend</h3>
              <p className="text-sm text-slate-500 dark:text-gray-400">
                Units sold across the catalogue, oldest day to latest.
              </p>
              <div className="mt-3 h-36">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart key={datasetId} data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: axisTickFill }} />
                      <YAxis tick={{ fontSize: 11, fill: axisTickFill }} allowDecimals={false} width={36} />
                      <RechartsTooltip
                        contentStyle={chartTooltipStyle}
                        labelStyle={{ color: darkMode ? "#F3F4F6" : "#0F172A", fontWeight: 600 }}
                        itemStyle={{ color: darkMode ? "#D1D5DB" : "#334155" }}
                        formatter={(value) => [`${formatNumber(Number(value), 0)} units`, "Sold"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="units"
                        stroke={darkMode ? "#818CF8" : "#4F46E5"}
                        fill={darkMode ? "rgba(99, 102, 241, 0.2)" : "#E0E7FF"}
                        strokeWidth={2}
                        isAnimationActive={true}
                        animationBegin={0}
                        animationDuration={700}
                        animationEasing="ease-out"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartPlaceholder />
                )}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <section
          id="overview-sku-table"
          role="tabpanel"
          className="animate-kpi-enter scroll-mt-24 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-card dark:border-[#374151] dark:bg-[#1F2937]"
          aria-label="SKU risk table"
        >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">SKU risk table</h3>
            <p className="text-sm text-slate-500 dark:text-gray-400">
              {filtered.length} of {analyses.length} SKUs
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block">
              <span className="sr-only">Search SKUs</span>
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-gray-400"
                aria-hidden
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, SKU, supplier"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] sm:w-64"
              />
            </label>
            <label className="text-sm">
              <span className="sr-only">Filter by ABC class</span>
              <select
                value={abc}
                onChange={(event) => setAbc(event.target.value as "All" | "A" | "B" | "C")}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
                aria-label="Filter by ABC class"
              >
                <option value="All">All ABC</option>
                <option value="A">Class A</option>
                <option value="B">Class B</option>
                <option value="C">Class C</option>
              </select>
            </label>
          </div>
        </div>

        <div role="group" aria-label="Quick risk bucket filters" className="mt-3 flex flex-wrap gap-1.5">
          {bucketPills.map((pill) => {
            const active = bucket === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => onBucketChange(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                  active
                    ? "bg-[#4F46E5] text-white dark:bg-[#6366F1]"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-slate-300 hover:bg-slate-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.25 text-[11px] tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-slate-600 dark:bg-[#1F2937] dark:text-gray-300"
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-[980px] w-full border-collapse text-left text-sm">
            <caption className="sr-only">SKU risk, cover, reorder point, and daily profit at risk</caption>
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
                    label="Product"
                    tip="Product name, category, and primary supplier."
                    align="start"
                  />
                </th>
                <th className="px-3 py-2 font-semibold">
                  <HeaderTooltip
                    label="ABC"
                    tip="Revenue importance tier: A = top 80% of daily revenue, B = next 15%, C = remaining 5%."
                  />
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  <HeaderTooltip
                    label="Stock"
                    tip="Current on-hand inventory units available for sale."
                    align="end"
                  />
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  <HeaderTooltip
                    label="Daily demand"
                    tip="Recency-weighted 7-day sales velocity adjusted for recent trend and simulator demand."
                    align="end"
                  />
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  <HeaderTooltip
                    label="Cover"
                    tip="Estimated days current stock will last at the simulated daily demand rate."
                    align="end"
                  />
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  <HeaderTooltip
                    label="ROP"
                    tip="Reorder Point: stock level that triggers a new order (lead-time demand plus safety buffer)."
                    align="end"
                  />
                </th>
                <th className="px-3 py-2 font-semibold">
                  <HeaderTooltip
                    label="Status"
                    tip="Stock-level risk status paired with an independent Near Expiry badge when expiring within 30 days."
                    align="start"
                  />
                </th>
                <th className="px-3 py-2 text-right font-semibold">
                  <HeaderTooltip
                    label="Profit at risk / day"
                    tip="Estimated daily gross margin exposed to stockout or daily capital bleeding toward expiry."
                    align="end"
                  />
                </th>
                {onEditSku && (
                  <th className="px-3 py-2 text-right font-semibold">
                    <HeaderTooltip
                      label="Action"
                      tip="Edit this SKU's stock, pricing, lead time, expiry date, or 7-day sales."
                      align="end"
                    />
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={onEditSku ? 10 : 9} className="py-8 text-center text-slate-500 dark:text-gray-400">
                    No SKUs match this search or filter.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.sku.id}
                    className="border-b border-slate-100 align-top transition-colors duration-150 ease-out hover:bg-indigo-50/40 motion-reduce:transition-none dark:border-[#374151]/70 dark:hover:bg-gray-800/70"
                  >
                    <td className="sticky left-0 bg-white py-3 pr-3 font-semibold tabular-nums text-[#0F172A] dark:bg-[#1F2937] dark:text-[#F3F4F6]">
                      {row.sku.sku}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">{row.sku.name}</p>
                      <p className="text-xs text-slate-500 dark:text-gray-400">
                        {row.sku.category} · {row.sku.supplier}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <AbcBadge abc={row.abcClass} />
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-gray-200">
                      {formatQty(row.sku.currentStock)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-gray-200">
                      {formatNumber(row.forecastDailyDemand, 1)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-gray-200">
                      {formatDays(row.daysUntilStockout)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-gray-200">
                      {formatNumber(row.reorderPoint, 0)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill status={row.stockRiskStatus} />
                        {row.isNearExpiry && <NearExpiryBadge daysToExpiry={row.daysToExpiry} />}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#0F172A] dark:text-gray-200">
                      {formatINR(row.dailyProfitAtRisk)}
                    </td>
                    {onEditSku && (
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onEditSku(row.sku)}
                          aria-label={`Edit ${row.sku.sku}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-indigo-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:text-[#F3F4F6] dark:hover:border-indigo-500/60 dark:hover:bg-gray-700"
                        >
                          <Pencil className="h-3 w-3" aria-hidden />
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </section>
      )}
    </div>
  );
}
