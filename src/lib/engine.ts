import { formatINR } from "./format";
import type {
  DailySales,
  DemandForecast,
  DeferredRecommendation,
  ExpiryRescuePlan,
  KpiSummary,
  OptimizerResult,
  ReorderRecommendation,
  SimulationParams,
  SkuAnalysis,
  SkuItem,
  StockRiskStatus,
} from "./types";

/**
 * StockSense intelligence engine.
 *
 * Every function is pure: the same SKUs, simulator settings, and as-of date
 * always produce the same forecast, risk, purchase order, and rescue plan.
 * Money is tracked in paise (1/100 rupee) so a purchase order can never
 * exceed the cash budget because of floating-point drift.
 */

const RECENCY_WEIGHTS = [1, 1.2, 1.4, 1.6, 1.8, 2.2, 2.8] as const;
const WEIGHT_TOTAL = RECENCY_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
const TREND_MIN = 0.6;
const TREND_MAX = 1.6;
/** Cover above this many days is excess, and the surplus is a clearance candidate. */
const HEALTHY_COVER_DAYS = 60;
const EXPIRY_WINDOW_DAYS = 30;

export function clampDemandMultiplier(multiplier: number): number {
  if (!Number.isFinite(multiplier) || multiplier < 0) return 0;
  return multiplier;
}

export function clampLeadDelay(days: number): number {
  if (!Number.isFinite(days) || days < 0) return 0;
  return days;
}

