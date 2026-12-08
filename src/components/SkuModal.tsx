"use client";

import { AlertCircle, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SkuItem } from "@/lib/types";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { type SkuDraft, validateSkuDraft } from "@/lib/validation";

interface SkuModalProps {
  open: boolean;
  initialSku: SkuItem | null;
  existingSkus: SkuItem[];
  onClose: () => void;
  onSave: (sku: SkuItem) => void;
  onDelete?: (skuId: string) => void;
}

const DAY_LABELS = ["D-6", "D-5", "D-4", "D-3", "D-2", "Yesterday", "Latest"] as const;

function toDraft(item: SkuItem | null): SkuDraft {
  if (!item) {
    return {
      sku: "",
      name: "",
      category: "",
      supplier: "",
      unitCost: "",
      sellingPrice: "",
      currentStock: "",
      leadTimeDays: "",
      expiryDate: "",
      dailySales: ["0", "0", "0", "0", "0", "0", "0"],
    };
  }
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    supplier: item.supplier,
    unitCost: String(item.unitCost),
    sellingPrice: String(item.sellingPrice),
    currentStock: String(item.currentStock),
    leadTimeDays: String(item.leadTimeDays),
    expiryDate: item.expiryDate ?? "",
    dailySales: item.dailySales.map((value) => String(value)),
  };
}

export function SkuModal({ open, initialSku, existingSkus, onClose, onSave, onDelete }: SkuModalProps) {
  const [draft, setDraft] = useState<SkuDraft>(() => toDraft(initialSku));
  const [errors, setErrors] = useState<string[]>([]);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(toDraft(initialSku));
      setErrors([]);
    }
  }, [open, initialSku]);

  useDialogFocus(open, dialogRef, onClose);

  if (!open) return null;

  const isEdit = initialSku !== null;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const others = isEdit ? existingSkus.filter((item) => item.id !== initialSku.id) : existingSkus;
    const result = validateSkuDraft(draft, others);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const saved: SkuItem = isEdit ? { ...result.sku, id: initialSku.id } : result.sku;
    onSave(saved);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sku-modal-title"
        tabIndex={-1}
        className="animate-ss-pop max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#374151] dark:bg-[#1F2937] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#374151]">
          <div>
            <h2 id="sku-modal-title" className="text-lg font-semibold text-[#0F172A] dark:text-[#F3F4F6]">
              {isEdit ? `Edit SKU · ${initialSku.sku}` : "Add New SKU"}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">
              {isEdit
                ? "Update stock, pricing, lead time, or 7-day sales history. Forecasts and purchase orders recalculate immediately."
                : "Add a product to the active dataset. All forecasts, safety stock, and rescue checks run automatically."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
            >
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                Please fix the following before saving:
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs">
                {errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">SKU code *</span>
              <input
                type="text"
                value={draft.sku}
                onChange={(event) => setDraft({ ...draft, sku: event.target.value })}
                placeholder="e.g. PAR-650"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Product name *</span>
              <input
                type="text"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="e.g. Paracetamol 650mg Tablets"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Category *</span>
              <input
                type="text"
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                placeholder="e.g. Analgesic"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Supplier *</span>
              <input
                type="text"
                value={draft.supplier}
                onChange={(event) => setDraft({ ...draft, supplier: event.target.value })}
                placeholder="e.g. Aarogya Distributors, Pune"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Unit cost (₹) *</span>
              <input
                type="number"
                min={0}
                step="any"
                value={draft.unitCost}
                onChange={(event) => setDraft({ ...draft, unitCost: event.target.value })}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Selling price (₹) *</span>
              <input
                type="number"
                min={0}
                step="any"
                value={draft.sellingPrice}
                onChange={(event) => setDraft({ ...draft, sellingPrice: event.target.value })}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Current stock *</span>
              <input
                type="number"
                min={0}
                step="any"
                value={draft.currentStock}
                onChange={(event) => setDraft({ ...draft, currentStock: event.target.value })}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Lead time (d) *</span>
              <input
                type="number"
                min={0}
                step="any"
                value={draft.leadTimeDays}
                onChange={(event) => setDraft({ ...draft, leadTimeDays: event.target.value })}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#0F172A] dark:text-[#F3F4F6]">Expiry date</span>
              <input
                type="date"
                value={draft.expiryDate}
                onChange={(event) => setDraft({ ...draft, expiryDate: event.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-sm tabular-nums text-[#0F172A] dark:border-[#374151] dark:bg-[#111827] dark:text-[#F3F4F6]"
              />
            </label>
          </div>

          <fieldset className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#374151] dark:bg-[#111827]">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
              7-Day Unit Sales History (Oldest → Latest) *
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {DAY_LABELS.map((label, index) => (
                <label key={label} className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-gray-300">{label}</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={draft.dailySales[index] ?? "0"}
                    onChange={(event) => {
                      const next = [...draft.dailySales];
                      next[index] = event.target.value;
                      setDraft({ ...draft, dailySales: next });
                    }}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-sm tabular-nums text-[#0F172A] dark:border-[#374151] dark:bg-[#1F2937] dark:text-[#F3F4F6]"
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#374151]">
            <div>
              {isEdit && onDelete && existingSkus.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDelete(initialSku.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-red-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete SKU
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-[#0F172A] transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-[#374151] dark:text-[#F3F4F6] dark:hover:border-gray-500 dark:hover:bg-gray-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:bg-indigo-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-[#6366F1] dark:hover:bg-indigo-500"
              >
                {isEdit ? "Save Changes" : "Add SKU"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
