import { isDatasetId } from "./datasets";
import type { DatasetId, SkuItem } from "./types";
import { sanitizeSkuList } from "./validation";

const KEY = "stocksense-pro-v1";

export interface PersistedAppState {
  activeDatasetId: DatasetId;
  overrides: Partial<Record<DatasetId, SkuItem[]>>;
}

export function loadAppState(): PersistedAppState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    if (!isDatasetId(parsed.activeDatasetId)) return null;
    const overrides: PersistedAppState["overrides"] = {};
    const source = parsed.overrides ?? {};
    (Object.keys(source) as DatasetId[]).forEach((id) => {
      if (!isDatasetId(id)) return;
      const skus = sanitizeSkuList(source[id]);
      if (skus) overrides[id] = skus;
    });
    return { activeDatasetId: parsed.activeDatasetId, overrides };
  } catch {
    return null;
  }
}

export function saveAppState(state: PersistedAppState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(state));
}
