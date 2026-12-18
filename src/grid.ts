import type { CellStore, SimParams } from "./types";

/**
 * Переиспользуемая пространственная сетка клеток.
 * Вместо Map и массивов корзин хранит связные списки в типизированных массивах:
 * heads/tails — начала и концы списков по ключам ячеек, next — следующий индекс
 * клетки в корзине. used хранит только непустые ключи, чтобы очищать их между
 * перестроениями без обхода всей сетки.
 */
export interface SpatialGrid {
  cellSize: number;
  gridW: number;
  gridH: number;
  worldWidth: number;
  worldHeight: number;
  halfWorldWidth: number;
  halfWorldHeight: number;
  heads: Int32Array;
  tails: Int32Array;
  next: Int32Array;
  used: number[];
}

/** Создаёт пустую переиспользуемую пространственную сетку */
export function createSpatialGrid(): SpatialGrid {
  return {
    cellSize: 0,
    gridW: 0,
    gridH: 0,
    worldWidth: 0,
    worldHeight: 0,
    halfWorldWidth: 0,
    halfWorldHeight: 0,
    heads: new Int32Array(0),
    tails: new Int32Array(0),
    next: new Int32Array(0),
    used: [],
  };
}

/**
 * Строит пространственную сетку для быстрого поиска соседей.
 * Мир разбивается на квадратные ячейки со стороной cellSize = max(attackRadius, taxRadius).
 * Ключ = gy * gridW + gx. Порядок клеток в корзинах сохраняется исходным (по индексу),
 * поэтому выбор ближайшего соседа не меняется.
 * Если передана готовая сетка (workspace), она очищается и заполняется заново.
 */
export function buildSpatialGrid(
  cells: CellStore,
  params: SimParams,
  grid: SpatialGrid = createSpatialGrid(),
): SpatialGrid {
  const cellSize = Math.max(params.attackRadius, params.taxRadius);
  const gridW = Math.ceil(params.worldWidth / cellSize);
  const gridH = Math.ceil(params.worldHeight / cellSize);
  const totalBuckets = gridW * gridH;

  grid.cellSize = cellSize;
  grid.gridW = gridW;
  grid.gridH = gridH;
  grid.worldWidth = params.worldWidth;
  grid.worldHeight = params.worldHeight;
  grid.halfWorldWidth = params.worldWidth / 2;
  grid.halfWorldHeight = params.worldHeight / 2;

  if (grid.heads.length !== totalBuckets) {
    grid.heads = new Int32Array(totalBuckets).fill(-1);
    grid.tails = new Int32Array(totalBuckets).fill(-1);
    grid.used.length = 0;
  } else {
    const { heads, tails, used } = grid;
    for (let i = 0; i < used.length; i++) {
      const key = used[i];
      heads[key] = -1;
      tails[key] = -1;
    }
    used.length = 0;
  }

  if (grid.next.length < cells.count) {
    let capacity = grid.next.length > 0 ? grid.next.length : 64;
    while (capacity < cells.count) capacity *= 2;
    grid.next = new Int32Array(capacity);
  }

  const { heads, tails, next, used } = grid;
  const xs = cells.x;
  const ys = cells.y;
  const alive = cells.alive;
  const count = cells.count;

  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;
    const gx = Math.floor(xs[i] / cellSize);
    const gy = Math.floor(ys[i] / cellSize);
    const key = wrapGridKey(gx, gy, gridW, gridH);
    const tail = tails[key];
    if (tail === -1) {
      heads[key] = i;
      used.push(key);
    } else {
      next[tail] = i;
    }
    tails[key] = i;
    next[i] = -1;
  }

  return grid;
}

/**
 * Находит индекс ближайшей живой клетки в радиусе,
 * удовлетворяющей предикату. Обходит корзины сетки напрямую, без
 * промежуточного массива соседей. Возвращает -1 если не найдено.
 */
export function findNearestCell(
  cells: CellStore,
  grid: SpatialGrid,
  cellIdx: number,
  radius: number,
  predicate: (index: number) => boolean,
): number {
  const {
    gridW, gridH, cellSize, heads, next,
    worldWidth, worldHeight, halfWorldWidth, halfWorldHeight,
  } = grid;
  const xs = cells.x;
  const ys = cells.y;
  const alive = cells.alive;
  const cx = xs[cellIdx];
  const cy = ys[cellIdx];
  const radiusSq = radius * radius;

  let gx0 = Math.floor(cx / cellSize);
  let gy0 = Math.floor(cy / cellSize);
  if (gx0 < 0 || gx0 >= gridW) gx0 = ((gx0 % gridW) + gridW) % gridW;
  if (gy0 < 0 || gy0 >= gridH) gy0 = ((gy0 % gridH) + gridH) % gridH;

  const gxMinus = gx0 === 0 ? gridW - 1 : gx0 - 1;
  const gxPlus = gx0 + 1 === gridW ? 0 : gx0 + 1;
  const gyMinus = gy0 === 0 ? gridH - 1 : gy0 - 1;
  const gyPlus = gy0 + 1 === gridH ? 0 : gy0 + 1;

  let bestIdx = -1;
  let bestDistSq = Infinity;

  for (let oy = -1; oy <= 1; oy++) {
    const gy = oy === -1 ? gyMinus : oy === 0 ? gy0 : gyPlus;
    const rowBase = gy * gridW;
    for (let ox = -1; ox <= 1; ox++) {
      const gx = ox === -1 ? gxMinus : ox === 0 ? gx0 : gxPlus;
      let ni = heads[rowBase + gx];
      while (ni !== -1) {
        if (ni !== cellIdx && alive[ni]) {
          let dx = xs[ni] - cx;
          let dy = ys[ni] - cy;
          if (dx < 0) dx = -dx;
          if (dy < 0) dy = -dy;
          if (dx > halfWorldWidth) dx = worldWidth - dx;
          if (dy > halfWorldHeight) dy = worldHeight - dy;
          const distSq = dx * dx + dy * dy;
          if (
            distSq <= radiusSq &&
            distSq < bestDistSq &&
            predicate(ni)
          ) {
            bestDistSq = distSq;
            bestIdx = ni;
          }
        }
        ni = next[ni];
      }
    }
  }

  return bestIdx;
}

/**
 * Тороидальное евклидово расстояние между двумя точками в мире.
 * Учитывает заворот: расстояние через край может быть короче прямого.
 */
export function toroidalDist(
  x1: number, y1: number,
  x2: number, y2: number,
  worldWidth: number, worldHeight: number,
): number {
  let dx = Math.abs(x2 - x1);
  let dy = Math.abs(y2 - y1);
  if (dx > worldWidth / 2) dx = worldWidth - dx;
  if (dy > worldHeight / 2) dy = worldHeight - dy;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Оборачивает координаты ячейки сетки по тору и возвращает линейный ключ */
function wrapGridKey(gx: number, gy: number, gridW: number, gridH: number): number {
  gx = ((gx % gridW) + gridW) % gridW;
  gy = ((gy % gridH) + gridH) % gridH;
  return gy * gridW + gx;
}
