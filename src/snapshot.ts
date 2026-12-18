/**
 * Снимок состояния симуляции: сериализация в JSON, строгая проверка
 * и атомарное применение. Формат без версии; сохраняются только занятые слоты.
 */
import {
  MAX_CELLS,
  STATS_FIELDS,
  capacityForCount,
  normalizeInitialCapacity,
  type CellStore,
  type ResourceGrid,
  type SimParams,
  type SimState,
  type StatsHistory,
} from "./types";
import { DEFAULT_PARAMS } from "./params";
import { PARAM_DEFS } from "./params-defs";
import { GENES, GENE_COUNT } from "./genes";
import { createCellStore } from "./cellstore";
import { MAX_SEED, createSeededRandomFromState, isValidSeed } from "./seeded-random";
import {
  STATS_MAX_LENGTH,
  cloneStatsHistory,
  countRoles,
  createStatsHistory,
} from "./stats";
import {
  SnapshotError,
  decodeBytes,
  decodeFloat64,
  decodeUint16,
  decodeUint32,
  encodeBytes,
  encodeFloat64,
  encodeUint16,
  encodeUint32,
} from "./snapshot-codec";

export { SnapshotError } from "./snapshot-codec";

/** Сериализованные клетки: count и массивы занятых слотов в base64 */
interface SerializedCells {
  count: number;
  x: string;
  y: string;
  genes: string;
  energy: string;
  alive: string;
  taxCooldown: string;
}

/** Сериализованная ресурсная сетка с данными в base64 */
interface SerializedResources {
  width: number;
  height: number;
  data: string;
}

/** JSON-структура снимка состояния */
interface SerializedSnapshot {
  activeSeed: number;
  tick: number;
  speed: number;
  params: SimParams;
  rngState: number;
  cells: SerializedCells;
  resources: SerializedResources;
  stats: StatsHistory;
}

/** Проверенный и декодированный снимок, готовый к применению */
export interface SnapshotData {
  activeSeed: number;
  tick: number;
  speed: number;
  params: SimParams;
  rngState: number;
  cells: CellStore;
  resources: ResourceGrid;
  stats: StatsHistory;
}

/**
 * Сериализует текущее состояние в JSON-снимок.
 * Не изменяет состояние и не расходует случайные числа.
 */
export function serializeSnapshot(state: SimState): string {
  const count = state.cells.count;
  const snapshot: SerializedSnapshot = {
    activeSeed: state.activeSeed,
    tick: state.tick,
    speed: state.speed,
    params: { ...state.params },
    rngState: state.rng.getState(),
    cells: {
      count,
      x: encodeFloat64(state.cells.x.subarray(0, count)),
      y: encodeFloat64(state.cells.y.subarray(0, count)),
      genes: encodeUint32(state.cells.genes.subarray(0, count * GENE_COUNT)),
      energy: encodeFloat64(state.cells.energy.subarray(0, count)),
      alive: encodeBytes(state.cells.alive.subarray(0, count)),
      taxCooldown: encodeUint16(state.cells.taxCooldown.subarray(0, count)),
    },
    resources: {
      width: state.resources.width,
      height: state.resources.height,
      data: encodeFloat64(state.resources.data),
    },
    stats: cloneStatsHistory(state.stats),
  };
  return JSON.stringify(snapshot);
}

/**
 * Разбирает и строго проверяет JSON-снимок, не изменяя состояние симуляции.
 * При любой ошибке формата бросает SnapshotError.
 */
export function parseSnapshot(text: string): SnapshotData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError("Файл не является корректным JSON");
  }
  if (!isRecord(raw)) {
    throw new SnapshotError("Файл не является снимком симуляции");
  }

  const activeSeed = requireInt(raw.activeSeed, "activeSeed", 1, MAX_SEED);
  const tick = requireInt(raw.tick, "tick", 0);
  const speed = requireInt(raw.speed, "speed", 1, 10);
  const rngState = requireInt(raw.rngState, "rngState", 0, MAX_SEED);
  const params = parseParams(raw.params);
  const cells = parseCells(raw.cells, params);
  const resources = parseResources(raw.resources, params);
  const stats = parseStats(raw.stats, tick);
  validateLatestStats(stats, cells, params);

  return { activeSeed, tick, speed, params, rngState, cells, resources, stats };
}

/**
 * Атомарно применяет проверенный снимок: сначала готовит все значения,
 * затем заменяет состояние. Симуляция открывается на паузе без спавна и сброса.
 */
export function applySnapshot(state: SimState, snapshot: SnapshotData): void {
  const params = { ...snapshot.params };
  const rng = createSeededRandomFromState(snapshot.rngState);
  const stats = cloneStatsHistory(snapshot.stats);

  state.params = params;
  state.cells = snapshot.cells;
  state.resources = snapshot.resources;
  state.rng = rng;
  state.activeSeed = snapshot.activeSeed;
  state.tick = snapshot.tick;
  state.speed = snapshot.speed;
  for (const field of STATS_FIELDS) state.stats[field] = stats[field];
  state.running = true;
  state.paused = true;
  state.populationVersion++;
}

