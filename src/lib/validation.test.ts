import { describe, expect, it } from "vitest";
import type { DeferredRecommendation, ReorderRecommendation, SkuItem } from "./types";
import {
  MAX_CSV_FILE_SIZE_BYTES,
  deferredToCsv,
  isStoredSku,
  parseSkuCsv,
  purchaseOrderToCsv,
  sanitizeCsvCell,
  sanitizeSkuList,
  skusToCsv,
  validateCsvFileSize,
  validateSkuDraft,
} from "./validation";

const HEADER =
  "sku,name,category,supplier,unitCost,sellingPrice,currentStock,leadTimeDays,expiryDate,salesDay1,salesDay2,salesDay3,salesDay4,salesDay5,salesDay6,salesDay7";

function makeSku(overrides: Partial<SkuItem> = {}): SkuItem {
  return {
    id: "sku-1",
    sku: "PAR-650",
    name: "Paracetamol 650mg",
    category: "Analgesic",
    supplier: "Aarogya Distributors",
    unitCost: 18,
    sellingPrice: 34,
    currentStock: 40,
    leadTimeDays: 3,
    expiryDate: null,
    dailySales: [10, 12, 11, 14, 15, 16, 18],
    ...overrides,
  };
}

describe("CSV validation & malformed inputs", () => {
  it("rejects empty and whitespace-only CSV files", () => {
    expect(parseSkuCsv("")).toEqual({
      ok: false,
      skus: [],
      errors: ["The CSV file is empty. Add a header row and at least one SKU."],
    });
    const blank = parseSkuCsv("  \r\n \t \n ");
    expect(blank.ok).toBe(false);
    expect(blank.errors[0].toLowerCase()).toContain("empty");
  });

  it("rejects header-only CSVs and missing required columns", () => {
    const headerOnly = parseSkuCsv(HEADER);
    expect(headerOnly.ok).toBe(false);
    expect(headerOnly.errors[0]).toContain("No SKU rows found");

    const missingPrice = HEADER.replace("sellingPrice,", "");
    const res1 = parseSkuCsv(`${missingPrice}\nPAR-1,Item,Cat,Sup,10,5,2,,1,1,1,1,1,1,1`);
    expect(res1.ok).toBe(false);
    expect(res1.errors[0]).toContain('Missing required column "sellingPrice"');

    const missingSalesDay7 = HEADER.replace(",salesDay7", "");
    const res2 = parseSkuCsv(`${missingSalesDay7}\nPAR-1,Item,Cat,Sup,10,20,5,2,,1,1,1,1,1,1`);
    expect(res2.ok).toBe(false);
    expect(res2.errors[0]).toContain('Missing required column "salesDay7"');
  });

  it("rejects malformed rows, unclosed quotes, duplicate SKUs, and missing text fields", () => {
    const unclosedQuote = parseSkuCsv(`${HEADER}\n"PAR-1,Item,Cat,Sup,10,20,5,2,,1,1,1,1,1,1,1`);
    expect(unclosedQuote.ok).toBe(false);
    expect(unclosedQuote.errors[0].toLowerCase()).toContain("closing quote");

    const wrongColumnCount = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,10,20`);
    expect(wrongColumnCount.ok).toBe(false);
    expect(wrongColumnCount.errors[0]).toContain("expected 16 columns but found 6");

    const missingFields = parseSkuCsv(`${HEADER}\n,,, ,10,20,5,2,,1,1,1,1,1,1,1`);
    expect(missingFields.ok).toBe(false);
    expect(missingFields.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("SKU code is required"),
        expect.stringContaining("product name is required"),
        expect.stringContaining("category is required"),
        expect.stringContaining("supplier is required"),
      ]),
    );

    const duplicateSku = parseSkuCsv(
      `${HEADER}\nPAR-1,Item A,Cat,Sup,10,20,5,2,,1,1,1,1,1,1,1\npar-1,Item B,Cat,Sup,10,20,5,2,,1,1,1,1,1,1,1`,
    );
    expect(duplicateSku.ok).toBe(false);
    expect(duplicateSku.errors.some((e) => e.includes('duplicate SKU code "par-1"'))).toBe(true);
  });

  it("rejects negative costs, negative prices, non-numeric fields, and negative stock", () => {
    const negativeCost = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,-10,20,5,2,,1,1,1,1,1,1,1`);
    expect(negativeCost.ok).toBe(false);
    expect(negativeCost.errors.some((e) => e.includes("unitCost cannot be negative"))).toBe(true);

    const negativePrice = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,10,-0.5,5,2,,1,1,1,1,1,1,1`);
    expect(negativePrice.ok).toBe(false);
    expect(negativePrice.errors.some((e) => e.includes("sellingPrice cannot be negative"))).toBe(true);

    const nonNumeric = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,abc,20,5,2,,1,1,1,1,1,1,1`);
    expect(nonNumeric.ok).toBe(false);
    expect(nonNumeric.errors.some((e) => e.includes("unitCost must be a number"))).toBe(true);

    const negativeSales = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,10,20,5,2,,1,1,-3,1,1,1,1`);
    expect(negativeSales.ok).toBe(false);
    expect(negativeSales.errors.some((e) => e.includes("salesDay3 cannot be negative"))).toBe(true);
  });

  it("rejects invalid calendar dates and non-ISO date formats", () => {
    for (const badDate of ["2026-02-31", "2026-02-29", "2026-13-01", "07-12-2026", "2026/12/07", "soon"]) {
      const res = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,10,20,5,2,${badDate},1,1,1,1,1,1,1`);
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.includes("not a valid date"))).toBe(true);
    }

    const leapDay = parseSkuCsv(`${HEADER}\nPAR-1,Item,Cat,Sup,10,20,5,2,2028-02-29,1,1,1,1,1,1,1`);
    expect(leapDay.ok).toBe(true);
    expect(leapDay.skus[0].expiryDate).toBe("2028-02-29");
  });
});

