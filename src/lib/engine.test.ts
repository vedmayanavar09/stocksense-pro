import { describe, expect, it } from "vitest";
import { DATASETS, getDataset } from "./datasets";
import {
  analyzePortfolio,
  buildRescuePlans,
  clampDemandMultiplier,
  clampLeadDelay,
  clearanceDiscountPercent,
  forecastDailyDemand,
  optimizeReorder,
} from "./engine";
import type { SimulationParams, SkuAnalysis, SkuItem } from "./types";
import { parseSkuCsv, skusToCsv } from "./validation";

const AS_OF = "2026-12-07";
const BASE: SimulationParams = { demandMultiplier: 1, leadTimeDelayDays: 0 };

function sku(overrides: Partial<SkuItem> = {}): SkuItem {
  return {
    id: "sku-1",
    sku: "TEST-1",
    name: "Test Item",
    category: "Test",
    supplier: "Test Supplier",
    unitCost: 10,
    sellingPrice: 16,
    currentStock: 100,
    leadTimeDays: 5,
    expiryDate: null,
    dailySales: [10, 10, 10, 10, 10, 10, 10],
    ...overrides,
  };
}

function analysis(overrides: Partial<SkuAnalysis> & { sku?: Partial<SkuItem> } = {}): SkuAnalysis {
  const item = sku(overrides.sku);
  const base = analyzePortfolio([item], BASE, AS_OF)[0];
  return { ...base, ...overrides, sku: item };
}

describe("forecastDailyDemand", () => {
  it("applies a recency-weighted average and a clamped trend", () => {
    const result = forecastDailyDemand([10, 10, 10, 10, 12, 14, 16], 1);
    expect(result.weightedAverage).toBeCloseTo(149.2 / 12, 5);
    expect(result.trendFactor).toBeCloseTo(1.4, 5);
    expect(result.baselineDailyDemand).toBeCloseTo((149.2 / 12) * 1.4, 5);
    expect(result.forecastDailyDemand).toBeCloseTo(17.406666, 4);
  });

  it("scales linearly with the simulator multiplier", () => {
    const base = forecastDailyDemand([10, 10, 10, 10, 12, 14, 16], 1);
    const surged = forecastDailyDemand([10, 10, 10, 10, 12, 14, 16], 1.5);
    expect(surged.forecastDailyDemand).toBeCloseTo(base.forecastDailyDemand * 1.5, 5);
  });

  it("shrinks the forecast when the latest days fall off", () => {
    const falling = forecastDailyDemand([16, 14, 12, 10, 10, 10, 10], 1);
    expect(falling.trendFactor).toBeLessThan(1);
    expect(falling.forecastDailyDemand).toBeLessThan(falling.weightedAverage);
  });

  it("returns zero demand for a week of zeros", () => {
    const result = forecastDailyDemand([0, 0, 0, 0, 0, 0, 0], 2);
    expect(result.forecastDailyDemand).toBe(0);
    expect(result.trendFactor).toBe(1);
    expect(result.baselineDailyDemand).toBe(0);
  });
});

