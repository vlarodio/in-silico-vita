import type { ResourceGrid, SimParams } from "./types";

/** Переиспользуемые таблицы и буферы поиска ресурсов */
interface ResourceSearchWorkspace {
  initialized: boolean;
  data: Float64Array;
  gridW: number;
  gridH: number;
  worldWidth: number;
  worldHeight: number;
  halfWorldWidth: number;
  halfWorldHeight: number;
  chemotaxisRadius: number;
  cellW: number;
  cellH: number;
  span: number;
  radiusSq: number;
  centerX: Float64Array;
  centerY: Float64Array;
  /** Завёрнутые gx для позиции окна [gx0 * span + k] */
  wrapX: Int32Array;
  /** Центр завёрнутого столбца для позиции окна */
  winCenterX: Float64Array;
  /** Центр завёрнутой строки для позиции окна */
  winCenterY: Float64Array;
  /** gy * gridW для позиции окна */
  winRowBase: Int32Array;
  dxSq: Float64Array;
  dySq: Float64Array;
}

/** Координаты найденной ресурсной цели (переиспользуемый буфер вызывающего) */
export interface ResourceSearchTarget {
  x: number;
  y: number;
}

/** Модуль поиска богатейшей ресурсной ячейки в радиусе хемотаксиса */
export interface ResourceSearch {
  /** Готовит таблицы под текущие ресурсы и параметры (вызывается раз за фазу) */
  prepare(resources: ResourceGrid, params: SimParams): void;
  /**
   * Ищет самую богатую ресурсную ячейку в радиусе chemotaxisRadius.
   * При успехе записывает её координаты в out и возвращает true.
   */
  findRichest(x: number, y: number, out: ResourceSearchTarget): boolean;
}

function createResourceSearchWorkspace(): ResourceSearchWorkspace {
  return {
    initialized: false,
    data: new Float64Array(0),
    gridW: 0,
    gridH: 0,
    worldWidth: 0,
    worldHeight: 0,
    halfWorldWidth: 0,
    halfWorldHeight: 0,
    chemotaxisRadius: 0,
    cellW: 0,
    cellH: 0,
    span: 0,
    radiusSq: 0,
    centerX: new Float64Array(0),
    centerY: new Float64Array(0),
    wrapX: new Int32Array(0),
    winCenterX: new Float64Array(0),
    winCenterY: new Float64Array(0),
    winRowBase: new Int32Array(0),
    dxSq: new Float64Array(0),
    dySq: new Float64Array(0),
  };
}

/** Создаёт переиспользуемый поиск ресурсов */
export function createResourceSearch(): ResourceSearch {
  const ws = createResourceSearchWorkspace();

  return {
    prepare(resources: ResourceGrid, params: SimParams): void {
      prepareResourceSearch(ws, params);
      ws.data = resources.data;
    },
    findRichest(x: number, y: number, out: ResourceSearchTarget): boolean {
      const key = findRichestResourceCell(x, y, ws);
      if (key === -1) return false;
      out.x = ws.centerX[key % ws.gridW];
      out.y = ws.centerY[(key / ws.gridW) | 0];
      return true;
    },
  };
}

/**
 * Подготавливает геометрические таблицы поиска ресурсов.
 * Перестраивает их только при изменении размеров мира, сетки или радиуса;
 * иначе переиспользует ранее выделенные массивы.
 */