describe("SKU draft and stored data validation", () => {
  it("rejects negative unitCost, sellingPrice, and invalid expiry dates in validateSkuDraft", () => {
    const res = validateSkuDraft(
      {
        sku: "NEW-1",
        name: "Test",
        category: "Cat",
        supplier: "Sup",
        unitCost: "-5",
        sellingPrice: "-10",
        currentStock: "10",
        leadTimeDays: "3",
        expiryDate: "2026-04-31",
        dailySales: ["1", "1", "1", "1", "1", "1", "1"],
      },
      [],
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors).toEqual(
        expect.arrayContaining([
          "Unit cost cannot be negative.",
          "Selling price cannot be negative.",
          'Expiry date "2026-04-31" is not a valid date. Use YYYY-MM-DD.',
        ]),
      );
    }
  });

  it("rejects corrupted stored SKUs in isStoredSku and sanitizeSkuList", () => {
    expect(isStoredSku(makeSku())).toBe(true);
    expect(isStoredSku(makeSku({ unitCost: -1 }))).toBe(false);
    expect(isStoredSku(makeSku({ sellingPrice: Number.NaN }))).toBe(false);
    expect(isStoredSku(makeSku({ expiryDate: "2026-02-30" }))).toBe(false);
    expect(sanitizeSkuList([makeSku({ currentStock: -2 })])).toBeNull();
  });
});

describe("CSV formula-injection neutralization", () => {
  it("prefixes cells starting with =, +, -, @, \\t, or \\r with a single quote", () => {
    expect(sanitizeCsvCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
    expect(sanitizeCsvCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeCsvCell("\r=1+1")).toBe("'\r=1+1");

    // Non-leading special characters and ordinary values are preserved cleanly.
    expect(sanitizeCsvCell("PAR-650")).toBe("PAR-650");
    expect(sanitizeCsvCell("Model A=B")).toBe("Model A=B");
    expect(sanitizeCsvCell(42)).toBe("42");
    expect(sanitizeCsvCell("")).toBe("");
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
  });

  it("neutralizes formula payloads across skusToCsv, purchaseOrderToCsv, and deferredToCsv", () => {
    const dangerousSku = makeSku({
      sku: "=1+1",
      name: "+Widget, Pro",
      category: "-Cat",
      supplier: "@Supplier",
    });
    const skuCsv = skusToCsv([dangerousSku]);
    expect(skuCsv).toContain("'=1+1,\"'+Widget, Pro\",'-Cat,'@Supplier");

    const order: ReorderRecommendation = {
      skuId: "1",
      sku: "\t=HYPERLINK(\"http://evil\")",
      name: "-Danger Item",
      category: "Cat",
      supplier: "=Sup",
      abcClass: "A",
      riskStatus: "Critical",
      recommendedQty: 5,
      idealQty: 5,
      unitCost: 10,
      orderCost: 50,
      profitProtected: 25,
      profitPerRupee: 0.5,
      reason: "+Reason with \"quotes\"",
    };
    const poCsv = purchaseOrderToCsv([order]);
    expect(poCsv).toContain("\"'\\t=HYPERLINK".replace("\\t", "\t"));
    expect(poCsv).toContain("'-Danger Item");
    expect(poCsv).toContain("'=Sup");
    expect(poCsv).toContain("\"\'+Reason with \"\"quotes\"\"\"");

    const deferred: DeferredRecommendation = {
      skuId: "2",
      sku: "\r=1+1",
      name: "@Deferred",
      category: "Cat",
      abcClass: "B",
      riskStatus: "Warning",
      unfilledQty: 3,
      unfilledCost: 30,
      profitLeftUnprotected: 15,
      reason: "=SUM(1,2)",
    };
    const defCsv = deferredToCsv([deferred]);
    expect(defCsv).toContain("\"'\r=1+1\"");
    expect(defCsv).toContain("'@Deferred");
    expect(defCsv).toContain("\"'=SUM(1,2)\"");
  });
});

describe("CSV upload file-size cap", () => {
  it("enforces a 2 MB maximum upload cap with a clear error message", () => {
    expect(MAX_CSV_FILE_SIZE_BYTES).toBe(2 * 1024 * 1024);
    expect(validateCsvFileSize(0)).toBeNull();
    expect(validateCsvFileSize(MAX_CSV_FILE_SIZE_BYTES)).toBeNull();

    const tooLarge = validateCsvFileSize(MAX_CSV_FILE_SIZE_BYTES + 1, "huge.csv");
    expect(tooLarge).not.toBeNull();
    expect(tooLarge).toContain("exceeds the 2 MB maximum upload limit");
    expect(tooLarge).toContain("huge.csv");

    const invalidSize = validateCsvFileSize(-1);
    expect(invalidSize).toContain("could not be verified");
  });

  it("rejects oversized CSV strings in parseSkuCsv before parsing rows", () => {
    const oversizedRow = `\nPAR-1,${"A".repeat(MAX_CSV_FILE_SIZE_BYTES)},Cat,Sup,10,20,5,2,,1,1,1,1,1,1,1`;
    const result = parseSkuCsv(`${HEADER}${oversizedRow}`);
    expect(result.ok).toBe(false);
    expect(result.skus).toHaveLength(0);
    expect(result.errors[0]).toContain("exceeds the 2 MB maximum upload limit");
  });
});
