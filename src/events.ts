import type { CellStore, SimParams } from "./types";
import type { RandomSource } from "./seeded-random";
import { gene, setGene } from "./genes";

/**
 * Внешние возмущения — «инфекции».
 * Раз в infectionInterval тактов случайно выбираются infectionCount клеток;
 * каждая выбранная клетка получает скачок aggression на infectionDelta
 * (результат округляется и ограничивается диапазоном 0..100). Одну и ту же
 * клетку могут выбрать несколько раз — она получит скачок за каждый выбор.
 * Моделирует горизонтальный перенос генов или вирусную трансформацию.
 */
export function applyInfections(
  cells: CellStore,
  params: SimParams,
  tick: number,
  rng: RandomSource,
): void {
  if (params.infectionInterval <= 0) return;
  if (tick % params.infectionInterval !== 0) return;

  for (let i = 0; i < params.infectionCount && cells.count > 0; i++) {
    const idx = rng.int(cells.count);
    setGene(cells, idx, "aggression", gene(cells, idx, "aggression") + params.infectionDelta);
  }
}
