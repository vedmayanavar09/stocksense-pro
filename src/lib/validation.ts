import { parseIsoDateUtc } from "./engine";
import type { DailySales, DeferredRecommendation, ReorderRecommendation, SkuItem } from "./types";

export const SKU_CSV_HEADERS = [
  "sku",
  "name",
  "category",
  "supplier",
  "unitCost",
  "sellingPrice",
  "currentStock",
  "leadTimeDays",
  "expiryDate",
  "salesDay1",
  "salesDay2",
  "salesDay3",
  "salesDay4",
  "salesDay5",
  "salesDay6",
  "salesDay7",
] as const;

const NUMERIC_FIELDS = [
  "unitCost",
  "sellingPrice",
  "currentStock",
  "leadTimeDays",
  "salesDay1",
  "salesDay2",
  "salesDay3",
  "salesDay4",
  "salesDay5",
  "salesDay6",
  "salesDay7",
] as const;

export interface CsvParseResult {
  ok: boolean;
  skus: SkuItem[];
  errors: string[];
}

export interface SkuDraft {
  sku: string;
  name: string;
  category: string;
  supplier: string;
  unitCost: string;
  sellingPrice: string;
  currentStock: string;
  leadTimeDays: string;
  expiryDate: string;
  dailySales: string[];
}

const EMPTY_FILE = "The CSV file is empty. Add a header row and at least one SKU.";
export const MAX_CSV_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const FORMULA_INJECTION_PREFIX = /^[=+\-@\t\r]/;

export function validateCsvFileSize(byteLength: number, fileName?: string): string | null {
  if (!Number.isFinite(byteLength) || byteLength < 0) {
    return "The CSV file size could not be verified.";
  }
  if (byteLength > MAX_CSV_FILE_SIZE_BYTES) {
    const sizeMb = (byteLength / (1024 * 1024)).toFixed(2);
    const label = fileName ? `"${fileName}"` : "The CSV file";
    return `${label} is ${sizeMb} MB, which exceeds the 2 MB maximum upload limit.`;
  }
  return null;
}

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (text === "") return "";
  return FORMULA_INJECTION_PREFIX.test(text) ? `'${text}` : text;
}

function csvEscape(value: string | number | null | undefined): string {
  const safe = sanitizeCsvCell(value);
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

/** RFC-style CSV reader. Quoted commas, escaped quotes, and blank lines are handled. */
export function parseCsvTable(text: string): { rows: string[][] } | { error: string } {
  let source = text;
  if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
  if (source.trim() === "") return { error: EMPTY_FILE };

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    field += char;
  }

  if (inQuotes) {
    return { error: "The CSV is malformed: a quoted field is missing its closing quote." };
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  }
  if (rows.length === 0) return { error: EMPTY_FILE };
  return { rows };
}

function headerError(missing: string[]): string {
  return `Missing required column "${missing[0]}". Expected columns: ${SKU_CSV_HEADERS.join(", ")}.`;
}

function parseNonNegative(raw: string, field: string, rowNumber: number): number | string {
  const text = raw.trim().replace(/₹/g, "").replace(/,/g, "");
  if (text === "") return `Row ${rowNumber}: ${field} is missing.`;
  const value = Number(text);
  if (!Number.isFinite(value)) return `Row ${rowNumber}: ${field} must be a number.`;
  if (value < 0) return `Row ${rowNumber}: ${field} cannot be negative.`;
  return value;
}

function slug(value: string): string {
  const cleaned = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return cleaned || "sku";
}

