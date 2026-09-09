import type { CellStore, SimParams } from "./types";
import { killCell } from "./cellstore";
import { buildSpatialGrid, findNeighbors, toroidalDist } from "./grid";

/**
 * Обрабатывает взаимодействия между клетками: налог и атаки.
 *
 * Мирные (aggression ≤ peacefulMax):
 *   находят ближайшего защитника в taxRadius и отдают taxRate % своей энергии.
 *   После уплаты не платят и невидимы для защитников в течение taxCooldown тактов.
 * Защитники (peacefulMax < aggression ≤ protectorMax):
 *   атакуют ближайшего агрессора (aggression > protectorMax) в attackRadius.
 *   При убийстве получают killProtectorReward % энергии убитого агрессора.
 * Агрессоры (aggression > protectorMax):
 *   атакуют ближайшего мирного или защитника (других красных не трогают) в attackRadius.
 *   Мирного убивают мгновенно, с защитником дерутся по энергии.
 *   При убийстве получают killAggressorReward % энергии убитой клетки.
 */
export function handleInteractions(
  cells: CellStore,
  params: SimParams,
): void {
  const {
    attackRadius, taxRadius, taxRate, taxCooldown,
    killAggressorReward, killProtectorReward,
    peacefulMax, protectorMax,
    worldWidth, worldHeight,
  } = params;

  const grid = buildSpatialGrid(cells, params);
  const cellSize = Math.max(attackRadius, taxRadius);

  for (let i = 0; i < cells.count; i++) {
    if (!cells.alive[i]) continue;
    const agg = cells.aggression[i];

    if (agg <= peacefulMax) {
      // Мирная: в «простое» после налога — не платит
      if (cells.taxCooldown[i] > 0) {
        cells.taxCooldown[i]--;
        continue;
      }
      // Мирная: платит налог ближайшему защитнику
      const target = findNearest(
        cells, grid, i, taxRadius, params, cellSize,
        (a) => a > peacefulMax && a <= protectorMax,
      );
      if (target !== -1) {
        const tax = cells.energy[i] * taxRate / 100;
        cells.energy[i] -= tax;
        cells.energy[target] += tax;
        cells.taxCooldown[i] = taxCooldown;
      }
    } else if (agg <= protectorMax) {
      // Защитник: атакует ближайшего агрессора (> protectorMax)
      const target = findNearest(
        cells, grid, i, attackRadius, params, cellSize,
        (a) => a > protectorMax,
      );
      if (target !== -1) {
        const attackerWon = resolveFight(cells, i, target, killProtectorReward, killAggressorReward);
        if (!attackerWon) { i--; continue; }
        if (target <= i) i--;
      }
    } else {
      // Агрессор: атакует ближайшего мирного или защитника
      const target = findNearest(
        cells, grid, i, attackRadius, params, cellSize,
        (a) => a <= protectorMax,
      );
      if (target !== -1) {
        const targetAgg = cells.aggression[target];
        if (targetAgg <= peacefulMax) {
          // Мирный — мгновенное убийство
          const reward = cells.energy[target] * killAggressorReward / 100;
          cells.energy[i] += reward;
          killCell(cells, target);
        } else {
          // Защитник — бой по энергии
          const attackerWon = resolveFight(cells, i, target, killAggressorReward, killProtectorReward);
          if (!attackerWon) { i--; continue; }
        }
        if (target <= i) i--;
      }
    }
  }
}

/**
 * Деление клеток.
 * Клетка делится, если energy ≥ energyDiv и age ≥ minDivisionAge.
 * Энергия делится пополам. Дочерняя aggression = родительская + мутация
 * (нормальное распределение N(0, σ), обрезка в [0, 100]).
 * Новая клетка появляется в той же точке, возраст 0.
 */
export function divideCells(cells: CellStore, params: SimParams): void {
  const { energyDiv, minDivisionAge, mutationSigma } = params;
  const limit = cells.count; // итерируем только тех, кто был до делений
  const cap = params.maxPopulation > 0
    ? Math.min(params.maxPopulation, cells.capacity)
    : cells.capacity;

  for (let i = 0; i < limit && cells.count < cap; i++) {
    if (!cells.alive[i]) continue;
    if (cells.energy[i] < energyDiv) continue;
    if (cells.age[i] < minDivisionAge) continue;

    const idx = cells.count;
    cells.x[idx] = cells.x[i];
    cells.y[idx] = cells.y[i];
    cells.energy[i] /= 2;
    cells.energy[idx] = cells.energy[i];
    cells.age[idx] = 0;
    cells.aggression[idx] = mutateAggression(cells.aggression[i], mutationSigma);
    cells.taxCooldown[idx] = 0;
    cells.alive[idx] = 1;
    cells.count++;
  }
}

/**
 * Возвращает индекс ближайшей клетки в радиусе, удовлетворяющей предикату.
 * Если подходящих нет — возвращает -1.
 */
function findNearest(
  cells: CellStore,
  grid: Map<number, number[]>,
  cellIdx: number,
  radius: number,
  params: SimParams,
  cellSize: number,
  predicate: (aggression: number) => boolean,
): number {
  const { worldWidth, worldHeight } = params;
  const neighbors = findNeighbors(cells, grid, cellIdx, radius, params, cellSize);

  let bestIdx = -1;
  let bestDist = Infinity;

  for (const ni of neighbors) {
    if (!predicate(cells.aggression[ni])) continue;
    const d = toroidalDist(
      cells.x[cellIdx], cells.y[cellIdx],
      cells.x[ni], cells.y[ni],
      worldWidth, worldHeight,
    );
    if (d < bestDist) {
      bestDist = d;
      bestIdx = ni;
    }
  }

  return bestIdx;
}

/**
 * Разрешает бой между атакующим и целью по энергии:
 * проигрывает тот, у кого энергия меньше.
 * При равенстве побеждает атакующий.
 * Победитель получает процент от энергии проигравшего,
 * проигравший умирает. Возвращает true если атакующий выжил.
 */
function resolveFight(
  cells: CellStore,
  attackerIdx: number,
  targetIdx: number,
  attackerRewardPct: number,
  targetRewardPct: number,
): boolean {
  if (cells.energy[attackerIdx] >= cells.energy[targetIdx]) {
    cells.energy[attackerIdx] += cells.energy[targetIdx] * attackerRewardPct / 100;
    killCell(cells, targetIdx);
    return true;
  } else {
    cells.energy[targetIdx] += cells.energy[attackerIdx] * targetRewardPct / 100;
    killCell(cells, attackerIdx);
    return false;
  }
}

/**
 * Мутация агрессивности: normal(0, sigma), округление, обрезка в [0, 100].
 * Использует метод Бокса–Мюллера.
 */
function mutateAggression(parent: number, sigma: number): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  let child = parent + Math.round(z * sigma);
  if (child < 0) child = 0;
  if (child > 100) child = 100;
  return child;
}
