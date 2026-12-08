"use client";

import {
  BookOpen,
  Download,
  LayoutGrid,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Upload,
  X,
} from "lucide-react";
import { useRef } from "react";
import { formatINR } from "@/lib/format";
import type { Dataset } from "@/lib/types";
import { useDialogFocus } from "@/lib/useDialogFocus";

export type NavTabId = "overview" | "simulator" | "optimizer" | "rescue";

interface SidebarDrawerProps {
  open: boolean;
  onClose: () => void;
  dataset: Dataset;
  skuCount: number;
  inventoryValue: number;
  dirty: boolean;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onTriggerUpload: () => void;
  onDownloadSample: () => void;
  onResetDataset: () => void;
}

export function SidebarDrawer({
  open,
  onClose,
  dataset,
  skuCount,
  inventoryValue,
  dirty,
  activeTab,
  onSelectTab,
  onTriggerUpload,
  onDownloadSample,
  onResetDataset,
}: SidebarDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocus(open, drawerRef, onClose);

  if (!open) return null;

  const navItems: Array<{ id: NavTabId; label: string; icon: typeof LayoutGrid }> = [
    { id: "overview", label: "Portfolio Overview", icon: LayoutGrid },
    { id: "simulator", label: "What-If Disruption Simulator", icon: SlidersHorizontal },
    { id: "optimizer", label: "Budget Reorder Optimizer", icon: ShoppingBag },
    { id: "rescue", label: "Expiry & Dead-Stock Rescue", icon: ShieldAlert },
  ];

  const engineRules = [
    {
      title: "Demand Forecast",
      detail: "Recency-weighted 7-day sales (1× to 2.8×) multiplied by clamped trend (0.6–1.6) and live simulator demand.",
    },
    {
      title: "Safety Stock & ROP",
      detail: "Lead-time demand plus max(2, 0.4 × lead time) safety days scaled by demand variability (1.0–1.75×).",
    },
    {
      title: "Margin / ₹ Optimizer",
      detail: "Ranks Critical & Warning SKUs by gross margin protected per rupee spent, allocating whole units up to budget.",
    },
    {
      title: "Expiry & Markdown Rules",
      detail: "Batches expiring ≤30d receive 20%–60% markdowns; >60d excess cover or zero-sales stock receives 10%–15%.",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-slate-950/50 backdrop-blur-xs"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Workspace navigation and engine reference"
        tabIndex={-1}
        className="animate-ss-slide-left flex h-full w-full max-w-sm flex-col border-r border-[#E2E8F0] bg-white shadow-2xl dark:border-[#374151] dark:bg-[#1F2937]"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-[#374151]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4F46E5] dark:text-indigo-300">
              StockSense Pro
            </p>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">Workspace Menu</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace menu"
            className="rounded-lg p-1.5 text-slate-500 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <section aria-label="Active store profile">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">
              <Store className="h-3.5 w-3.5" aria-hidden />
              Active Store Profile
            </div>
            <div className="mt-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#374151] dark:bg-[#111827]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                  {dataset.name} · {dataset.city}
                </p>
                {dirty && (
                  <span className="rounded-full bg-[#4F46E5] px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-[#6366F1]">
                    Custom
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-gray-400">
                {dataset.description}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-2.5 dark:border-[#374151]">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400">Total SKUs</p>
                  <p className="text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">{skuCount}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400">Inventory Value</p>
                  <p className="text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F3F4F6]">
                    {formatINR(inventoryValue)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section aria-label="Quick navigation">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">
              Quick Navigation
            </p>
            <nav className="mt-2 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      onClose();
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                      active
                        ? "bg-[#4F46E5] text-white dark:bg-[#6366F1]"
                        : "text-[#0F172A] hover:bg-slate-100 dark:text-[#F3F4F6] dark:hover:bg-gray-700"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </section>

          <section aria-label="How the Intelligence Engine Works">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">
              <BookOpen className="h-3.5 w-3.5" aria-hidden />
              How the Intelligence Engine Works
            </div>
            <div className="mt-2 space-y-2">
              {engineRules.map((rule) => (
                <div
                  key={rule.title}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#374151] dark:bg-[#111827]"
                >
                  <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F3F4F6]">{rule.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-gray-400">
                    {rule.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Quick CSV Actions">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">
              Quick CSV Actions
            </p>
            <div className="mt-2 grid gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTriggerUpload();
                }}
                className="inline-flex w-full items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <Upload className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
                Upload CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  onDownloadSample();
                  onClose();
                }}
                className="inline-flex w-full items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <Download className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
                Download Sample CSV
              </button>
              <button
                type="button"
                disabled={!dirty}
                onClick={() => {
                  onResetDataset();
                  onClose();
                }}
                className="inline-flex w-full items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                Reset Dataset
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