export function parseSkuCsv(text: string): CsvParseResult {
  const sizeError = validateCsvFileSize(new TextEncoder().encode(text).length);
  if (sizeError) return { ok: false, skus: [], errors: [sizeError] };

  const table = parseCsvTable(text);
  if ("error" in table) return { ok: false, skus: [], errors: [table.error] };

  const [headerRow, ...dataRows] = table.rows;
  const headers = headerRow.map((cell) => cell.trim().toLowerCase());
  const missing = SKU_CSV_HEADERS.filter((column) => !headers.includes(column.toLowerCase()));
  if (missing.length > 0) return { ok: false, skus: [], errors: [headerError(missing)] };

  const index = new Map(headers.map((name, position) => [name, position]));
  if (dataRows.length === 0) {
    return { ok: false, skus: [], errors: ["No SKU rows found. Add at least one data row under the header."] };
  }

  const errors: string[] = [];
  const skus: SkuItem[] = [];
  const seen = new Set<string>();

  dataRows.forEach((row, offset) => {
    const rowNumber = offset + 2;
    if (row.length !== headerRow.length) {
      errors.push(`Row ${rowNumber} is malformed: expected ${headerRow.length} columns but found ${row.length}.`);
      return;
    }
    const cell = (name: string) => {
      const position = index.get(name.toLowerCase());
      return position === undefined ? "" : (row[position] ?? "");
    };
    const skuCode = cell("sku").trim();
    const name = cell("name").trim();
    const category = cell("category").trim();
    const supplier = cell("supplier").trim();
    if (!skuCode) errors.push(`Row ${rowNumber}: SKU code is required.`);
    if (!name) errors.push(`Row ${rowNumber}: product name is required.`);
    if (!category) errors.push(`Row ${rowNumber}: category is required.`);
    if (!supplier) errors.push(`Row ${rowNumber}: supplier is required.`);
    if (skuCode && seen.has(skuCode.toLowerCase())) {
      errors.push(`Row ${rowNumber}: duplicate SKU code "${skuCode}".`);
    }
    if (skuCode) seen.add(skuCode.toLowerCase());

    const numbers: Partial<Record<(typeof NUMERIC_FIELDS)[number], number>> = {};
    for (const field of NUMERIC_FIELDS) {
      const parsed = parseNonNegative(cell(field), field, rowNumber);
      if (typeof parsed === "string") errors.push(parsed);
      else numbers[field] = parsed;
    }

    const expiryRaw = cell("expiryDate").trim();
    if (expiryRaw && parseIsoDateUtc(expiryRaw) === null) {
      errors.push(`Row ${rowNumber}: expiryDate "${expiryRaw}" is not a valid date. Use YYYY-MM-DD.`);
    }

    if (errors.length > 0) return;
    const sales = [
      numbers.salesDay1,
      numbers.salesDay2,
      numbers.salesDay3,
      numbers.salesDay4,
      numbers.salesDay5,
      numbers.salesDay6,
      numbers.salesDay7,
    ] as DailySales;

    skus.push({
      id: `upload-${slug(skuCode)}-${offset + 1}`,
      sku: skuCode,
      name,
      category,
      supplier,
      unitCost: numbers.unitCost ?? 0,
      sellingPrice: numbers.sellingPrice ?? 0,
      currentStock: numbers.currentStock ?? 0,
      leadTimeDays: numbers.leadTimeDays ?? 0,
      expiryDate: expiryRaw || null,
      dailySales: sales,
    });
  });

  if (errors.length > 0) return { ok: false, skus: [], errors };
  return { ok: true, skus, errors: [] };
}

