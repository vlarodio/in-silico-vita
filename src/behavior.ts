import { MAX_CELLS, type CellStore, type SimParams } from "./types";
import type { RandomSource } from "./seeded-random";
import { compactAlive, ensureCapacity, markDead } from "./cellstore";
import { buildSpatialGrid, findNearestCell, type SpatialGrid } from "./grid";
import { GENES, gene, setGene, type GeneDef } from "./genes";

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
  workspace?: SpatialGrid,
): void {
  const {
    attackRadius, taxRadius, taxRate, taxCooldown,
    killAggressorReward, killProtectorReward,
    peacefulMax, protectorMax,
  } = params;

  const grid = buildSpatialGrid(cells, params, workspace);
  const cooldown = Math.min(0xffff, Math.max(0, taxCooldown));
  const alive = cells.alive;
  const energy = cells.energy;
  const taxCooldownArr = cells.taxCooldown;
  const count = cells.count;

  const isProtector = (idx: number): boolean => {
    const a = gene(cells, idx, "aggression");
    return a > peacefulMax && a <= protectorMax;
  };
  const isAggressor = (idx: number): boolean =>
    gene(cells, idx, "aggression") > protectorMax;
  const isNonAggressor = (idx: number): boolean =>
    gene(cells, idx, "aggression") <= protectorMax;

  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;
    const agg = gene(cells, i, "aggression");

    if (agg <= peacefulMax) {
      // Мирная: в «простое» после налога — не платит
      if (taxCooldownArr[i] > 0) {
        taxCooldownArr[i]--;
        continue;
      }
      // Мирная: платит налог ближайшему защитнику
      const target = findNearestCell(
        cells, grid, i, taxRadius, isProtector,
      );
      if (target !== -1) {
        const tax = energy[i] * taxRate / 100;
        energy[i] -= tax;
        energy[target] += tax;
        taxCooldownArr[i] = cooldown;
      }
    } else if (agg <= protectorMax) {
      // Защитник: атакует ближайшего агрессора (> protectorMax)
      const target = findNearestCell(
        cells, grid, i, attackRadius, isAggressor,
      );
      if (target !== -1) {
        resolveFight(cells, i, target, killProtectorReward, killAggressorReward);
      }
    } else {
      // Агрессор: атакует ближайшего мирного или защитника
      const target = findNearestCell(
        cells, grid, i, attackRadius, isNonAggressor,
      );
      if (target !== -1) {
        const targetAgg = gene(cells, target, "aggression");
        if (targetAgg <= peacefulMax) {
          // Мирный — мгновенное убийство
          const reward = energy[target] * killAggressorReward / 100;
          energy[i] += reward;
          markDead(cells, target);
        } else {
          // Защитник — бой по энергии
          resolveFight(cells, i, target, killAggressorReward, killProtectorReward);
        }
      }
    }
  }

  compactAlive(cells);
}

/**
 * Деление клеток.
 * Клетка делится, если energy ≥ её ген divisionThreshold.
 * Доля потомка = divisionSplit / 100. Каждый ген потомка = родительский + мутация
 * (N(0, σ)); σ обычного гена = baseSigma * (mutability родителя / 100),
 * σ гена mutability фиксирована. Новая клетка появляется в той же точке.
 * Вместимость растёт удвоением; при достижении MAX_CELLS деление прекращается.
 */
export function divideCells(
  cells: CellStore,
  rng: RandomSource,
): void {
  const limit = cells.count; // итерируем только тех, кто был до делений
  if (cells.count >= MAX_CELLS) return;

  for (let i = 0; i < limit; i++) {
    if (!cells.alive[i]) continue;
    if (cells.count >= MAX_CELLS) break;
    if (cells.energy[i] < gene(cells, i, "divisionThreshold")) continue;

    ensureCapacity(cells, cells.count + 1);
    const idx = cells.count;
    const parentEnergy = cells.energy[i];
    const childShare = gene(cells, i, "divisionSplit") / 100;
    const parentMutability = gene(cells, i, "mutability");
    cells.x[idx] = cells.x[i];
    cells.y[idx] = cells.y[i];
    cells.energy[i] = parentEnergy * (1 - childShare);
    cells.energy[idx] = parentEnergy * childShare;
    for (const def of GENES) {
      const sigma = "fixedSigma" in def
        ? def.fixedSigma
        : def.baseSigma * (parentMutability / 100);
      setGene(cells, idx, def.id, mutateGene(gene(cells, i, def.id), def, sigma, rng));
    }
    cells.taxCooldown[idx] = 0;
    cells.alive[idx] = 1;
    cells.count++;
  }
}

/**
 * Разрешает бой между атакующим и целью по энергии:
 * проигрывает тот, у кого энергия меньше.
 * При равенстве побеждает атакующий.
 * Победитель получает процент от энергии проигравшего,
 * проигравший помечается мёртвым (alive = 0).
 */
function resolveFight(
  cells: CellStore,
  attackerIdx: number,
  targetIdx: number,
  attackerRewardPct: number,
  targetRewardPct: number,
): void {
  if (cells.energy[attackerIdx] >= cells.energy[targetIdx]) {
    cells.energy[attackerIdx] += cells.energy[targetIdx] * attackerRewardPct / 100;
    markDead(cells, targetIdx);
  } else {
    cells.energy[targetIdx] += cells.energy[attackerIdx] * targetRewardPct / 100;
    markDead(cells, attackerIdx);
  }
}

/**
 * Мутация гена: normal(0, sigma), округление, обрезка в границы гена.
 * Использует метод Бокса–Мюллера.
 */
function mutateGene(
  parent: number,
  def: GeneDef,
  sigma: number,
  rng: RandomSource,
): number {
  const z = rng.normal();
  let child = parent + Math.round(z * sigma);
  if (child < def.min) child = def.min;
  if (child > def.max) child = def.max;
  return child;
}
