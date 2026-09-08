import type { SimParams } from "./types";
import { STORED_KEYS, type EditableKey } from "./params-defs";

export const STORAGE_KEY = "in-silico-vita:params";

/** Содержимое localStorage: версия + все редактируемые параметры */
export type StoredStartParams = Record<EditableKey, number> & { version: 1 };

/** Применяет сохранённые параметры из localStorage к params (если версия совпадает) */
export function loadStoredParams(params: SimParams): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    return;
  }
  if (typeof stored !== "object" || stored === null) return;
  const data = stored as Record<string, unknown>;
  if (data.version !== 1) return;
  for (const key of STORED_KEYS) {
    if (typeof data[key] === "number") {
      params[key] = data[key];
    }
  }
}

/** Записывает текущие редактируемые параметры в localStorage */
export function saveStoredParams(params: SimParams): void {
  const data: Record<string, number> = { version: 1 };
  for (const key of STORED_KEYS) {
    data[key] = params[key];
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}