function sevenDays(sales: number[]): DailySales {
  const next: number[] = [];
  for (let i = 0; i < 7; i += 1) {
    const value = sales[i];
    next.push(Number.isFinite(value) ? Math.max(0, value) : 0);
  }
  return next as DailySales;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function populationStdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = average(values);
  const variance = average(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

/**
 * Trend-adjusted daily demand.
 *
 * 1. Take a recency-weighted average of the last 7 days (latest day weighs 2.8×).
 * 2. Compare the latest 3 days with the earliest 3 days. The ratio is clamped
 *    to 0.6–1.6 so a single festival spike bends the forecast without exploding it.
 * 3. Multiply by the simulator (festival surge or demand drop).
 *
 * A week of zeros stays at zero. A week that starts at zero and then sells
 * uses a modest 1.35 emerging-demand factor instead of dividing by zero.
 */
export function forecastDailyDemand(dailySales: number[], demandMultiplier: number): DemandForecast {
  const sales = sevenDays(dailySales);
  const multiplier = clampDemandMultiplier(demandMultiplier);

  if (sales.every((value) => value === 0)) {
    return {
      weightedAverage: 0,
      trendFactor: 1,
      baselineDailyDemand: 0,
      forecastDailyDemand: 0,
    };
  }

  const weightedAverage =
    sales.reduce((sum, value, index) => sum + value * RECENCY_WEIGHTS[index], 0) / WEIGHT_TOTAL;
  const older = average(sales.slice(0, 3));
  const recent = average(sales.slice(4, 7));

  let trendFactor = 1;
  if (older > 0) {
    trendFactor = Math.min(TREND_MAX, Math.max(TREND_MIN, recent / older));
  } else if (recent > 0) {
    trendFactor = 1.35;
  }

  const baselineDailyDemand = weightedAverage * trendFactor;
  return {
    weightedAverage,
    trendFactor,
    baselineDailyDemand,
    forecastDailyDemand: baselineDailyDemand * multiplier,
  };
}

/** Policy safety buffer. At least 2 days, and longer when the supplier is slow. */
export function safetyDaysFor(leadTimeDays: number): number {
  return Math.max(2, Math.max(0, leadTimeDays) * 0.4);
}

/**
 * 1 when the week is flat. Each extra point of coefficient of variation adds
 * the same amount, capped so a one-off spike cannot triple the buffer.
 */
export function demandNoiseFor(dailySales: number[]): number {
  const sales = sevenDays(dailySales);
  const mean = average(sales);
  if (mean <= 0) return 1;
  const cv = populationStdDev(sales) / mean;
  return 1 + Math.min(0.75, cv);
}

export function parseIsoDateUtc(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

/** Whole days from `asOfISO` to `expiryISO`. Negative when the item has already expired. */
export function daysUntilDate(asOfISO: string, expiryISO: string | null): number | null {
  if (!expiryISO) return null;
  const asOf = parseIsoDateUtc(asOfISO);
  const expiry = parseIsoDateUtc(expiryISO);
  if (asOf === null || expiry === null) return null;
  return Math.round((expiry - asOf) / 86_400_000);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function assignStockRisk(input: {
  stock: number;
  forecast: number;
  leadTime: number;
  reorderPoint: number;
}): StockRiskStatus {
  const { stock, forecast, leadTime, reorderPoint } = input;
  const cover = forecast > 0 ? stock / forecast : null;

  if (forecast > 0 && (stock <= 0 || (cover !== null && cover <= leadTime))) {
    return "Critical";
  }
  if (stock > 0 && (forecast <= 0 || (cover !== null && cover > HEALTHY_COVER_DAYS))) {
    return "Overstock";
  }
  if (forecast > 0 && stock <= reorderPoint) return "Warning";
  return "Healthy";
}

function profitAtRisk(input: {
  stockStatus: StockRiskStatus;
  isNearExpiry: boolean;
  margin: number;
  forecast: number;
  stock: number;
  unitCost: number;
  daysToExpiry: number | null;
  daysOfCover: number | null;
  leadTime: number;
  safetyDays: number;
}): number {
  const { stockStatus, isNearExpiry, margin, forecast, stock, unitCost, daysToExpiry, daysOfCover, leadTime, safetyDays } = input;
  let stockoutRisk = 0;
  if (stockStatus === "Critical") {
    stockoutRisk = Math.max(0, margin) * forecast;
  } else if (stockStatus === "Warning") {
    const buffer = Math.max(0, (daysOfCover ?? 0) - leadTime);
    const exposure = Math.min(1, Math.max(0, 1 - buffer / Math.max(safetyDays, 0.0001)));
    stockoutRisk = Math.max(0, margin) * forecast * exposure;
  }
  const expiryRisk = isNearExpiry ? (stock * unitCost) / (daysToExpiry !== null && daysToExpiry > 0 ? daysToExpiry : 1) : 0;
  return Math.max(stockoutRisk, expiryRisk);
}

export function analyzePortfolio(
  skus: SkuItem[],
  params: SimulationParams,
  asOfISO: string,
): SkuAnalysis[] {
  const multiplier = clampDemandMultiplier(params.demandMultiplier);
  const delay = clampLeadDelay(params.leadTimeDelayDays);

  const drafts = skus.map((sku) => {
    const forecast = forecastDailyDemand(sku.dailySales, multiplier);
    const adjustedLeadTime = Math.max(0, sku.leadTimeDays + delay);
    const safetyDays = safetyDaysFor(adjustedLeadTime);
    const demandNoise = demandNoiseFor(sku.dailySales);
    const safetyStock = forecast.forecastDailyDemand * safetyDays * demandNoise;
    const reorderPoint = forecast.forecastDailyDemand * adjustedLeadTime + safetyStock;
    const daysUntilStockout =
      forecast.forecastDailyDemand > 0 ? Math.max(0, sku.currentStock) / forecast.forecastDailyDemand : null;
    const daysToExpiry = daysUntilDate(asOfISO, sku.expiryDate);
    const excessCoverDays =
      daysUntilStockout === null
        ? sku.currentStock > 0
          ? Number.POSITIVE_INFINITY
          : null
        : daysUntilStockout > HEALTHY_COVER_DAYS
          ? daysUntilStockout - HEALTHY_COVER_DAYS
          : null;
    return {
      sku,
      forecast,
      adjustedLeadTime,
      safetyDays,
      demandNoise,
      safetyStock,
      reorderPoint,
      daysUntilStockout,
      daysToExpiry,
      excessCoverDays,
      dailyRevenue: sku.sellingPrice * forecast.forecastDailyDemand,
    };
  });

  const totalRevenue = drafts.reduce((sum, row) => sum + Math.max(0, row.dailyRevenue), 0);
  const ranked = [...drafts].sort((a, b) => b.dailyRevenue - a.dailyRevenue || a.sku.sku.localeCompare(b.sku.sku));
  const abcById = new Map<string, { abcClass: SkuAnalysis["abcClass"]; revenueShare: number }>();
  let cursor = 0;
  for (const row of ranked) {
    const revenue = Math.max(0, row.dailyRevenue);
    const share = totalRevenue > 0 ? revenue / totalRevenue : 0;
    const startPct = totalRevenue > 0 ? cursor / totalRevenue : 1;
    cursor += revenue;
    const abcClass = totalRevenue <= 0 ? "C" : startPct < 0.8 ? "A" : startPct < 0.95 ? "B" : "C";
    abcById.set(row.sku.id, { abcClass, revenueShare: share });
  }

  return drafts.map((row) => {
    const stock = Math.max(0, row.sku.currentStock);
    const unitMargin = row.sku.sellingPrice - row.sku.unitCost;
    const abc = abcById.get(row.sku.id) ?? { abcClass: "C" as const, revenueShare: 0 };
    const stockRiskStatus = assignStockRisk({
      stock,
      forecast: row.forecast.forecastDailyDemand,
      leadTime: row.adjustedLeadTime,
      reorderPoint: row.reorderPoint,
    });
    const isNearExpiry = row.daysToExpiry !== null && row.daysToExpiry <= EXPIRY_WINDOW_DAYS && stock > 0;
    const dailyProfitAtRisk = profitAtRisk({
      stockStatus: stockRiskStatus,
      isNearExpiry,
      margin: unitMargin,
      forecast: row.forecast.forecastDailyDemand,
      stock,
      unitCost: row.sku.unitCost,
      daysToExpiry: row.daysToExpiry,
      daysOfCover: row.daysUntilStockout,
      leadTime: row.adjustedLeadTime,
      safetyDays: row.safetyDays,
    });

    return {
      sku: row.sku,
      forecast: row.forecast,
      forecastDailyDemand: row.forecast.forecastDailyDemand,
      adjustedLeadTime: row.adjustedLeadTime,
      safetyDays: row.safetyDays,
      demandNoise: row.demandNoise,
      safetyStock: row.safetyStock,
      reorderPoint: row.reorderPoint,
      daysUntilStockout: row.daysUntilStockout,
      daysToExpiry: row.daysToExpiry,
      abcClass: abc.abcClass,
      revenueShare: abc.revenueShare,
      dailyRevenue: row.dailyRevenue,
      stockRiskStatus,
      isNearExpiry,
      riskStatus: stockRiskStatus,
      dailyProfitAtRisk,
      inventoryValue: stock * row.sku.unitCost,
      unitMargin,
      excessCoverDays: row.excessCoverDays,
    };
  });
}

interface Candidate {
  analysis: SkuAnalysis;
  idealQty: number;
  unitCostPaise: number;
  marginPaise: number;
  profitPerRupee: number;
}

function idealOrderQty(analysis: SkuAnalysis): number {
  const gap = analysis.reorderPoint - Math.max(0, analysis.sku.currentStock);
  if (gap <= 1e-6) return 0;
  return Math.ceil(gap - 1e-9);
}

function profitPerRupee(marginPaise: number, unitCostPaise: number): number {
  if (unitCostPaise > 0) return marginPaise / unitCostPaise;
  return marginPaise > 0 ? Number.POSITIVE_INFINITY : 0;
}

function ratioPhrase(ratio: number): string {
  if (!Number.isFinite(ratio)) return "an effectively unlimited return because the unit cost is zero";
  return `${formatINR(ratio)} of margin for every ₹1 spent`;
}

/**
 * Budget-constrained reorder.
 *
 * Only Critical and Warning SKUs are bought. Each is scored by margin protected
 * per rupee of cost (a fractional knapsack). Cash is then walked down that list
 * in whole units. A SKU is filled as far as the remaining cash allows; the rest
 * of the list keeps whatever is left, so a cheap high-return item is never
 * blocked by an earlier SKU that did not fit.
 */
export function optimizeReorder(analyses: SkuAnalysis[], budget: number): OptimizerResult {
  const safeBudget = Number.isFinite(budget) ? Math.max(0, budget) : 0;
  const budgetPaise = Math.floor(safeBudget * 100 + 1e-9);

  const candidates: Candidate[] = [];
  for (const analysis of analyses) {
    const atRisk = analysis.stockRiskStatus === "Critical" || analysis.stockRiskStatus === "Warning";
    if (!atRisk || analysis.forecastDailyDemand <= 0) continue;
    const idealQty = idealOrderQty(analysis);
    if (idealQty <= 0) continue;
    const unitCostPaise = Math.max(0, Math.round(analysis.sku.unitCost * 100));
    const marginPaise = Math.round(analysis.sku.sellingPrice * 100) - unitCostPaise;
    const protectedMarginPaise = Math.max(0, marginPaise);
    candidates.push({
      analysis,
      idealQty,
      unitCostPaise,
      marginPaise: protectedMarginPaise,
      profitPerRupee: profitPerRupee(protectedMarginPaise, unitCostPaise),
    });
  }

  const abcRank: Record<SkuAnalysis["abcClass"], number> = { A: 0, B: 1, C: 2 };
  candidates.sort((a, b) => {
    const aInf = !Number.isFinite(a.profitPerRupee);
    const bInf = !Number.isFinite(b.profitPerRupee);
    if (aInf !== bInf) return aInf ? -1 : 1;
    if (a.profitPerRupee !== b.profitPerRupee) return b.profitPerRupee - a.profitPerRupee;
    if (a.analysis.dailyProfitAtRisk !== b.analysis.dailyProfitAtRisk) {
      return b.analysis.dailyProfitAtRisk - a.analysis.dailyProfitAtRisk;
    }
    const abcGap = abcRank[a.analysis.abcClass] - abcRank[b.analysis.abcClass];
    if (abcGap !== 0) return abcGap;
    return a.analysis.sku.name.localeCompare(b.analysis.sku.name);
  });

  let remainingPaise = budgetPaise;
  const allocations = candidates.map((candidate) => {
    let qty = 0;
    if (candidate.unitCostPaise === 0) {
      qty = candidate.idealQty;
    } else {
      const affordable = Math.floor(remainingPaise / candidate.unitCostPaise);
      qty = Math.max(0, Math.min(candidate.idealQty, affordable));
      remainingPaise -= qty * candidate.unitCostPaise;
    }
    return { candidate, qty };
  });

  const spentPaise = budgetPaise - remainingPaise;
  const orders: ReorderRecommendation[] = [];
  const deferred: DeferredRecommendation[] = [];

  allocations.forEach((allocation, index) => {
    const { candidate, qty } = allocation;
    const { analysis, idealQty, unitCostPaise, marginPaise, profitPerRupee: ratio } = candidate;
    const rank = index + 1;
    const of = candidates.length;
    const cover =
      analysis.daysUntilStockout === null ? "no measurable drain" : `${analysis.daysUntilStockout.toFixed(1)} days of cover`;
    const lead = `${analysis.adjustedLeadTime.toFixed(analysis.adjustedLeadTime % 1 === 0 ? 0 : 1)} days`;

    if (qty > 0) {
      const orderCost = (qty * unitCostPaise) / 100;
      const profitProtected = (qty * marginPaise) / 100;
      const partial = qty < idealQty;
      const reason = partial
        ? `Ranked #${rank} of ${of} at-risk SKUs because it protects ${ratioPhrase(ratio)}. Stock has ${cover} against a ${lead} lead time, so this is a partial order: the cash only covers ${qty} of the ${idealQty} units needed to reach the reorder point.`
        : `Ranked #${rank} of ${of} at-risk SKUs because it protects ${ratioPhrase(ratio)}. Stock has ${cover} against a ${lead} lead time, so buying ${qty} units restores the reorder point and protects this margin inside the budget.`;
      orders.push({
        skuId: analysis.sku.id,
        sku: analysis.sku.sku,
        name: analysis.sku.name,
        category: analysis.sku.category,
        supplier: analysis.sku.supplier,
        abcClass: analysis.abcClass,
        riskStatus: analysis.riskStatus,
        recommendedQty: qty,
        idealQty,
        unitCost: unitCostPaise / 100,
        orderCost,
        profitProtected,
        profitPerRupee: ratio,
        reason,
      });
    }

    const unfilled = idealQty - qty;
    if (unfilled > 0) {
      const unfilledCost = (unfilled * unitCostPaise) / 100;
      const profitLeftUnprotected = (unfilled * marginPaise) / 100;
      const leftover = remainingPaise / 100;
      let reason: string;
      if (budgetPaise === 0) {
        reason = `No restock cash is available. This SKU still needs ${unfilled} units (${formatINR(unfilledCost)}) to reach its reorder point.`;
      } else if (qty > 0) {
        reason = `Short by ${unfilled} units (${formatINR(unfilledCost)}) after a partial purchase. Leftover cash is ${formatINR(leftover)}, which cannot buy another unit.`;
      } else if (unitCostPaise > remainingPaise) {
        reason = `Ranked #${rank} of ${of} by margin per rupee (${ratioPhrase(ratio)}). One unit costs ${formatINR(unitCostPaise / 100)} and this purchase order has ${formatINR(leftover)} left, so all ${unfilled} units (${formatINR(unfilledCost)}) stay off the order.`;
      } else {
        reason = `Ranked #${rank} of ${of} by margin per rupee (${ratioPhrase(ratio)}). Higher-return SKUs took the budget first, leaving ${unfilled} units (${formatINR(unfilledCost)}) unfunded.`;
      }
      deferred.push({
        skuId: analysis.sku.id,
        sku: analysis.sku.sku,
        name: analysis.sku.name,
        category: analysis.sku.category,
        abcClass: analysis.abcClass,
        riskStatus: analysis.riskStatus,
        unfilledQty: unfilled,
        unfilledCost,
        profitLeftUnprotected,
        reason,
      });
    }
  });

  const totalProfitProtected = orders.reduce((sum, order) => sum + order.profitProtected, 0);
  return {
    budget: safeBudget,
    spent: spentPaise / 100,
    remaining: Math.max(0, safeBudget - spentPaise / 100),
    totalProfitProtected,
    orders,
    deferred,
  };
}

/**
 * Clearance discount.
 * Expiry dominates dead-stock: a nearer expiry date gets a deeper cut.
 * Dead stock with 90+ days of excess cover is marked 15%; other excess is 10%.
 */
export function clearanceDiscountPercent(daysToExpiry: number | null, excessCoverDays: number | null): number {
  if (daysToExpiry !== null && daysToExpiry <= EXPIRY_WINDOW_DAYS) {
    if (daysToExpiry < 0) return 60;
    if (daysToExpiry <= 7) return 40;
    if (daysToExpiry <= 14) return 30;
    return 20;
  }
  if (excessCoverDays !== null && excessCoverDays >= 90) return 15;
  return 10;
}

function unitsPhrase(units: number): string {
  const rounded = round2(units);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function buildRescuePlans(analyses: SkuAnalysis[]): ExpiryRescuePlan[] {
  const plans: ExpiryRescuePlan[] = [];

  for (const analysis of analyses) {
    const stock = Math.max(0, analysis.sku.currentStock);
    if (stock <= 0) continue;

    const expiring = analysis.daysToExpiry !== null && analysis.daysToExpiry <= EXPIRY_WINDOW_DAYS;
    const forecast = analysis.forecastDailyDemand;
    const dead = forecast <= 0 || (analysis.daysUntilStockout !== null && analysis.daysUntilStockout > HEALTHY_COVER_DAYS);
    if (!expiring && !dead) continue;

    const excessUnits = forecast <= 0 ? stock : Math.max(0, stock - forecast * HEALTHY_COVER_DAYS);
    const unitsToClear = expiring ? stock : excessUnits;
    if (unitsToClear <= 1e-6) continue;

    const excessCoverDays = dead ? analysis.excessCoverDays : null;
    const discountPercent = clearanceDiscountPercent(expiring ? analysis.daysToExpiry : null, dead ? excessCoverDays : null);
    const unitCostPaise = Math.max(0, Math.round(analysis.sku.unitCost * 100));
    const pricePaise = Math.max(0, Math.round(analysis.sku.sellingPrice * 100));
    const lockedPaise = Math.round(unitsToClear * unitCostPaise);
    const recoverablePaise = Math.round(unitsToClear * pricePaise * (1 - discountPercent / 100));

    const trigger = expiring && dead ? "both" : expiring ? "expiry" : "dead-stock";
    const expiryText =
      analysis.daysToExpiry === null
        ? null
        : analysis.daysToExpiry < 0
          ? `expired ${Math.abs(analysis.daysToExpiry)} days ago`
          : analysis.daysToExpiry === 0
            ? "expires today"
            : `expires in ${analysis.daysToExpiry} days`;
    const coverText =
      forecast <= 0
        ? "no sales were recorded in the last 7 days"
        : `${(analysis.daysUntilStockout ?? 0).toFixed(1)} days of cover, above the 60-day ceiling`;

    let narrative: string;
    if (trigger === "both") {
      narrative = `Clear ${unitsPhrase(unitsToClear)} units. The batch ${expiryText} and ${coverText}. A ${discountPercent}% markdown locks in ${formatINR(recoverablePaise / 100)} against ${formatINR(lockedPaise / 100)} of capital.`;
    } else if (trigger === "expiry") {
      narrative = `Clear ${unitsPhrase(unitsToClear)} units before the batch ${expiryText}. Discount ${discountPercent}% to recover about ${formatINR(recoverablePaise / 100)} of the ${formatINR(lockedPaise / 100)} tied up here.`;
    } else {
      const deadStockSentence =
        forecast <= 0
          ? "No sales were recorded for this SKU in the last 7 days."
          : `This SKU has ${coverText}.`;
      narrative = `Clear ${unitsPhrase(unitsToClear)} excess units. ${deadStockSentence} A ${discountPercent}% markdown frees ${formatINR(lockedPaise / 100)} of capital and should bring back about ${formatINR(recoverablePaise / 100)}.`;
    }

    plans.push({
      skuId: analysis.sku.id,
      sku: analysis.sku.sku,
      name: analysis.sku.name,
      category: analysis.sku.category,
      supplier: analysis.sku.supplier,
      trigger,
      daysToExpiry: expiring ? analysis.daysToExpiry : null,
      excessCoverDays: dead ? excessCoverDays : null,
      currentStock: stock,
      unitsToClear,
      lockedCapital: lockedPaise / 100,
      discountPercent,
      recoverableCash: recoverablePaise / 100,
      narrative,
    });
  }

  const triggerRank = { expiry: 0, both: 1, "dead-stock": 2 };
  plans.sort((a, b) => {
    const expiryA = a.daysToExpiry === null ? Number.POSITIVE_INFINITY : a.daysToExpiry;
    const expiryB = b.daysToExpiry === null ? Number.POSITIVE_INFINITY : b.daysToExpiry;
    if (expiryA !== expiryB) return expiryA - expiryB;
    const triggerGap = triggerRank[a.trigger] - triggerRank[b.trigger];
    if (triggerGap !== 0) return triggerGap;
    return b.lockedCapital - a.lockedCapital;
  });
  return plans;
}

export function summarize(analyses: SkuAnalysis[], optimizer: OptimizerResult, rescues: ExpiryRescuePlan[]): KpiSummary {
  return {
    inventoryValue: analyses.reduce((sum, row) => sum + row.inventoryValue, 0),
    skuCount: analyses.length,
    criticalCount: analyses.filter((row) => row.stockRiskStatus === "Critical").length,
    warningCount: analyses.filter((row) => row.stockRiskStatus === "Warning").length,
    capitalAtRisk: rescues.reduce((sum, plan) => sum + plan.lockedCapital, 0),
    rescueCount: rescues.length,
    profitProtected: optimizer.totalProfitProtected,
    budgetSpent: optimizer.spent,
  };
}
