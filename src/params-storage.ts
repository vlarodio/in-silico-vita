import type { SimParams } from "./types";
import { STORED_KEYS, type EditableKey } from "./params-defs";
import { isValidSeed } from "./seeded-random";

export const STORAGE_KEY = "in-silico-vita:params";

/** Содержимое localStorage: все редактируемые параметры */
export type StoredStartParams = Record<EditableKey, number>;

/** Применяет сохранённые параметры из localStorage к params (по ключам) */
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
  for (const key of STORED_KEYS) {
    if (typeof data[key] !== "number") continue;
    if (key === "seed" && !isValidSeed(data[key])) continue;
    params[key] = data[key];
  }
}

/** Записывает текущие редактируемые параметры в localStorage полным набором */
export function saveStoredParams(params: SimParams): void {
  const data: Record<string, number> = {};
  for (const key of STORED_KEYS) {
    data[key] = params[key];
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}
