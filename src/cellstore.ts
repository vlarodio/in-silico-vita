import { MAX_CELLS, capacityForCount, type CellStore, type SimParams } from "./types";
import type { RandomSource } from "./seeded-random";
import { GENE_COUNT, initGenes } from "./genes";

/**
 * Создаёт пустое хранилище клеток с начальной вместимостью capacity.
 * При заполнении вместимость растёт удвоением через ensureCapacity.
 */
export function createCellStore(capacity: number): CellStore {
  return {
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    genes: new Uint32Array(capacity * GENE_COUNT),
    energy: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    taxCooldown: new Uint16Array(capacity),
    capacity,
    count: 0,
  };
}

/**
 * Увеличивает вместимость хранилища до размера ≥ needed.
 * Ёмкость растёт удвоением, но не выше MAX_CELLS; если needed > MAX_CELLS —
 * бросает RangeError. Выделяет новые массивы и копирует данные, не меняя
 * объект store; при ошибке выделения памяти store остаётся согласованным.
 */
export function ensureCapacity(store: CellStore, needed: number): void {
  if (needed <= store.capacity) return;
  if (needed > MAX_CELLS) {
    throw new RangeError(`Превышен технический предел клеток (${MAX_CELLS})`);
  }

  const newCapacity = capacityForCount(store.capacity, needed);
  const x = new Float64Array(newCapacity);
  const y = new Float64Array(newCapacity);
  const genes = new Uint32Array(newCapacity * GENE_COUNT);
  const energy = new Float64Array(newCapacity);
  const alive = new Uint8Array(newCapacity);
  const taxCooldown = new Uint16Array(newCapacity);

  x.set(store.x);
  y.set(store.y);
  genes.set(store.genes);
  energy.set(store.energy);
  alive.set(store.alive);
  taxCooldown.set(store.taxCooldown);

  store.x = x;
  store.y = y;
  store.genes = genes;
  store.energy = energy;
  store.alive = alive;
  store.taxCooldown = taxCooldown;
  store.capacity = newCapacity;
}

/**
 * Добавляет до count новых клеток с заданной агрессивностью.
 * Координаты случайные в пределах мира.
 * Энергия и гены берутся из params.
 * При заполнении вместимость растёт удвоением; выше MAX_CELLS не добавляет.
 * Возвращает фактически добавленное число клеток.
 */
export function spawnCells(
  store: CellStore,
  count: number,
  aggression: number,
  params: SimParams,
  rng: RandomSource,
): number {
  const requested = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const canAdd = Math.max(0, Math.min(requested, MAX_CELLS - store.count));
  if (canAdd === 0) return 0;

  ensureCapacity(store, store.count + canAdd);
  for (let i = 0; i < canAdd; i++) {
    const idx = store.count;
    store.x[idx] = rng.next() * params.worldWidth;
    store.y[idx] = rng.next() * params.worldHeight;
    initGenes(store, idx, aggression, params);
    store.energy[idx] = params.initialEnergy;
    store.alive[idx] = 1;
    store.taxCooldown[idx] = 0;
    store.count++;
  }
  return canAdd;
}

/**
 * Копирует все поля живой клетки из слота src в слот dst,
 * помечая dst как живую.
 */
function copyLiveCell(store: CellStore, dst: number, src: number): void {
  store.x[dst] = store.x[src];
  store.y[dst] = store.y[src];
  store.genes.copyWithin(dst * GENE_COUNT, src * GENE_COUNT, (src + 1) * GENE_COUNT);
  store.energy[dst] = store.energy[src];
  store.taxCooldown[dst] = store.taxCooldown[src];
  store.alive[dst] = 1;
}

/**
 * Помечает клетку мёртвой без удаления из массива.
 * Используется при отложенном удалении до вызова compactAlive.
 */
export function markDead(store: CellStore, idx: number): void {
  store.alive[idx] = 0;
}

/**
 * Убивает клетку по индексу.
 * Мёртвая клетка меняется местами с последней живой в диапазоне [0..count),
 * и count уменьшается на 1. Активный диапазон остаётся непрерывным.
 */
export function killCell(store: CellStore, idx: number): void {
  if (idx >= store.count || store.alive[idx] === 0) return;
  const last = store.count - 1;
  if (idx !== last) {
    copyLiveCell(store, idx, last);
  }
  markDead(store, last);
  store.count--;
}

/**
 * Уплотняет живые клетки в начало хранилища, сохраняя их порядок.
 * Слоты с alive = 0 удаляются, флаги alive в хвосте сбрасываются, count обновляется.
 */
export function compactAlive(store: CellStore): void {
  let write = 0;
  for (let i = 0; i < store.count; i++) {
    if (store.alive[i] === 0) continue;
    if (write !== i) {
      copyLiveCell(store, write, i);
    }
    write++;
  }
  for (let i = write; i < store.count; i++) {
    markDead(store, i);
  }
  store.count = write;
}