/** Проверяет и извлекает SimParams: конечность, seed, целые и диапазоны */
function parseParams(value: unknown): SimParams {
  if (!isRecord(value)) {
    throw new SnapshotError("Повреждён снимок: отсутствуют параметры");
  }

  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(DEFAULT_PARAMS, key)) {
      throw new SnapshotError(`Повреждён снимок: неизвестный параметр params.${key}`);
    }
  }

  const parsed: Record<string, number> = {};
  for (const key of Object.keys(DEFAULT_PARAMS) as (keyof SimParams)[]) {
    parsed[key] = requireFinite(value[key], `params.${key}`);
  }
  const params = parsed as unknown as SimParams;

  if (!isValidSeed(params.seed)) {
    throw new SnapshotError("Повреждён снимок: недопустимый params.seed");
  }
  params.worldWidth = requireInt(params.worldWidth, "params.worldWidth", 1);
  params.worldHeight = requireInt(params.worldHeight, "params.worldHeight", 1);
  params.resourceGridWidth = requireInt(
    params.resourceGridWidth,
    "params.resourceGridWidth",
    1,
  );
  params.resourceGridHeight = requireInt(
    params.resourceGridHeight,
    "params.resourceGridHeight",
    1,
  );
  params.initialPeacefulCount = requireInt(
    params.initialPeacefulCount,
    "params.initialPeacefulCount",
    0,
  );
  params.initialProtectorCount = requireInt(
    params.initialProtectorCount,
    "params.initialProtectorCount",
    0,
  );
  params.initialAggressorCount = requireInt(
    params.initialAggressorCount,
    "params.initialAggressorCount",
    0,
  );
  try {
    params.initialCapacity = normalizeInitialCapacity(params.initialCapacity);
  } catch {
    throw new SnapshotError("Повреждён снимок: недопустимое значение params.initialCapacity");
  }

  for (const def of PARAM_DEFS) {
    const v = params[def.key];
    if (def.min != null && v < def.min) {
      throw new SnapshotError(`Повреждён снимок: params.${def.key} ниже допустимого минимума`);
    }
    if (def.max != null && v > def.max) {
      throw new SnapshotError(`Повреждён снимок: params.${def.key} выше допустимого максимума`);
    }
    if (def.step === 1 && !Number.isInteger(v)) {
      throw new SnapshotError(`Повреждён снимок: params.${def.key} должен быть целым`);
    }
  }

  return params;
}

/**
 * Декодирует занятые клетки и проверяет флаги alive, гены, координаты
 * и энергию. Вместимость хранилища восстанавливается удвоением от
 * initialCapacity до размера ≥ count.
 */
function parseCells(value: unknown, params: SimParams): CellStore {
  if (!isRecord(value)) {
    throw new SnapshotError("Повреждён снимок: отсутствуют данные клеток");
  }

  const count = requireInt(value.count, "cells.count", 0, MAX_CELLS);

  const x = decodeFloat64(value.x, count, "cells.x");
  const y = decodeFloat64(value.y, count, "cells.y");
  const genes = decodeUint32(value.genes, count * GENE_COUNT, "cells.genes");
  const energy = decodeFloat64(value.energy, count, "cells.energy");
  const alive = decodeBytes(value.alive, count, "cells.alive");
  const taxCooldown = decodeUint16(value.taxCooldown, count, "cells.taxCooldown");

  for (let i = 0; i < count; i++) {
    if (alive[i] !== 1) {
      throw new SnapshotError("Повреждён снимок: активный слот клетки помечен мёртвым");
    }
    if (!Number.isFinite(x[i]) || !Number.isFinite(y[i]) || !Number.isFinite(energy[i])) {
      throw new SnapshotError("Повреждён снимок: нечисловые данные клетки");
    }
    for (let g = 0; g < GENE_COUNT; g++) {
      const def = GENES[g];
      const val = genes[i * GENE_COUNT + g];
      if (val < def.min || val > def.max) {
        throw new SnapshotError("Повреждён снимок: значение гена вне допустимых границ");
      }
    }
    if (x[i] < 0 || x[i] >= params.worldWidth || y[i] < 0 || y[i] >= params.worldHeight) {
      throw new SnapshotError("Повреждён снимок: координаты клетки вне мира");
    }
    if (energy[i] < 0) {
      throw new SnapshotError("Повреждён снимок: отрицательная энергия клетки");
    }
  }

  const capacity = capacityForCount(params.initialCapacity, count);
  const store = createCellStore(capacity);
  store.x.set(x);
  store.y.set(y);
  store.genes.set(genes);
  store.energy.set(energy);
  store.alive.set(alive);
  store.taxCooldown.set(taxCooldown);
  store.count = count;
  return store;
}

