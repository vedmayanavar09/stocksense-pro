/** Seven daily sales figures, oldest day first and latest day last. */
export type DailySales = [number, number, number, number, number, number, number];

export type DatasetId = "medcare" | "freshmart" | "torqueauto";

export type AbcClass = "A" | "B" | "C";

export type StockRiskStatus = "Critical" | "Warning" | "Healthy" | "Overstock";

export type RiskStatus = StockRiskStatus | "Expiry Risk";

export interface SkuItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  supplier: string;
  /** Purchase cost per unit, in INR. */
  unitCost: number;
  /** Selling price per unit, in INR. */
  sellingPrice: number;
  currentStock: number;
  /** Supplier lead time in days before any simulator delay. */
  leadTimeDays: number;
  /** ISO date `YYYY-MM-DD`, or null when the item does not expire. */
  expiryDate: string | null;
  dailySales: DailySales;
}

export interface Dataset {
  id: DatasetId;
  name: string;
  shortName: string;
  city: string;
  description: string;
  skus: SkuItem[];
}

/** Live what-if controls. Both are applied on top of the recorded history. */
export interface SimulationParams {
  /** 1 keeps history as-is. 0.7 is a 30% drop. 2 is a 100% festival surge. */
  demandMultiplier: number;
  /** Extra days added to every SKU's supplier lead time. */
  leadTimeDelayDays: number;
}

export interface DemandForecast {
  /** Recency-weighted average of the last 7 sales, before trend and the simulator. */
  weightedAverage: number;
  /** Latest-3 vs earliest-3 ratio, clamped so one spike cannot explode the forecast. */
  trendFactor: number;
  /** Weighted average × trend factor, before the simulator multiplier. */
  baselineDailyDemand: number;
  /** Baseline × demand multiplier. This is the demand figure every other formula uses. */
  forecastDailyDemand: number;
}

export interface SkuAnalysis {
  sku: SkuItem;
  forecast: DemandForecast;
  forecastDailyDemand: number;
  adjustedLeadTime: number;
  /** Policy buffer in days. Grows with lead time. */
  safetyDays: number;
  /** 1 for flat demand. Rises toward 1.75 when the last week is noisy. */
  demandNoise: number;
  safetyStock: number;
  reorderPoint: number;
  /** Null when forecast demand is zero (stock is not being consumed). */
  daysUntilStockout: number | null;
  daysToExpiry: number | null;
  abcClass: AbcClass;
  /** Share of portfolio daily revenue, 0 to 1. */
  revenueShare: number;
  dailyRevenue: number;
  /** Stock-level risk, independent of expiry date. */
  stockRiskStatus: StockRiskStatus;
  /** True when stocked units expire within 30 days. */
  isNearExpiry: boolean;
  /** Primary stock-level status (Critical, Warning, Healthy, Overstock). */
  riskStatus: StockRiskStatus;
  /** INR per day: lost margin while stocking out, or capital bleeding toward expiry. */
  dailyProfitAtRisk: number;
  /** currentStock × unit cost. */
  inventoryValue: number;
  /** Selling price minus unit cost. Can be negative for a loss-making SKU. */
  unitMargin: number;
  /** Days of cover above the 60-day healthy ceiling. Null when cover is not excessive. */
  excessCoverDays: number | null;
}

export interface ReorderRecommendation {
  skuId: string;
  sku: string;
  name: string;
  category: string;
  supplier: string;
  abcClass: AbcClass;
  riskStatus: RiskStatus;
  recommendedQty: number;
  /** Full quantity required to reach the reorder point. */
  idealQty: number;
  unitCost: number;
  orderCost: number;
  profitProtected: number;
  /** Margin protected per rupee of purchase cost. Infinity when cost is zero and margin is positive. */
  profitPerRupee: number;
  reason: string;
}

export interface DeferredRecommendation {
  skuId: string;
  sku: string;
  name: string;
  category: string;
  abcClass: AbcClass;
  riskStatus: RiskStatus;
  unfilledQty: number;
  unfilledCost: number;
  profitLeftUnprotected: number;
  reason: string;
}

export interface OptimizerResult {
  budget: number;
  spent: number;
  remaining: number;
  totalProfitProtected: number;
  orders: ReorderRecommendation[];
  deferred: DeferredRecommendation[];
}

export type RescueTrigger = "expiry" | "dead-stock" | "both";

export interface ExpiryRescuePlan {
  skuId: string;
  sku: string;
  name: string;
  category: string;
  supplier: string;
  trigger: RescueTrigger;
  daysToExpiry: number | null;
  /** Null when the item is on the list only because it expires. Infinity when demand is zero. */
  excessCoverDays: number | null;
  currentStock: number;
  unitsToClear: number;
  lockedCapital: number;
  discountPercent: number;
  recoverableCash: number;
  narrative: string;
}

export interface KpiSummary {
  inventoryValue: number;
  skuCount: number;
  criticalCount: number;
  warningCount: number;
  capitalAtRisk: number;
  rescueCount: number;
  profitProtected: number;
  budgetSpent: number;
}