export function skusToCsv(skus: SkuItem[]): string {
  const lines = [SKU_CSV_HEADERS.join(",")];
  for (const sku of skus) {
    const values = [
      sku.sku,
      sku.name,
      sku.category,
      sku.supplier,
      sku.unitCost,
      sku.sellingPrice,
      sku.currentStock,
      sku.leadTimeDays,
      sku.expiryDate ?? "",
      ...sku.dailySales,
    ];
    lines.push(values.map((value) => csvEscape(value)).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function purchaseOrderToCsv(orders: ReorderRecommendation[]): string {
  const headers = ["sku", "name", "supplier", "recommendedQty", "unitCost", "lineCost", "profitProtected", "reason"];
  const lines = [headers.join(",")];
  for (const order of orders) {
    lines.push(
      [
        order.sku,
        order.name,
        order.supplier,
        order.recommendedQty,
        order.unitCost,
        order.orderCost,
        order.profitProtected,
        order.reason,
      ]
        .map((value) => csvEscape(value))
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function deferredToCsv(rows: DeferredRecommendation[]): string {
  const headers = ["sku", "name", "unfilledQty", "unfilledCost", "profitLeftUnprotected", "reason"];
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(
      [row.sku, row.name, row.unfilledQty, row.unfilledCost, row.profitLeftUnprotected, row.reason]
        .map((value) => csvEscape(value))
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function validateSkuDraft(draft: SkuDraft, existingSkus: SkuItem[]): { ok: true; sku: SkuItem } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const skuCode = draft.sku.trim();
  const name = draft.name.trim();
  const category = draft.category.trim();
  const supplier = draft.supplier.trim();
  if (!skuCode) errors.push("SKU code is required.");
  if (!name) errors.push("Product name is required.");
  if (!category) errors.push("Category is required.");
  if (!supplier) errors.push("Supplier is required.");
  if (skuCode && existingSkus.some((item) => item.sku.toLowerCase() === skuCode.toLowerCase())) {
    errors.push(`SKU code "${skuCode}" is already in this dataset.`);
  }

  const numericLabels = [
    ["unitCost", "Unit cost", draft.unitCost],
    ["sellingPrice", "Selling price", draft.sellingPrice],
    ["currentStock", "Current stock", draft.currentStock],
    ["leadTimeDays", "Lead time", draft.leadTimeDays],
  ] as const;
  const parsed: Record<string, number> = {};
  for (const [key, label, raw] of numericLabels) {
    const value = parseNonNegative(raw, label, 0);
    if (typeof value === "string") errors.push(value.replace("Row 0: ", ""));
    else parsed[key] = value;
  }

  if (draft.dailySales.length !== 7) {
    errors.push("Enter all 7 daily sales figures.");
  }
  const sales: number[] = [];
  draft.dailySales.forEach((raw, index) => {
    const value = parseNonNegative(raw, `Sales day ${index + 1}`, 0);
    if (typeof value === "string") errors.push(value.replace("Row 0: ", ""));
    else sales.push(value);
  });

  const expiryRaw = draft.expiryDate.trim();
  if (expiryRaw && parseIsoDateUtc(expiryRaw) === null) {
    errors.push(`Expiry date "${expiryRaw}" is not a valid date. Use YYYY-MM-DD.`);
  }

  if (errors.length > 0 || sales.length !== 7) return { ok: false, errors };
  return {
    ok: true,
    sku: {
      id: `custom-${slug(skuCode)}-${Date.now()}`,
      sku: skuCode,
      name,
      category,
      supplier,
      unitCost: parsed.unitCost ?? 0,
      sellingPrice: parsed.sellingPrice ?? 0,
      currentStock: parsed.currentStock ?? 0,
      leadTimeDays: parsed.leadTimeDays ?? 0,
      expiryDate: expiryRaw || null,
      dailySales: sales as DailySales,
    },
  };
}

export function isStoredSku(value: unknown): value is SkuItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<SkuItem>;
  const sales = row.dailySales;
  return (
    typeof row.id === "string" &&
    typeof row.sku === "string" &&
    row.sku.trim() !== "" &&
    typeof row.name === "string" &&
    typeof row.category === "string" &&
    typeof row.supplier === "string" &&
    typeof row.unitCost === "number" &&
    Number.isFinite(row.unitCost) &&
    row.unitCost >= 0 &&
    typeof row.sellingPrice === "number" &&
    Number.isFinite(row.sellingPrice) &&
    row.sellingPrice >= 0 &&
    typeof row.currentStock === "number" &&
    Number.isFinite(row.currentStock) &&
    row.currentStock >= 0 &&
    typeof row.leadTimeDays === "number" &&
    Number.isFinite(row.leadTimeDays) &&
    row.leadTimeDays >= 0 &&
    (row.expiryDate === null || (typeof row.expiryDate === "string" && (row.expiryDate === "" || parseIsoDateUtc(row.expiryDate) !== null))) &&
    Array.isArray(sales) &&
    sales.length === 7 &&
    sales.every((day) => typeof day === "number" && Number.isFinite(day) && day >= 0)
  );
}

export function sanitizeSkuList(value: unknown): SkuItem[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const skus: SkuItem[] = [];
  for (const item of value) {
    if (!isStoredSku(item)) return null;
    skus.push({
      ...item,
      expiryDate: item.expiryDate ? item.expiryDate : null,
      dailySales: [...item.dailySales] as DailySales,
    });
  }
  return skus;
}