/** Декодирует ресурсную сетку и проверяет её размеры и значения */
function parseResources(value: unknown, params: SimParams): ResourceGrid {
  if (!isRecord(value)) {
    throw new SnapshotError("Повреждён снимок: отсутствуют данные ресурсов");
  }

  const width = requireInt(value.width, "resources.width", 1);
  const height = requireInt(value.height, "resources.height", 1);
  if (width !== params.resourceGridWidth || height !== params.resourceGridHeight) {
    throw new SnapshotError("Повреждён снимок: размер сетки ресурсов не соответствует параметрам");
  }

  const data = decodeFloat64(value.data, width * height, "resources.data");
  for (let i = 0; i < data.length; i++) {
    if (!Number.isFinite(data[i]) || data[i] < 0 || data[i] > params.resourceK) {
      throw new SnapshotError("Повреждён снимок: недопустимое значение ресурса");
    }
  }

  return { data, width, height };
}

/**
 * Проверяет историю статистики: длины, непрерывность тиков, технический предел
 * клеток и диапазоны avgAgg; возвращает новую историю.
 */
function parseStats(value: unknown, tick: number): StatsHistory {
  if (!isRecord(value)) {
    throw new SnapshotError("Повреждён снимок: отсутствуют данные статистики");
  }

  const arrays = {} as Record<(typeof STATS_FIELDS)[number], unknown[]>;

  for (const key of STATS_FIELDS) {
    const arr = value[key];
    if (!Array.isArray(arr)) {
      throw new SnapshotError(`Повреждён снимок: stats.${key} не является массивом`);
    }
    arrays[key] = arr;
  }

  const length = arrays.ticks.length;
  if (length > STATS_MAX_LENGTH) {
    throw new SnapshotError("Повреждён снимок: история статистики слишком длинная");
  }
  for (const key of STATS_FIELDS) {
    if (arrays[key].length !== length) {
      throw new SnapshotError("Повреждён снимок: массивы статистики разной длины");
    }
  }

  const expectedLength = Math.min(tick, STATS_MAX_LENGTH);
  if (length !== expectedLength) {
    throw new SnapshotError("Повреждён снимок: длина истории статистики не соответствует tick");
  }

  const stats = createStatsHistory();

  for (let i = 0; i < length; i++) {
    const statTick = requireInt(arrays.ticks[i], `stats.ticks[${i}]`, 0);
    if (i > 0 && statTick !== stats.ticks[i - 1] + 1) {
      throw new SnapshotError("Повреждён снимок: тики статистики идут не подряд");
    }
    const peaceful = requireInt(arrays.peaceful[i], `stats.peaceful[${i}]`, 0);
    const protector = requireInt(arrays.protector[i], `stats.protector[${i}]`, 0);
    const aggressor = requireInt(arrays.aggressor[i], `stats.aggressor[${i}]`, 0);
    if (peaceful + protector + aggressor > MAX_CELLS) {
      throw new SnapshotError("Повреждён снимок: статистика превышает технический предел клеток");
    }
    const avgAgg = requireFinite(arrays.avgAgg[i], `stats.avgAgg[${i}]`);
    if (avgAgg < 0 || avgAgg > 100) {
      throw new SnapshotError("Повреждён снимок: avgAgg вне диапазона 0..100");
    }
    if (peaceful + protector + aggressor === 0 && avgAgg !== 0) {
      throw new SnapshotError("Повреждён снимок: avgAgg должен быть 0 при пустой популяции");
    }

    stats.ticks.push(statTick);
    stats.peaceful.push(peaceful);
    stats.protector.push(protector);
    stats.aggressor.push(aggressor);
    stats.avgAgg.push(avgAgg);
  }

  if (length > 0 && stats.ticks[length - 1] !== tick - 1) {
    throw new SnapshotError("Повреждён снимок: последний тик статистики не соответствует tick");
  }

  return stats;
}

/** Сверяет последнюю точку статистики с восстановленными клетками */
function validateLatestStats(
  stats: StatsHistory,
  cells: CellStore,
  params: SimParams,
): void {
  const length = stats.peaceful.length;
  if (length === 0) return;

  const i = length - 1;
  const counts = countRoles(cells, params);
  if (
    stats.peaceful[i] !== counts.peaceful ||
    stats.protector[i] !== counts.protector ||
    stats.aggressor[i] !== counts.aggressor
  ) {
    throw new SnapshotError("Повреждён снимок: статистика не соответствует клеткам");
  }

  const avgAgg = cells.count > 0 ? counts.totalAgg / cells.count : 0;
  if (Math.abs(stats.avgAgg[i] - avgAgg) > 1e-9) {
    throw new SnapshotError("Повреждён снимок: средняя агрессия не соответствует клеткам");
  }
}

/** Проверяет, что значение — обычный объект, а не массив или null */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Требует конечное число и возвращает его */
function requireFinite(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new SnapshotError(`Повреждён снимок: поле ${field} должно быть конечным числом`);
  }
  return value;
}

/** Требует безопасное целое число в диапазоне [min, max] */
function requireInt(
  value: unknown,
  field: string,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const n = requireFinite(value, field);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new SnapshotError(`Повреждён снимок: недопустимое значение поля ${field}`);
  }
  return n;
}
