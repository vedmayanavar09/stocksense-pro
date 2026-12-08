"use client";

import {
  ArrowRight,
  ChevronDown,
  Database,
  Download,
  HelpCircle,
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
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DATASETS } from "@/lib/datasets";
import type { Dataset, DatasetId, ExpiryRescuePlan, OptimizerResult, SkuAnalysis } from "@/lib/types";
import { useDialogFocus } from "@/lib/useDialogFocus";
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
  demandPct: number;
  leadDelay: number;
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
  demandPct,
  leadDelay,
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
  const [dataMenuOpen, setDataMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const dataContainerRef = useRef<HTMLDivElement>(null);
  const dataDialogRef = useRef<HTMLDivElement>(null);
  const guideContainerRef = useRef<HTMLDivElement>(null);
  const guideDialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus(dataMenuOpen, dataDialogRef, () => setDataMenuOpen(false));
  useDialogFocus(guideOpen, guideDialogRef, () => setGuideOpen(false));

  useEffect(() => {
    if (!dataMenuOpen && !guideOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (dataMenuOpen && dataContainerRef.current && !dataContainerRef.current.contains(target)) {
        setDataMenuOpen(false);
      }
      if (guideOpen && guideContainerRef.current && !guideContainerRef.current.contains(target)) {
        setGuideOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [dataMenuOpen, guideOpen]);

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
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-700 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#1F2937] dark:text-gray-200 dark:hover:border-gray-500 dark:hover:bg-gray-700 dark:hover:text-white"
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
              <div ref={dataContainerRef} className="relative">
                <Tooltip content="Upload CSV, download sample template, or reset custom edits." side="bottom">
                  <button
                    type="button"
                    onClick={() => {
                      setGuideOpen(false);
                      setDataMenuOpen((prev) => !prev);
                    }}
                    aria-expanded={dataMenuOpen}
                    aria-haspopup="menu"
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                      dataMenuOpen
                        ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-[#6366F1] dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50 dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-700"
                    }`}
                  >
                    <Database className="h-3.5 w-3.5 text-slate-500 dark:text-gray-300" aria-hidden />
                    <span>Data / CSV</span>
                    {dirty && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[#4F46E5] dark:bg-[#6366F1]"
                        aria-hidden
                      />
                    )}
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                  </button>
                </Tooltip>

                {dataMenuOpen && (
                  <div
                    ref={dataDialogRef}
                    role="menu"
                    aria-label="Data and CSV actions"
                    tabIndex={-1}
                    className="animate-ss-pop absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl dark:border-[#374151] dark:bg-[#1F2937]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDataMenuOpen(false);
                        fileRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-[#F3F4F6] dark:hover:bg-gray-800"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
                      <span>Upload CSV</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDataMenuOpen(false);
                        onDownloadSample();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-[#F3F4F6] dark:hover:bg-gray-800"
                    >
                      <Download className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
                      <span>Download Sample CSV</span>
                    </button>
                    <div className="my-1 border-t border-[#E2E8F0] dark:border-[#374151]" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!dirty}
                      onClick={() => {
                        setDataMenuOpen(false);
                        onResetDataset();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-[#F3F4F6] dark:hover:bg-gray-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-slate-500 dark:text-gray-400" aria-hidden />
                      <span>Reset Dataset</span>
                    </button>
                  </div>
                )}
              </div>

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

              <Tooltip content="Add a new SKU manually to the active store catalogue." side="bottom">
                <button
                  type="button"
                  onClick={onAddSku}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#4F46E5] px-2.5 py-1.5 text-xs font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  <span>Add SKU</span>
                </button>
              </Tooltip>

              <div ref={guideContainerRef} className="relative">
                <Tooltip content="Open the 3-Step Store Workflow guide." side="bottom" align="end">
                  <button
                    type="button"
                    onClick={() => {
                      setDataMenuOpen(false);
                      setGuideOpen((prev) => !prev);
                    }}
                    aria-expanded={guideOpen}
                    aria-haspopup="dialog"
                    aria-label="Store Workflow Guide"
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                      guideOpen
                        ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-[#6366F1] dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50 dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-700"
                    }`}
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" aria-hidden />
                    <span>Guide</span>
                  </button>
                </Tooltip>

                {guideOpen && (
                  <div
                    ref={guideDialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="3-Step Store Workflow"
                    tabIndex={-1}
                    className="animate-ss-pop absolute right-0 top-full z-50 mt-2 w-[min(92vw,390px)] rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xl dark:border-[#374151] dark:bg-[#1F2937]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
                          Quick Guide
                        </p>
                        <h2 className="mt-0.5 text-sm font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                          3-Step Store Workflow
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGuideOpen(false)}
                        aria-label="Close Store Workflow Guide"
                        className="rounded-md p-1 text-slate-400 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 hover:text-slate-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </div>

                    <ol className="mt-3 space-y-2.5 text-xs">
                      <li className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
                        <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                          1. Spot Risks in Overview
                        </p>
                        <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-gray-300">
                          Inspect stockout runway, ABC priority tiers, and near-expiry exposure across your catalogue.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setGuideOpen(false);
                            onSelectTab("overview");
                          }}
                          className="mt-2 inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline dark:text-indigo-300"
                        >
                          Open Portfolio Overview
                          <ArrowRight className="h-3 w-3" aria-hidden />
                        </button>
                      </li>

                      <li className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
                        <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                          2. Stress-Test in Simulator
                        </p>
                        <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-gray-300">
                          Test demand surges (-30% to +100%) and supplier delays (up to +14d) before placing orders.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setGuideOpen(false);
                            onSelectTab("simulator");
                          }}
                          className="mt-2 inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline dark:text-indigo-300"
                        >
                          Open Disruption Simulator
                          <ArrowRight className="h-3 w-3" aria-hidden />
                        </button>
                      </li>

                      <li className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#374151] dark:bg-[#111827]">
                        <p className="font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                          3. Act in Budget Optimizer &amp; Expiry Rescue
                        </p>
                        <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-gray-300">
                          Allocate restock cash by highest margin per rupee and clear expiring or slow stock.
                        </p>
                        <div className="mt-2 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setGuideOpen(false);
                              onSelectTab("optimizer");
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline dark:text-indigo-300"
                          >
                            Budget Optimizer
                            <ArrowRight className="h-3 w-3" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setGuideOpen(false);
                              onSelectTab("rescue");
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline dark:text-indigo-300"
                          >
                            Expiry Rescue
                            <ArrowRight className="h-3 w-3" aria-hidden />
                          </button>
                        </div>
                      </li>
                    </ol>
                  </div>
                )}
              </div>

              <ExecutiveBriefMenu
                storeName={`${dataset.name} (${dataset.city})`}
                demandPct={demandPct}
                leadDelay={leadDelay}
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
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-700"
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
                    className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 sm:text-sm ${
                      selected
                        ? "border-[#4F46E5] bg-[#4F46E5] text-white shadow-sm dark:border-[#6366F1] dark:bg-[#6366F1]"
                        : "border-slate-200 bg-slate-50/80 text-slate-700 shadow-xs hover:border-slate-300 hover:bg-white hover:text-[#0F172A] dark:border-slate-700 dark:bg-[#1F2937] dark:text-gray-200 dark:hover:border-gray-500 dark:hover:bg-gray-800 dark:hover:text-[#F3F4F6]"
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