describe("stockout edge cases", () => {
  it("treats zero stock and positive demand as a critical stockout today", () => {
    const [row] = analyzePortfolio([sku({ currentStock: 0, dailySales: [5, 5, 5, 5, 5, 5, 5] })], BASE, AS_OF);
    expect(row.forecastDailyDemand).toBeCloseTo(5, 5);
    expect(row.daysUntilStockout).toBe(0);
    expect(row.riskStatus).toBe("Critical");
    expect(row.dailyProfitAtRisk).toBeCloseTo(5 * 6, 5);
    expect(Number.isFinite(row.reorderPoint)).toBe(true);
  });

  it("does not invent a stockout when demand and stock are both zero", () => {
    const [row] = analyzePortfolio(
      [sku({ currentStock: 0, unitCost: 25, dailySales: [0, 0, 0, 0, 0, 0, 0] })],
      BASE,
      AS_OF,
    );
    expect(row.forecastDailyDemand).toBe(0);
    expect(row.daysUntilStockout).toBeNull();
    expect(row.reorderPoint).toBe(0);
    expect(row.safetyStock).toBe(0);
    expect(row.riskStatus).toBe("Healthy");
    expect(row.dailyProfitAtRisk).toBe(0);
    expect(row.inventoryValue).toBe(0);
    expect(Number.isNaN(row.dailyProfitAtRisk)).toBe(false);
  });

  it("flags unsold stock with zero demand as overstock rather than a stockout", () => {
    const [row] = analyzePortfolio(
      [sku({ currentStock: 10, dailySales: [0, 0, 0, 0, 0, 0, 0] })],
      BASE,
      AS_OF,
    );
    expect(row.daysUntilStockout).toBeNull();
    expect(row.riskStatus).toBe("Overstock");
    expect(row.excessCoverDays).toBe(Number.POSITIVE_INFINITY);
  });

  it("lengthens the reorder point when the supplier is delayed", () => {
    const item = sku({ currentStock: 80, leadTimeDays: 6, dailySales: [8, 8, 8, 8, 8, 8, 8] });
    const normal = analyzePortfolio([item], BASE, AS_OF)[0];
    const delayed = analyzePortfolio([item], { demandMultiplier: 1, leadTimeDelayDays: 7 }, AS_OF)[0];
    expect(delayed.adjustedLeadTime).toBe(normal.adjustedLeadTime + 7);
    expect(delayed.reorderPoint).toBeGreaterThan(normal.reorderPoint);
  });

  it("handles boundary simulator inputs (-30% demand, +100% surge, +14d delay) cleanly", () => {
    const item = sku({ currentStock: 70, leadTimeDays: 5, dailySales: [10, 10, 10, 10, 10, 10, 10] });
    const baseline = analyzePortfolio([item], BASE, AS_OF)[0];

    // -30% slowdown (multiplier = 0.7)
    const slowdown = analyzePortfolio([item], { demandMultiplier: 0.7, leadTimeDelayDays: 0 }, AS_OF)[0];
    expect(slowdown.forecastDailyDemand).toBeCloseTo(baseline.forecastDailyDemand * 0.7, 5);
    expect(slowdown.daysUntilStockout).toBeCloseTo(10, 5);
    expect(slowdown.reorderPoint).toBeLessThan(baseline.reorderPoint);

    // +100% festival surge (multiplier = 2.0)
    const surge = analyzePortfolio([item], { demandMultiplier: 2, leadTimeDelayDays: 0 }, AS_OF)[0];
    expect(surge.forecastDailyDemand).toBeCloseTo(baseline.forecastDailyDemand * 2, 5);
    expect(surge.daysUntilStockout).toBeCloseTo(3.5, 5);
    expect(surge.stockRiskStatus).toBe("Critical");

    // +14d maximum supplier delay
    const maxDelay = analyzePortfolio([item], { demandMultiplier: 1, leadTimeDelayDays: 14 }, AS_OF)[0];
    expect(maxDelay.adjustedLeadTime).toBe(19);
    expect(maxDelay.safetyDays).toBeCloseTo(19 * 0.4, 5);
    expect(maxDelay.stockRiskStatus).toBe("Critical");

    // Combined extremes across all sample datasets remain finite and within budget
    for (const dataset of DATASETS) {
      for (const params of [
        { demandMultiplier: 0.7, leadTimeDelayDays: 0 },
        { demandMultiplier: 2, leadTimeDelayDays: 14 },
        { demandMultiplier: 0.7, leadTimeDelayDays: 14 },
      ]) {
        const rows = analyzePortfolio(dataset.skus, params, AS_OF);
        for (const row of rows) {
          expect(Number.isFinite(row.forecastDailyDemand)).toBe(true);
          expect(Number.isFinite(row.reorderPoint)).toBe(true);
          expect(Number.isFinite(row.dailyProfitAtRisk)).toBe(true);
        }
        const po = optimizeReorder(rows, 25000);
        expect(Math.round(po.spent * 100)).toBeLessThanOrEqual(25000 * 100);
      }
    }

    // Clamp guards protect against invalid negative/NaN simulator values
    expect(clampDemandMultiplier(-0.5)).toBe(0);
    expect(clampDemandMultiplier(Number.NaN)).toBe(0);
    expect(clampLeadDelay(-4)).toBe(0);
    expect(clampLeadDelay(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("optimizeReorder", () => {
  it("never spends more than the cash budget", () => {
    const analyses = analyzePortfolio(getDataset("torqueauto").skus, { demandMultiplier: 1.4, leadTimeDelayDays: 6 }, AS_OF);
    for (const budget of [0, 0.4, 1, 100, 999.5, 5000, 25000, 250000, 1_000_000]) {
      const result = optimizeReorder(analyses, budget);
      const spentPaise = Math.round(result.spent * 100);
      const budgetPaise = Math.floor(budget * 100 + 1e-9);
      expect(spentPaise).toBeLessThanOrEqual(budgetPaise);
      expect(result.spent).toBeGreaterThanOrEqual(0);
      const linePaise = result.orders.reduce((sum, order) => sum + Math.round(order.orderCost * 100), 0);
      expect(linePaise).toBe(spentPaise);
      expect(result.remaining).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it("buys whole units and stops before the next unit would break the budget", () => {
    const row = analysis({
      riskStatus: "Critical",
      forecastDailyDemand: 4,
      reorderPoint: 30,
      daysUntilStockout: 2,
      adjustedLeadTime: 5,
      dailyProfitAtRisk: 24,
      sku: { currentStock: 10, unitCost: 30, sellingPrice: 45 },
    });
    const result = optimizeReorder([row], 100);
    expect(result.orders).toHaveLength(1);
    expect(result.orders[0].recommendedQty).toBe(3);
    expect(result.orders[0].orderCost).toBe(90);
    expect(result.orders[0].profitProtected).toBe(45);
    expect(result.spent).toBe(90);
    expect(result.deferred[0].unfilledQty).toBe(17);
    expect(result.orders[0].reason.toLowerCase()).toContain("partial");
  });

  it("defers every reorder when the budget is zero", () => {
    const med = analyzePortfolio(getDataset("medcare").skus, BASE, AS_OF);
    const result = optimizeReorder(med, 0);
    expect(result.spent).toBe(0);
    expect(result.orders).toHaveLength(0);
    expect(result.deferred.length).toBeGreaterThan(0);
    expect(result.deferred[0].reason.toLowerCase()).toContain("no restock cash");
    expect(result.totalProfitProtected).toBe(0);
  });

  it("funds the higher margin-per-rupee SKU first", () => {
    const efficient = analysis({
      riskStatus: "Warning",
      forecastDailyDemand: 2,
      reorderPoint: 12,
      daysUntilStockout: 6,
      adjustedLeadTime: 4,
      dailyProfitAtRisk: 10,
      abcClass: "B",
      sku: { id: "eff", sku: "EFF", name: "Efficient", currentStock: 2, unitCost: 10, sellingPrice: 25 },
    });
    const expensive = analysis({
      riskStatus: "Critical",
      forecastDailyDemand: 2,
      reorderPoint: 12,
      daysUntilStockout: 1,
      adjustedLeadTime: 4,
      dailyProfitAtRisk: 40,
      abcClass: "A",
      sku: { id: "exp", sku: "EXP", name: "Expensive", currentStock: 2, unitCost: 100, sellingPrice: 130 },
    });
    const result = optimizeReorder([expensive, efficient], 100);
    expect(result.orders.map((order) => order.sku)).toEqual(["EFF"]);
    expect(result.spent).toBe(100);
    expect(result.deferred.map((row) => row.sku)).toContain("EXP");
  });
});

describe("expiry rescue", () => {
  it("uses a deeper discount as expiry gets closer", () => {
    expect(clearanceDiscountPercent(-2, null)).toBe(60);
    expect(clearanceDiscountPercent(5, null)).toBe(40);
    expect(clearanceDiscountPercent(12, 10)).toBe(30);
    expect(clearanceDiscountPercent(25, null)).toBe(20);
    expect(clearanceDiscountPercent(null, 100)).toBe(15);
    expect(clearanceDiscountPercent(null, 40)).toBe(10);
  });

  it("prices the eye-drop clearance from the MedCare sample and tracks expiry independently", () => {
    const rows = analyzePortfolio(getDataset("medcare").skus, BASE, AS_OF);
    const eye = rows.find((row) => row.sku.sku === "EYE-010");
    expect(eye?.stockRiskStatus).toBe("Healthy");
    expect(eye?.isNearExpiry).toBe(true);
    expect(eye?.daysToExpiry).toBe(5);
    const plan = buildRescuePlans(rows).find((item) => item.sku === "EYE-010");
    expect(plan?.discountPercent).toBe(40);
    expect(plan?.unitsToClear).toBe(36);
    expect(plan?.lockedCapital).toBe(36 * 28);
    expect(plan?.recoverableCash).toBeCloseTo(36 * 54 * 0.6, 2);
  });

  it("detects stock-level risk and near-expiry independently across combinations", () => {
    const items = [
      sku({ id: "crit-exp", sku: "CRIT-EXP", currentStock: 10, leadTimeDays: 5, expiryDate: "2026-12-15", dailySales: [5, 5, 5, 5, 5, 5, 5] }),
      sku({ id: "warn-exp", sku: "WARN-EXP", currentStock: 30, leadTimeDays: 5, expiryDate: "2026-12-20", dailySales: [5, 5, 5, 5, 5, 5, 5] }),
      sku({ id: "over-exp", sku: "OVER-EXP", currentStock: 400, leadTimeDays: 5, expiryDate: "2026-12-25", dailySales: [5, 5, 5, 5, 5, 5, 5] }),
      sku({ id: "heal-ok", sku: "HEAL-OK", currentStock: 80, leadTimeDays: 5, expiryDate: "2027-06-01", dailySales: [5, 5, 5, 5, 5, 5, 5] }),
    ];
    const [critExp, warnExp, overExp, healOk] = analyzePortfolio(items, BASE, AS_OF);

    expect(critExp.stockRiskStatus).toBe("Critical");
    expect(critExp.isNearExpiry).toBe(true);

    expect(warnExp.stockRiskStatus).toBe("Warning");
    expect(warnExp.isNearExpiry).toBe(true);

    expect(overExp.stockRiskStatus).toBe("Overstock");
    expect(overExp.isNearExpiry).toBe(true);

    expect(healOk.stockRiskStatus).toBe("Healthy");
    expect(healOk.isNearExpiry).toBe(false);
  });

  it("uses clean grammar in zero-sales dead-stock rescue narratives", () => {
    const row = analysis({
      stockRiskStatus: "Overstock",
      riskStatus: "Overstock",
      forecastDailyDemand: 0,
      daysUntilStockout: null,
      excessCoverDays: Number.POSITIVE_INFINITY,
      daysToExpiry: null,
      sku: { currentStock: 40, unitCost: 110, sellingPrice: 175, expiryDate: null, dailySales: [0, 0, 0, 0, 0, 0, 0] },
    });
    const [plan] = buildRescuePlans([row]);
    expect(plan.narrative).toContain("No sales were recorded for this SKU in the last 7 days.");
    expect(plan.narrative).not.toContain("This SKU has no sales were recorded");
  });

  it("clears only the excess units of dead stock", () => {
    const row = analysis({
      riskStatus: "Overstock",
      forecastDailyDemand: 2,
      daysUntilStockout: 90,
      excessCoverDays: 30,
      daysToExpiry: null,
      sku: { currentStock: 180, unitCost: 10, sellingPrice: 15, expiryDate: null },
    });
    const [plan] = buildRescuePlans([row]);
    expect(plan.trigger).toBe("dead-stock");
    expect(plan.discountPercent).toBe(10);
    expect(plan.unitsToClear).toBeCloseTo(60, 5);
    expect(plan.lockedCapital).toBeCloseTo(600, 2);
    expect(plan.recoverableCash).toBeCloseTo(60 * 15 * 0.9, 2);
  });
});

describe("sample datasets", () => {
  it("ships 16 priced SKUs in each catalogue and stays numerically finite", () => {
    expect(DATASETS).toHaveLength(3);
    for (const dataset of DATASETS) {
      expect(dataset.skus).toHaveLength(16);
      const rows = analyzePortfolio(dataset.skus, BASE, AS_OF);
      expect(rows).toHaveLength(16);
      for (const row of rows) {
        expect(row.sku.unitCost).toBeGreaterThan(0);
        expect(row.sku.sellingPrice).toBeGreaterThan(0);
        expect(row.sku.dailySales).toHaveLength(7);
        expect(Number.isFinite(row.forecastDailyDemand)).toBe(true);
        expect(Number.isFinite(row.reorderPoint)).toBe(true);
        expect(Number.isFinite(row.inventoryValue)).toBe(true);
        expect(row.dailyProfitAtRisk).toBeGreaterThanOrEqual(0);
      }
      const budget = optimizeReorder(rows, 50000);
      expect(Math.round(budget.spent * 100)).toBeLessThanOrEqual(50000 * 100);
    }
  });

  it("keeps the known MedCare stockout, healthy mix, and dead-stock anchors", () => {
    const rows = analyzePortfolio(getDataset("medcare").skus, BASE, AS_OF);
    expect(rows.find((row) => row.sku.sku === "INS-GLR")?.stockRiskStatus).toBe("Critical");
    expect(rows.find((row) => row.sku.sku === "INS-GLR")?.daysUntilStockout).toBe(0);
    expect(rows.find((row) => row.sku.sku === "PAR-650")?.stockRiskStatus).toBe("Critical");
    expect(rows.find((row) => row.sku.sku === "AYU-TON")?.forecastDailyDemand).toBe(0);
    expect(rows.find((row) => row.sku.sku === "AYU-TON")?.stockRiskStatus).toBe("Overstock");
    for (const dataset of DATASETS) {
      const analyzed = analyzePortfolio(dataset.skus, BASE, AS_OF);
      expect(analyzed.filter((row) => row.stockRiskStatus === "Healthy").length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("CSV validation", () => {
  const header = "sku,name,category,supplier,unitCost,sellingPrice,currentStock,leadTimeDays,expiryDate,salesDay1,salesDay2,salesDay3,salesDay4,salesDay5,salesDay6,salesDay7";

  it("rejects an empty file", () => {
    expect(parseSkuCsv("").errors).toEqual([
      "The CSV file is empty. Add a header row and at least one SKU.",
    ]);
    expect(parseSkuCsv("   \n  ").ok).toBe(false);
    expect(parseSkuCsv("   \n  ").errors[0].toLowerCase()).toContain("empty");
  });

  it("rejects a header-only file and a missing column", () => {
    const headerOnly = parseSkuCsv(header);
    expect(headerOnly.ok).toBe(false);
    expect(headerOnly.errors[0]).toContain("No SKU rows found");

    const missing = parseSkuCsv("sku,name,category,supplier,sellingPrice,currentStock,leadTimeDays,expiryDate,salesDay1,salesDay2,salesDay3,salesDay4,salesDay5,salesDay6,salesDay7\nA,Item,Cat,Sup,10,1,1,,1,1,1,1,1,1,1");
    expect(missing.ok).toBe(false);
    expect(missing.errors[0]).toContain('Missing required column "unitCost"');
  });

  it("reports negative numbers, invalid dates, and malformed rows", () => {
    const negative = parseSkuCsv(`${header}\nPAR,Paracetamol,Analgesic,Aarogya,18,34,-5,3,2027-08-15,1,1,1,1,1,1,1`);
    expect(negative.ok).toBe(false);
    expect(negative.skus).toHaveLength(0);
    expect(negative.errors.some((error) => error.includes("currentStock cannot be negative"))).toBe(true);

    const badDate = parseSkuCsv(`${header}\nPAR,Paracetamol,Analgesic,Aarogya,18,34,5,3,2026-02-31,1,1,1,1,1,1,1`);
    expect(badDate.errors.some((error) => error.includes("not a valid date"))).toBe(true);

    const shortRow = parseSkuCsv(`${header}\nPAR,Paracetamol,Analgesic`);
    expect(shortRow.errors[0]).toContain("malformed");
    expect(shortRow.errors[0]).toContain("expected 16 columns but found 3");

    const unclosed = parseSkuCsv(`${header}\n"PAR,Paracetamol,Analgesic,Aarogya,18,34,5,3,,1,1,1,1,1,1,1`);
    expect(unclosed.errors[0].toLowerCase()).toContain("closing quote");
  });

  it("parses a quoted comma and round-trips the sample catalogue", () => {
    const csv = `${header}\nPAR,"Paracetamol, 650mg",Analgesic,"Aarogya, Pune",18,34,40,3,,24,24,24,24,24,24,24\n`;
    const parsed = parseSkuCsv(`\uFEFF${csv}`);
    expect(parsed.ok).toBe(true);
    expect(parsed.skus[0].name).toBe("Paracetamol, 650mg");
    expect(parsed.skus[0].supplier).toBe("Aarogya, Pune");
    expect(parsed.skus[0].expiryDate).toBeNull();
    expect(parsed.skus[0].dailySales).toEqual([24, 24, 24, 24, 24, 24, 24]);

    const exported = skusToCsv(getDataset("medcare").skus);
    const roundTrip = parseSkuCsv(exported);
    expect(roundTrip.ok).toBe(true);
    expect(roundTrip.skus.map((item) => item.sku)).toEqual(getDataset("medcare").skus.map((item) => item.sku));
    expect(roundTrip.skus[0].unitCost).toBe(getDataset("medcare").skus[0].unitCost);
  });
});
