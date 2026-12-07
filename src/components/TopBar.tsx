"use client";

import {
  ChevronDown,
  Download,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { DATASETS } from "@/lib/datasets";
import type { Dataset, DatasetId, ExpiryRescuePlan, OptimizerResult, SkuAnalysis } from "@/lib/types";
import { ExecutiveBriefMenu } from "./ExecutiveBrief";
import { type NavTabId, SidebarDrawer } from "./SidebarDrawer";
import { Tooltip } from "./Tooltip";

interface TopBarProps {
  dataset: Dataset;
  dirty: boolean;
  darkMode: boolean;
  skuCount: number;
  inventoryValue: number;
  activeTab: NavTabId;
  simulatorActive: boolean;
  analyses: SkuAnalysis[];
  optimizer: OptimizerResult;
  rescues: ExpiryRescuePlan[];
  onSelectTab: (tab: NavTabId) => void;
  onToggleDarkMode: () => void;
  onSelectDataset: (id: DatasetId) => void;
  onUpload: (file: File) => void;
  onDownloadSample: () => void;
  onAddSku: () => void;
  onResetDataset: () => void;
}

export function TopBar({
  dataset,
  dirty,
  darkMode,
  skuCount,
  inventoryValue,
  activeTab,
  simulatorActive,
  analyses,
  optimizer,
  rescues,
  onSelectTab,
  onToggleDarkMode,
  onSelectDataset,
  onUpload,
  onDownloadSample,
  onAddSku,
  onResetDataset,
}: TopBarProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const navTabs: Array<{
    id: NavTabId;
    label: string;
    icon: typeof LayoutGrid;
    badge?: string | number;
    highlight?: boolean;
  }> = [
    { id: "overview", label: "Portfolio Overview", icon: LayoutGrid, badge: analyses.length },
    {
      id: "simulator",
      label: "What-If Disruption Simulator",
      icon: SlidersHorizontal,
      badge: simulatorActive ? "Active" : undefined,
      highlight: simulatorActive,
    },
    { id: "optimizer", label: "Budget Reorder Optimizer", icon: ShoppingBag, badge: optimizer.orders.length },
    { id: "rescue", label: "Expiry & Dead-Stock Rescue", icon: ShieldAlert, badge: rescues.length },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 text-[#0F172A] backdrop-blur dark:border-[#374151] dark:bg-[#111827]/95 dark:text-[#F3F4F6]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Tooltip content="Open workspace navigation, store profile, and engine reference." side="bottom" align="start">
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Open workspace menu"
                  aria-expanded={menuOpen}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-700 transition-colors duration-200 ease-out hover:bg-slate-50 hover:text-slate-950 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-200 dark:hover:bg-gray-700 dark:hover:text-white"
                >
                  <Menu className="h-4 w-4" aria-hidden />
                </button>
              </Tooltip>

              <div className="leading-tight">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4F46E5] dark:text-indigo-400">
                  MSME Inventory
                </p>
                <h1 className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-[#F3F4F6] sm:text-lg">
                  StockSense Pro
                </h1>
              </div>

              <div className="hidden h-5 w-px bg-[#E2E8F0] dark:bg-[#374151] sm:block" aria-hidden />

              <div className="relative">
                <label htmlFor="store-dataset-select" className="sr-only">
                  Select store dataset
                </label>
                <select
                  id="store-dataset-select"
                  value={dataset.id}
                  onChange={(event) => onSelectDataset(event.target.value as DatasetId)}
                  aria-label="Select store dataset"
                  className="appearance-none rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-2.5 pr-7 text-xs font-medium text-[#0F172A] transition-colors duration-200 ease-out hover:border-slate-300 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:border-gray-500 sm:text-sm"
                >
                  {DATASETS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.city})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5 text-slate-500 dark:text-gray-400 sm:top-2.5 sm:h-4 sm:w-4"
                  aria-hidden
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Tooltip
                content="Import a UTF-8 CSV of SKUs into the active catalogue (replaces current rows after validation)."
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:bg-gray-700"
                  aria-label="Upload CSV"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-500 dark:text-gray-300" aria-hidden />
                  <span>Upload CSV</span>
                </button>
              </Tooltip>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                aria-label="CSV file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) onUpload(file);
                }}
              />

              <Tooltip
                content="Download the active catalogue as a properly formatted CSV template."
                side="bottom"
              >
                <button
                  type="button"
                  onClick={onDownloadSample}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:bg-gray-700"
                >
                  <Download className="h-3.5 w-3.5 text-slate-500 dark:text-gray-300" aria-hidden />
                  <span>Sample CSV</span>
                </button>
              </Tooltip>

              <Tooltip content="Add a new SKU manually to the active store catalogue." side="bottom">
                <button
                  type="button"
                  onClick={onAddSku}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#4F46E5] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors duration-200 ease-out hover:bg-indigo-700 motion-reduce:transition-none dark:bg-[#6366F1] dark:hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  <span>Add SKU</span>
                </button>
              </Tooltip>

              <Tooltip
                content="Discard custom edits or uploaded CSV rows and restore the original sample catalogue."
                side="bottom"
                align="end"
              >
                <button
                  type="button"
                  onClick={onResetDataset}
                  disabled={!dirty}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:bg-gray-700"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500 dark:text-gray-300" aria-hidden />
                  <span>Reset Dataset</span>
                </button>
              </Tooltip>

              <ExecutiveBriefMenu
                analyses={analyses}
                optimizer={optimizer}
                rescues={rescues}
                onOpenOptimizer={() => onSelectTab("optimizer")}
                onOpenRescue={() => onSelectTab("rescue")}
              />

              <Tooltip
                content={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                side="bottom"
                align="end"
              >
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-pressed={darkMode}
                  aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 motion-reduce:transition-none dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:bg-gray-700"
                >
                  {darkMode ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden />
                  )}
                  <span className="hidden sm:inline">{darkMode ? "Light" : "Dark"}</span>
                </button>
              </Tooltip>
            </div>
          </div>

          <nav aria-label="Core workspace features" className="-mb-px flex items-center gap-2 overflow-x-auto border-t border-[#E2E8F0] pt-2.5 pb-2.5 dark:border-[#374151]">
            <div role="tablist" className="flex items-center gap-2">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onSelectTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-out motion-reduce:transition-none sm:text-sm ${
                      selected
                        ? "border-[#4F46E5] bg-[#4F46E5] text-white shadow-sm dark:border-[#6366F1] dark:bg-[#6366F1]"
                        : "border-slate-200 bg-slate-50/80 text-slate-700 shadow-xs hover:-translate-y-px hover:border-slate-300 hover:bg-white hover:text-[#0F172A] hover:shadow-sm motion-reduce:hover:translate-y-0 dark:border-slate-700 dark:bg-[#1F2937] dark:text-gray-200 dark:hover:border-gray-500 dark:hover:bg-gray-800 dark:hover:text-[#F3F4F6]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />
                    <span>{tab.label}</span>
                    {tab.badge !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.25 text-[11px] tabular-nums ${
                          selected
                            ? "bg-white/20 text-white"
                            : tab.highlight
                              ? "bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                              : "bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-[#111827] dark:text-gray-300 dark:ring-slate-700"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </header>

      <SidebarDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        dataset={dataset}
        skuCount={skuCount}
        inventoryValue={inventoryValue}
        dirty={dirty}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        onTriggerUpload={() => fileRef.current?.click()}
        onDownloadSample={onDownloadSample}
        onResetDataset={onResetDataset}
      />
    </>
  );
}
