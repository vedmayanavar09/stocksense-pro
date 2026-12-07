import { Clock } from "lucide-react";
import type { AbcClass, RiskStatus } from "@/lib/types";

const RISK: Record<RiskStatus, { className: string; help: string }> = {
  Critical: {
    className: "bg-red-600 text-white dark:bg-red-500",
    help: "Cover is shorter than the supplier lead time, so a stockout is expected before new stock can arrive.",
  },
  Warning: {
    className: "bg-amber-500 text-slate-950 dark:bg-amber-400 dark:text-slate-950",
    help: "Stock is at or below the reorder point, but a delivery can still arrive before it hits zero.",
  },
  Healthy: {
    className: "bg-emerald-600 text-white dark:bg-emerald-500",
    help: "Stock sits above the reorder point with 60 days of cover or less.",
  },
  Overstock: {
    className: "bg-blue-600 text-white dark:bg-blue-500",
    help: "More than 60 days of cover, or stock that had no sales in the last week.",
  },
  "Expiry Risk": {
    className: "bg-amber-700 text-white dark:bg-amber-600",
    help: "This batch expires within 30 days.",
  },
};

export function StatusPill({ status }: { status: RiskStatus }) {
  const meta = RISK[status];
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${meta.className}`}
      title={meta.help}
    >
      {status}
    </span>
  );
}

export function NearExpiryBadge({ daysToExpiry }: { daysToExpiry: number | null }) {
  if (daysToExpiry === null) return null;
  const label =
    daysToExpiry < 0
      ? `Expired ${Math.abs(daysToExpiry)}d`
      : daysToExpiry === 0
        ? "Expires today"
        : `Near Expiry · ${daysToExpiry}d`;
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/70 dark:text-amber-200"
      title={`Independent expiry flag: batch expires in ${daysToExpiry} day(s), within the 30-day clearance window.`}
    >
      <Clock className="h-3 w-3 shrink-0" aria-hidden />
      {label}
    </span>
  );
}

const ABC: Record<AbcClass, string> = {
  A: "bg-slate-900 text-white dark:bg-indigo-500",
  B: "bg-indigo-600 text-white dark:bg-indigo-700",
  C: "bg-slate-500 text-white dark:bg-slate-600",
};

export function AbcBadge({ abc }: { abc: AbcClass }) {
  return (
    <span
      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-xs font-bold ${ABC[abc]}`}
      title={`ABC class ${abc}, ranked by share of daily revenue`}
    >
      {abc}
    </span>
  );
}
