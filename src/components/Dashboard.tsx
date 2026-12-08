"use client";

import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_BUDGET, getDataset } from "@/lib/datasets";
import { analyzePortfolio, buildRescuePlans, optimizeReorder, summarize } from "@/lib/engine";
import { loadAppState, saveAppState } from "@/lib/storage";
import type { DatasetId, SkuItem } from "@/lib/types";
import { deferredToCsv, parseSkuCsv, purchaseOrderToCsv, skusToCsv, validateCsvFileSize } from "@/lib/validation";
import { type KpiCardKey, KpiRow } from "./KpiRow";
import { OptimizerTab } from "./OptimizerTab";
import { type OverviewBucket, OverviewTab, type OverviewViewMode } from "./OverviewTab";
import { type RescueMarkdownOverride, RescueTab } from "./RescueTab";
import type { NavTabId } from "./SidebarDrawer";
import { SimulatorPanel } from "./SimulatorPanel";
import { SkuModal } from "./SkuModal";
import { TopBar } from "./TopBar";

/** Anchor date matching the 7-day sample sales window (ending Mon 7 Dec 2026). */
const AS_OF_DATE = "2026-12-07";
const DEFAULT_DATASET_ID: DatasetId = "medcare";
const THEME_STORAGE_KEY = "stocksense-pro-theme";
const RESCUE_STORAGE_KEY = "stocksense-pro-rescue-v1";

