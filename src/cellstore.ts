import type { CellStore, SimParams } from "./types";
import type { RandomSource } from "./seeded-random";
import { GENE_COUNT, setGene } from "./genes";

/**
 * Создаёт пустое хранилище клеток.
 * Все типизированные массивы выделяются сразу на capacity элементов
 * и больше не переаллоцируются — это верхняя граница популяции.
 */
export function createCellStore(capacity: number): CellStore {
  return {
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    genes: new Uint8Array(capacity * GENE_COUNT),
    energy: new Float64Array(capacity),
    age: new Uint32Array(capacity),
    alive: new Uint8Array(capacity),
    taxCooldown: new Uint16Array(capacity),
    capacity,
    count: 0,
  };
}

/**
 * Добавляет count новых клеток с заданной агрессивностью.
 * Координаты случайные в пределах мира.
 * Энергия и возраст берутся из params.
 */
export function spawnCells(
  store: CellStore,
  count: number,
  aggression: number,
  params: SimParams,
  rng: RandomSource,
): void {
  let free = store.capacity - store.count;
  if (params.maxPopulation > 0) {
    free = Math.min(free, params.maxPopulation - store.count);
  }
  const limit = Math.max(0, Math.min(count, free));
  for (let i = 0; i < limit; i++) {
    const idx = store.count;
    store.x[idx] = rng.next() * params.worldWidth;
    store.y[idx] = rng.next() * params.worldHeight;
    setGene(store, idx, "aggression", aggression);
    store.energy[idx] = params.initialEnergy;
    store.age[idx] = 0;
    store.alive[idx] = 1;
    store.taxCooldown[idx] = 0;
    store.count++;
  }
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
  store.age[dst] = store.age[src];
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

/**
 * Убивает n случайных живых клеток.
 * Каждая жертва выбирается независимо (random из текущего count),
 * возможны повторные попадания в одну и ту же клетку.
 */
export function killRandomCells(
  store: CellStore,
  n: number,
  rng: RandomSource,
): void {
  for (let i = 0; i < n && store.count > 0; i++) {
    const idx = rng.int(store.count);
    killCell(store, idx);
  }
}

/**
 * Приводит количество живых клеток к target.
 * Новые клетки создаются с нулевой агрессивностью.
 */
export function setCellCount(
  store: CellStore,
  target: number,
  params: SimParams,
  rng: RandomSource,
): void {
  target = Math.max(0, Math.min(target, store.capacity));
  if (target === store.count) return;
  if (target > store.count) {
    spawnCells(store, target - store.count, 0, params, rng);
  } else {
    killRandomCells(store, store.count - target, rng);
  }
}
