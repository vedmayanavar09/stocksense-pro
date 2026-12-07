export function formatINR(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const whole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(rounded);
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatDays(days: number | null): string {
  if (days === null) return "No drain";
  if (!Number.isFinite(days)) return "No drain";
  if (days >= 90) return `${formatNumber(days, days >= 100 ? 0 : 1)} days`;
  const digits = Math.abs(days - Math.round(days)) < 0.05 ? 0 : 1;
  return `${formatNumber(days, digits)} days`;
}

export function formatQty(value: number): string {
  const digits = Math.abs(value - Math.round(value)) < 0.05 ? 0 : 1;
  return formatNumber(value, digits);
}
