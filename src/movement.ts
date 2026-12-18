import type { CellStore, ResourceGrid, SimParams } from "./types";
import type { RandomSource } from "./seeded-random";
import { wrap } from "./types";
import {
  buildSpatialGrid,
  createSpatialGrid,
  findNearestCell,
  type SpatialGrid,
} from "./grid";
import {
  createResourceSearch,
  type ResourceSearch,
  type ResourceSearchTarget,
} from "./resource-search";
import { gene } from "./genes";

/** Вес хемотаксиса: 30% к цели, 70% случайно */
const CHEMOTAXIS_BIAS = 0.3;

/** Рабочие буферы фазы движения, переиспользуемые между тактами */
export interface MovementWorkspace {
  grid: SpatialGrid;
  resourceSearch: ResourceSearch;
}

/** Создаёт буферы для moveCells, чтобы переиспользовать их между тактами */
export function createMovementWorkspace(): MovementWorkspace {
  return {
    grid: createSpatialGrid(),
    resourceSearch: createResourceSearch(),
  };
}

/**
 * Перемещает каждую живую клетку и вычитает energyMoveCost.
 *
 * Мирные (зелёные): хемотаксис к богатейшей ресурсной ячейке.
 * Защитники (синие): 1) к агрессорам, 2) к мирным, 3) к еде.
 * Агрессоры (красные): 1) к мирным, 2) к еде, синих игнорируют.
 *
 * workspace — необязательные переиспользуемые буферы фазы.
 */
export function moveCells(
  cells: CellStore,
  resources: ResourceGrid,
  params: SimParams,
  rng: RandomSource,
  workspace?: MovementWorkspace,
): void {
  const { worldWidth, worldHeight, baseSpeed, energyMoveCost } = params;
  const ws = workspace ?? createMovementWorkspace();
  const grid = params.chemotaxisRadius > 0
    ? buildSpatialGrid(cells, params, ws.grid)
    : null;
  const resourceSearch = ws.resourceSearch;
  resourceSearch.prepare(resources, params);
  const foodTarget: ResourceSearchTarget = { x: 0, y: 0 };

  const xs = cells.x;
  const ys = cells.y;
  const alive = cells.alive;
  const energy = cells.energy;
  const count = cells.count;

  const isAggressor = (idx: number): boolean =>
    gene(cells, idx, "aggression") > params.protectorMax;
  const isPeaceful = (idx: number): boolean =>
    gene(cells, idx, "aggression") <= params.peacefulMax;
  const isVisiblePeaceful = (idx: number): boolean =>
    gene(cells, idx, "aggression") <= params.peacefulMax &&
    cells.taxCooldown[idx] === 0;

  // Для каждой живой клетки: выбираем цель по приоритетам, смешиваем
  // случайное направление с направлением на цель, делаем шаг.
  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;
    const x = xs[i];
    const y = ys[i];
    const agg = gene(cells, i, "aggression");

    let angle = rng.next() * Math.PI * 2;
    let tx: number | null = null;
    let ty: number | null = null;
    let needsFood = false;

    if (agg <= params.peacefulMax) {
      // Зелёный: только к еде
      needsFood = true;
    } else if (agg <= params.protectorMax && grid) {
      // Синий: приоритет 1) агрессор → 2) мирный (кроме «невидимых») → 3) еда
      const aggro = findNearestCell(
        cells, grid, i, params.chemotaxisRadius, isAggressor,
      );
      if (aggro !== -1) {
        tx = xs[aggro]; ty = ys[aggro];
      } else {
        const peaceful = findNearestCell(
          cells, grid, i, params.chemotaxisRadius, isVisiblePeaceful,
        );
        if (peaceful !== -1) {
          tx = xs[peaceful]; ty = ys[peaceful];
        } else {
          needsFood = true;
        }
      }
    } else if (grid) {
      // Красный: приоритет 1) мирный → 2) еда, синих игнорирует
      const peaceful = findNearestCell(
        cells, grid, i, params.chemotaxisRadius, isPeaceful,
      );
      if (peaceful !== -1) {
        tx = xs[peaceful]; ty = ys[peaceful];
      } else {
        needsFood = true;
      }
    }

    if (needsFood && resourceSearch.findRichest(x, y, foodTarget)) {
      tx = foodTarget.x;
      ty = foodTarget.y;
    }

    // Если цель найдена — сместить случайный угол в её сторону
    if (tx !== null) {
      angle = biasAngle(
        angle, x, y, tx, ty!, worldWidth, worldHeight,
      );
    }

    const dx = Math.cos(angle) * baseSpeed;
    const dy = Math.sin(angle) * baseSpeed;
    xs[i] = wrap(worldWidth, x + dx);
    ys[i] = wrap(worldHeight, y + dy);
    energy[i] -= energyMoveCost;
  }
}

/** Кратчайшая знаковая разница координат на торе: [−size/2, size/2) */
function wrapSigned(delta: number, size: number): number {
  return ((delta + size / 2) % size + size) % size - size / 2;
}

/**
 * Смешивает случайный угол с направлением на цель.
 * Берёт долю CHEMOTAXIS_BIAS от угла к цели, остальное — случайность.
 * Корректно обрабатывает переход через ±π и через шов тора.
 */
function biasAngle(
  randomAngle: number,
  x: number, y: number,
  tx: number, ty: number,
  worldWidth: number,
  worldHeight: number,
): number {
  const dx = wrapSigned(tx - x, worldWidth);
  const dy = wrapSigned(ty - y, worldHeight);
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - randomAngle;
  // нормализация разницы в [−π, π]
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return randomAngle + diff * CHEMOTAXIS_BIAS;
}