const FEATURE_HEADER: Record<NavTabId, { title: string; subtitle: string }> = {
  overview: {
    title: "Portfolio Overview",
    subtitle: "Real-time stockout runway, ABC classification, and independent expiry & stock-level risk health.",
  },
  simulator: {
    title: "What-If Disruption Simulator",
    subtitle: "Stress-test demand surges and supplier lead-time delays with live before-and-after impact.",
  },
  optimizer: {
    title: "Budget Reorder Optimizer",
    subtitle: "Allocate limited restock cash across at-risk SKUs to protect the highest margin per rupee spent.",
  },
  rescue: {
    title: "Expiry & Dead-Stock Rescue",
    subtitle: "Separate urgent batch expiry clearances from slow-moving excess stock to unlock working capital.",
  },
};

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function Dashboard() {
  const [activeDatasetId, setActiveDatasetId] = useState<DatasetId>(DEFAULT_DATASET_ID);
  const [overrides, setOverrides] = useState<Partial<Record<DatasetId, SkuItem[]>>>({});
  const [mounted, setMounted] = useState(false);

  const [darkMode, setDarkMode] = useState(false);
  const [themeHydrated, setThemeHydrated] = useState(false);

  const [budgets, setBudgets] = useState<Record<DatasetId, number>>(() => ({ ...DEFAULT_BUDGET }));
  const [demandPct, setDemandPct] = useState(0);
  const [leadDelay, setLeadDelay] = useState(0);
  const [activeTab, setActiveTab] = useState<NavTabId>("overview");
  const [overviewView, setOverviewView] = useState<OverviewViewMode>("analytics");
  const [overviewBucket, setOverviewBucket] = useState<OverviewBucket>("all");
  const [activeKpiDrawer, setActiveKpiDrawer] = useState<KpiCardKey | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSku, setEditingSku] = useState<SkuItem | null>(null);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [rescueOverrides, setRescueOverrides] = useState<
    Partial<Record<DatasetId, Record<string, RescueMarkdownOverride>>>
  >({});
  const [rescueHydrated, setRescueHydrated] = useState(false);

  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = loadAppState();
    if (saved) {
      if (saved.activeDatasetId !== DEFAULT_DATASET_ID) {
        setActiveDatasetId(saved.activeDatasetId);
      }
      if (Object.keys(saved.overrides).length > 0) {
        setOverrides(saved.overrides);
      }
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    saveAppState({ activeDatasetId, overrides });
  }, [activeDatasetId, overrides, mounted]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RESCUE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<DatasetId, Record<string, RescueMarkdownOverride>>>;
        if (parsed && typeof parsed === "object") {
          setRescueOverrides(parsed);
        }
      }
    } catch {
      // Ignore storage access or parse errors.
    }
    setRescueHydrated(true);
  }, []);

  useEffect(() => {
    if (!rescueHydrated) return;
    try {
      window.localStorage.setItem(RESCUE_STORAGE_KEY, JSON.stringify(rescueOverrides));
    } catch {
      // Ignore storage access errors.
    }
  }, [rescueOverrides, rescueHydrated]);

  useEffect(() => {
    try {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      const isDark = storedTheme === "dark";
      if (isDark) setDarkMode(true);
      document.documentElement.classList.toggle("dark", isDark);
    } catch {
      document.documentElement.classList.remove("dark");
    }
    setThemeHydrated(true);
  }, []);

  useEffect(() => {
    if (!themeHydrated) return;
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // Ignore storage access failures.
    }
  }, [darkMode, themeHydrated]);

  const dataset = getDataset(activeDatasetId);
  const activeSkus = overrides[activeDatasetId] ?? dataset.skus;
  const dirty = Boolean(overrides[activeDatasetId]);
  const budget = budgets[activeDatasetId];
  const defaultBudget = DEFAULT_BUDGET[activeDatasetId];
  const simulatorActive = demandPct !== 0 || leadDelay !== 0;

  const baselineAnalyses = useMemo(
    () => analyzePortfolio(activeSkus, { demandMultiplier: 1, leadTimeDelayDays: 0 }, AS_OF_DATE),
    [activeSkus],
  );

  const analyses = useMemo(
    () =>
      simulatorActive
        ? analyzePortfolio(
            activeSkus,
            {
              demandMultiplier: 1 + demandPct / 100,
              leadTimeDelayDays: leadDelay,
            },
            AS_OF_DATE,
          )
        : baselineAnalyses,
    [activeSkus, baselineAnalyses, demandPct, leadDelay, simulatorActive],
  );

  const nearExpiryById = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const row of analyses) {
      if (row.isNearExpiry) map.set(row.sku.id, row.daysToExpiry);
    }
    return map;
  }, [analyses]);

  const sellingPriceById = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of activeSkus) {
      map.set(item.id, item.sellingPrice);
    }
    return map;
  }, [activeSkus]);

  const optimizer = useMemo(() => optimizeReorder(analyses, budget), [analyses, budget]);
  const rescues = useMemo(() => buildRescuePlans(analyses), [analyses]);
  const kpis = useMemo(() => summarize(analyses, optimizer, rescues), [analyses, optimizer, rescues]);

  function scrollIntoViewTarget(elementId?: string) {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reduced ? "auto" : "smooth";
    window.setTimeout(() => {
      const target = (elementId ? document.getElementById(elementId) : null) ?? workspaceRef.current;
      target?.scrollIntoView({ behavior, block: "start" });
    }, 60);
  }

  function handleSelectDataset(id: DatasetId) {
    setActiveDatasetId(id);
    setCsvErrors([]);
    setNotice(null);
    setActiveKpiDrawer(null);
  }

  async function handleUpload(file: File) {
    setCsvErrors([]);
    setNotice(null);
    const sizeError = validateCsvFileSize(file.size, file.name);
    if (sizeError) {
      setCsvErrors([sizeError]);
      return;
    }
    try {
      const text = await file.text();
      const result = parseSkuCsv(text);
      if (!result.ok) {
        setCsvErrors(result.errors);
        return;
      }
      setOverrides((prev) => ({ ...prev, [activeDatasetId]: result.skus }));
      setNotice(`Loaded ${result.skus.length} SKUs from "${file.name}" into ${dataset.name}.`);
    } catch {
      setCsvErrors([`Could not read "${file.name}". Make sure it is a valid UTF-8 CSV file.`]);
    }
  }

  function handleDownloadSample() {
    const csv = skusToCsv(dataset.skus);
    downloadCsv(`${dataset.id}-sample-skus.csv`, csv);
    setNotice(`Downloaded sample catalogue CSV (${dataset.id}-sample-skus.csv).`);
  }

  function handleResetDataset() {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[activeDatasetId];
      return next;
    });
    setCsvErrors([]);
    setNotice(`Restored original ${dataset.name} sample data.`);
  }

  function openAddModal() {
    setEditingSku(null);
    setModalOpen(true);
  }

  function openEditModal(sku: SkuItem) {
    setEditingSku(sku);
    setModalOpen(true);
  }

  function handleSaveSku(saved: SkuItem) {
    const isEdit = editingSku !== null;
    setOverrides((prev) => {
      const current = prev[activeDatasetId] ?? dataset.skus;
      const updated = isEdit
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...current];
      return { ...prev, [activeDatasetId]: updated };
    });
    setModalOpen(false);
    setEditingSku(null);
    setCsvErrors([]);
    setNotice(isEdit ? `Updated ${saved.sku} (${saved.name}).` : `Added ${saved.sku} (${saved.name}).`);
  }

  function handleDeleteSku(skuId: string) {
    const target = activeSkus.find((item) => item.id === skuId);
    if (activeSkus.length <= 1) return;
    setOverrides((prev) => {
      const current = prev[activeDatasetId] ?? dataset.skus;
      return { ...prev, [activeDatasetId]: current.filter((item) => item.id !== skuId) };
    });
    setModalOpen(false);
    setEditingSku(null);
    if (target) setNotice(`Removed ${target.sku} (${target.name}) from ${dataset.name}.`);
  }

  function handleEditSkuById(skuId: string) {
    const found = activeSkus.find((item) => item.id === skuId);
    if (found) openEditModal(found);
  }

  const featureMeta = FEATURE_HEADER[activeTab];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] transition-colors duration-200 ease-out motion-reduce:transition-none dark:bg-[#111827] dark:text-[#F3F4F6]">
      <TopBar
        dataset={dataset}
        dirty={dirty}
        darkMode={darkMode}
        skuCount={kpis.skuCount}
        inventoryValue={kpis.inventoryValue}
        activeTab={activeTab}
        simulatorActive={simulatorActive}
        demandPct={demandPct}
        leadDelay={leadDelay}
        analyses={analyses}
        optimizer={optimizer}
        rescues={rescues}
        onSelectTab={(tab) => {
          setActiveTab(tab);
        }}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onSelectDataset={handleSelectDataset}
        onUpload={handleUpload}
        onDownloadSample={handleDownloadSample}
        onAddSku={openAddModal}
        onResetDataset={handleResetDataset}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {csvErrors.length > 0 && (
          <div
            role="alert"
            aria-live="polite"
            className="animate-ss-fade rounded-2xl border border-red-200 border-l-4 border-l-red-500 bg-white p-4 text-sm text-[#0F172A] shadow-card dark:border-[#374151] dark:border-l-red-500 dark:bg-[#1F2937] dark:text-[#F3F4F6]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" aria-hidden />
                <div>
                  <p className="font-semibold text-red-700 dark:text-red-400">CSV upload failed validation</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-5 text-slate-600 dark:text-gray-300">
                    {csvErrors.slice(0, 10).map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                    {csvErrors.length > 10 && (
                      <li>
                        …and {csvErrors.length - 10} more error(s). Download the sample CSV to check the expected columns.
                      </li>
                    )}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCsvErrors([])}
                aria-label="Dismiss CSV error"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="animate-ss-fade flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#4F46E5] bg-white px-4 py-3 text-sm text-[#0F172A] shadow-card dark:border-[#374151] dark:border-l-[#6366F1] dark:bg-[#1F2937] dark:text-[#F3F4F6]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}

        <section
          aria-label="Active dataset overview"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-card dark:border-[#374151] dark:bg-[#1F2937]"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
                {dataset.name} · {dataset.city}
              </h2>
              {dirty && (
                <span className="rounded-full bg-[#4F46E5] px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-[#6366F1]">
                  Custom / Modified
                </span>
              )}
              {simulatorActive && (
                <span
                  role="status"
                  aria-live="polite"
                  className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                >
                  Simulated ({demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`} demand, +{leadDelay}d delay)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-gray-400">{dataset.description}</p>
          </div>
          <p className="text-xs font-medium text-slate-500 dark:text-gray-400">Analysis as of {AS_OF_DATE}</p>
        </section>

        <KpiRow
          datasetId={activeDatasetId}
          mounted={mounted}
          kpis={kpis}
          activeDrawer={activeKpiDrawer}
          onSelectCard={setActiveKpiDrawer}
          analyses={analyses}
          rescues={rescues}
          optimizer={optimizer}
          onJumpToOverviewLowStock={() => {
            setActiveTab("overview");
            setOverviewView("table");
            setOverviewBucket("low-stock");
            scrollIntoViewTarget("overview-sku-table");
          }}
          onJumpToOverviewAll={() => {
            setActiveTab("overview");
            setOverviewView("table");
            setOverviewBucket("all");
            scrollIntoViewTarget("overview-sku-table");
          }}
          onJumpToRescue={() => {
            setActiveTab("rescue");
            scrollIntoViewTarget();
          }}
          onJumpToOptimizer={() => {
            setActiveTab("optimizer");
            scrollIntoViewTarget();
          }}
        />

        <div ref={workspaceRef} className="scroll-mt-28 space-y-5 pt-1">
          <header
            key={`header-${activeTab}`}
            style={{ animationDelay: "0ms" }}
            className="animate-tab-fade mx-auto max-w-2xl text-center"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4F46E5] dark:text-indigo-400">
              Active Workspace
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F3F4F6]">
              {featureMeta.title}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">{featureMeta.subtitle}</p>
          </header>

          <div key={activeTab} style={{ animationDelay: "0ms" }} className="animate-tab-fade">
            {activeTab === "overview" && (
              <OverviewTab
                datasetId={activeDatasetId}
                mounted={mounted}
                analyses={analyses}
                view={overviewView}
                onViewChange={setOverviewView}
                bucket={overviewBucket}
                onBucketChange={setOverviewBucket}
                onEditSku={openEditModal}
                darkMode={darkMode}
              />
            )}

            {activeTab === "simulator" && (
              <SimulatorPanel
                demandPct={demandPct}
                leadDelay={leadDelay}
                baselineAnalyses={baselineAnalyses}
                simulatedAnalyses={analyses}
                onDemandPct={setDemandPct}
                onLeadDelay={setLeadDelay}
                onApplyScenario={(nextDemand, nextDelay) => {
                  setDemandPct(nextDemand);
                  setLeadDelay(nextDelay);
                }}
                onReset={() => {
                  setDemandPct(0);
                  setLeadDelay(0);
                }}
              />
            )}

            {activeTab === "optimizer" && (
              <OptimizerTab
                optimizer={optimizer}
                analyses={analyses}
                budget={budget}
                defaultBudget={defaultBudget}
                nearExpiryById={nearExpiryById}
                onBudgetChange={(next) =>
                  setBudgets((prev) => ({
                    ...prev,
                    [activeDatasetId]: next,
                  }))
                }
                onExportPurchaseOrder={(orders = optimizer.orders) => {
                  downloadCsv(`${dataset.id}-purchase-order.csv`, purchaseOrderToCsv(orders));
                  setNotice(`Exported purchase order (${orders.length} items).`);
                }}
                onExportDeferred={(rows = optimizer.deferred) => {
                  downloadCsv(`${dataset.id}-deferred-reorders.csv`, deferredToCsv(rows));
                  setNotice(`Exported deferred items (${rows.length} items).`);
                }}
              />
            )}

            {activeTab === "rescue" && (
              <RescueTab
                plans={rescues}
                sellingPriceById={sellingPriceById}
                overrides={rescueOverrides[activeDatasetId] ?? {}}
                onChangeOverride={(skuId, next) =>
                  setRescueOverrides((prev) => ({
                    ...prev,
                    [activeDatasetId]: {
                      ...(prev[activeDatasetId] ?? {}),
                      [skuId]: next,
                    },
                  }))
                }
                onEditSku={handleEditSkuById}
              />
            )}
          </div>
        </div>
      </main>

      <SkuModal
        open={modalOpen}
        initialSku={editingSku}
        existingSkus={activeSkus}
        onClose={() => {
          setModalOpen(false);
          setEditingSku(null);
        }}
        onSave={handleSaveSku}
        onDelete={handleDeleteSku}
      />
    </div>
  );
}
