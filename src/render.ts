import type { ResourceGrid, SimState } from "./types";
import { gene } from "./genes";

/** Радиус кружка клетки в пикселях */
const CELL_RADIUS = 2;

/** Цвет фона canvas (между ячейками сетки) */
const BG_COLOR = "#111";

/** Порядок байтов платформы для упаковки RGBA в одно 32-битное число */
const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/** Ограничивает значение канала до 0..255, как Uint8ClampedArray (NaN → 0) */
function clampByte(value: number): number {
  if (!(value > 0)) return 0;
  return value >= 255 ? 255 : value;
}

/**
 * Отрисовывает один кадр:
 *   1. Ресурсный фон (зеленовато-серая сетка)
 *   2. Клетки поверх: кружки, цвет HSL(120 * (1 − aggression/100))
 */
export function render(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  resourceImg: ImageData,
): void {
  const { worldWidth, worldHeight } = state.params;

  // Ресурсный фон
  updateResourceImage(state.resources, state.params, resourceImg);
  ctx.putImageData(resourceImg, 0, 0);

  // Клетки
  const { cells } = state;
  const { peacefulMax, protectorMax } = state.params;
  for (let i = 0; i < cells.count; i++) {
    if (!cells.alive[i]) continue;
    const agg = gene(cells, i, "aggression");
    if (agg <= peacefulMax) {
      ctx.fillStyle = "hsl(120, 70%, 50%)";       // зелёный — мирная
    } else if (agg <= protectorMax) {
      ctx.fillStyle = "hsl(240, 70%, 50%)";       // синий   — защитник
    } else {
      ctx.fillStyle = "hsl(0, 70%, 50%)";         // красный — агрессор
    }
    ctx.beginPath();
    ctx.arc(cells.x[i], cells.y[i], CELL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Создаёт ImageData нужного размера для ресурсного фона.
 * Вызывается один раз при инициализации рендера.
 */
export function createResourceImage(
  resourceGrid: ResourceGrid,
  worldWidth: number,
  worldHeight: number,
): ImageData {
  const offscreen = new OffscreenCanvas(worldWidth, worldHeight);
  const octx = offscreen.getContext("2d")!;
  return octx.createImageData(worldWidth, worldHeight);
}

/**
 * Заполняет ImageData значениями из ресурсной сетки.
 * Каждая ячейка сетки растягивается на блок пикселей:
 *   cellW = worldWidth  / gridWidth
 *   cellH = worldHeight / gridHeight
 * Цвет упаковывается в 32 бита, строка ресурсной сетки собирается в шаблон
 * и копируется в нужные строки ImageData целиком.
 */
export function updateResourceImage(
  grid: ResourceGrid,
  params: { resourceK: number; worldWidth: number; worldHeight: number },
  img: ImageData,
): void {
  const { resourceK, worldWidth, worldHeight } = params;
  const cellW = worldWidth / grid.width;
  const cellH = worldHeight / grid.height;
  const pixels = new Uint32Array(
    img.data.buffer,
    img.data.byteOffset,
    worldWidth * worldHeight,
  );
  const rowPattern = new Uint32Array(worldWidth);

  for (let gy = 0; gy < grid.height; gy++) {
    const rowBase = gy * grid.width;
    for (let gx = 0; gx < grid.width; gx++) {
      const val = grid.data[rowBase + gx] / resourceK;
      // зеленовато-серый: R и B чуть ниже G
      const r = clampByte(Math.floor(val * 30));
      const g = clampByte(Math.floor(val * 50));
      const b = clampByte(Math.floor(val * 25));
      const packed = LITTLE_ENDIAN
        ? r | (g << 8) | (b << 16) | 0xff000000
        : (r << 24) | (g << 16) | (b << 8) | 0xff;

      const col0 = Math.floor(gx * cellW);
      const col1 = Math.floor((gx + 1) * cellW);
      if (col1 > col0) rowPattern.fill(packed, col0, col1);
    }

    const row0 = Math.floor(gy * cellH);
    const row1 = Math.floor((gy + 1) * cellH);
    for (let row = row0; row < row1; row++) {
      pixels.set(rowPattern, row * worldWidth);
    }
  }
}