function prepareResourceSearch(
  ws: ResourceSearchWorkspace,
  params: SimParams,
): void {
  const {
    worldWidth, worldHeight,
    resourceGridWidth: gridW, resourceGridHeight: gridH,
    chemotaxisRadius,
  } = params;

  if (
    ws.initialized &&
    ws.gridW === gridW &&
    ws.gridH === gridH &&
    ws.worldWidth === worldWidth &&
    ws.worldHeight === worldHeight &&
    ws.chemotaxisRadius === chemotaxisRadius
  ) {
    return;
  }

  const cellW = worldWidth / gridW;
  const cellH = worldHeight / gridH;
  const range = Math.ceil(chemotaxisRadius / Math.min(cellW, cellH));
  const span = range * 2 + 1;

  const centerX = new Float64Array(gridW);
  for (let gx = 0; gx < gridW; gx++) {
    centerX[gx] = (gx + 0.5) * cellW;
  }
  const centerY = new Float64Array(gridH);
  for (let gy = 0; gy < gridH; gy++) {
    centerY[gy] = (gy + 0.5) * cellH;
  }

  const wrapX = new Int32Array(gridW * span);
  const winCenterX = new Float64Array(gridW * span);
  for (let gx = 0; gx < gridW; gx++) {
    for (let k = 0; k < span; k++) {
      const offset = gx + k - range;
      const wrapped = ((offset % gridW) + gridW) % gridW;
      const pos = gx * span + k;
      wrapX[pos] = wrapped;
      winCenterX[pos] = centerX[wrapped];
    }
  }
  const winCenterY = new Float64Array(gridH * span);
  const winRowBase = new Int32Array(gridH * span);
  for (let gy = 0; gy < gridH; gy++) {
    for (let k = 0; k < span; k++) {
      const offset = gy + k - range;
      const wrapped = ((offset % gridH) + gridH) % gridH;
      const pos = gy * span + k;
      winCenterY[pos] = centerY[wrapped];
      winRowBase[pos] = wrapped * gridW;
    }
  }

  ws.initialized = true;
  ws.gridW = gridW;
  ws.gridH = gridH;
  ws.worldWidth = worldWidth;
  ws.worldHeight = worldHeight;
  ws.halfWorldWidth = worldWidth / 2;
  ws.halfWorldHeight = worldHeight / 2;
  ws.chemotaxisRadius = chemotaxisRadius;
  ws.cellW = cellW;
  ws.cellH = cellH;
  ws.span = span;
  ws.radiusSq = chemotaxisRadius * chemotaxisRadius;
  ws.centerX = centerX;
  ws.centerY = centerY;
  ws.wrapX = wrapX;
  ws.winCenterX = winCenterX;
  ws.winCenterY = winCenterY;
  ws.winRowBase = winRowBase;
  ws.dxSq = new Float64Array(span);
  ws.dySq = new Float64Array(span);
}

/**
 * Находит линейный индекс самой богатой ресурсной ячейки в радиусе
 * chemotaxisRadius от точки (x,y). Возвращает -1 если ресурсов нет.
 * Для клетки один раз считает квадраты расстояний по строкам и столбцам
 * окна, затем перебирает кандидатов только внутри круга радиуса.
 */
function findRichestResourceCell(
  x: number, y: number,
  ctx: ResourceSearchWorkspace,
): number {
  const {
    data, gridW, gridH, cellW, cellH, span,
    radiusSq, worldWidth, worldHeight,
    halfWorldWidth, halfWorldHeight,
    wrapX, winCenterX, winCenterY, winRowBase, dxSq, dySq,
  } = ctx;

  const rawGx0 = Math.floor(x / cellW);
  const rawGy0 = Math.floor(y / cellH);
  const gx0 = rawGx0 >= 0 && rawGx0 < gridW
    ? rawGx0
    : ((rawGx0 % gridW) + gridW) % gridW;
  const gy0 = rawGy0 >= 0 && rawGy0 < gridH
    ? rawGy0
    : ((rawGy0 % gridH) + gridH) % gridH;
  const xBase = gx0 * span;
  const yBase = gy0 * span;

  for (let k = 0; k < span; k++) {
    let dx = winCenterX[xBase + k] - x;
    if (dx < 0) dx = -dx;
    if (dx > halfWorldWidth) dx = worldWidth - dx;
    dxSq[k] = dx * dx;

    let dy = winCenterY[yBase + k] - y;
    if (dy < 0) dy = -dy;
    if (dy > halfWorldHeight) dy = worldHeight - dy;
    dySq[k] = dy * dy;
  }

  let bestVal = -1;
  let bestDistSq = Infinity;
  let bestKey = -1;

  for (let ky = 0; ky < span; ky++) {
    const ddySq = dySq[ky];
    if (ddySq > radiusSq) continue;
    const rowBase = winRowBase[yBase + ky];

    for (let kx = 0; kx < span; kx++) {
      const distSq = dxSq[kx] + ddySq;
      if (distSq > radiusSq) continue;
      const gx = wrapX[xBase + kx];
      const val = data[rowBase + gx];
      if (val > bestVal || (val === bestVal && distSq < bestDistSq)) {
        bestVal = val;
        bestDistSq = distSq;
        bestKey = rowBase + gx;
      }
    }
  }

  if (bestVal <= 0) return -1;
  return bestKey;
}
