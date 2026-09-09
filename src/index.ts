import type { SimState, SimParams } from "./types";
import { DEFAULT_PARAMS } from "./params";
import { createCellStore, spawnCells, killRandomCells } from "./cellstore";
import { createResourceGrid } from "./resources";
import { startLoop } from "./engine";
import { createControls } from "./ui";
import { createParamsModal } from "./params-modal";
import { loadStoredParams } from "./params-storage";

/**
 * Точка входа пакета.
 * Создаёт canvas, ресурсную сетку, клетки, панель управления и
 * запускает главный цикл симуляции внутри переданного HTML-элемента.
 *
 * @param container — DOM-элемент, в который монтируются canvas и управление
 * @param options   — частичное переопределение параметров (сливается с DEFAULT_PARAMS)
 * @returns Объект состояния симуляции (можно использовать для внешнего управления)
 */
export function createSimulation(
  container: HTMLElement,
  options?: Partial<SimParams>,
): SimState {
  const params: SimParams = { ...DEFAULT_PARAMS };
  loadStoredParams(params);
  Object.assign(params, options);
  let cells = createCellStore(effectiveCapacity(params));
  const resources = createResourceGrid(
    params.resourceGridWidth,
    params.resourceGridHeight,
    params.resourceK,
  );

  const state: SimState = {
    params,
    cells,
    resources,
    tick: 0,
    running: false,
    paused: false,
    speed: 1,
    resetRequested: false,
  };

  spawnInitial(cells, params);

  const canvas = document.createElement("canvas");
  canvas.width = params.worldWidth;
  canvas.height = params.worldHeight;
  canvas.style.display = "block";
  canvas.style.maxWidth = "100%";
  canvas.style.height = "auto";
  container.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;

  const statsCanvas = document.createElement("canvas");
  statsCanvas.height = 100;
  statsCanvas.style.display = "block";
  statsCanvas.style.width = "100%";
  statsCanvas.style.marginTop = "4px";
  statsCanvas.style.cursor = "crosshair";
  container.appendChild(statsCanvas);
  const statsCtx = statsCanvas.getContext("2d")!;

  // Синхронизация ширины stats-канваса с отображаемой шириной основного
  const syncStatsWidth = () => {
    statsCanvas.width = Math.floor(canvas.getBoundingClientRect().width);
  };
  syncStatsWidth();
  new ResizeObserver(syncStatsWidth).observe(canvas);

  const modal = createParamsModal(container, state);

  // Пересоздаёт популяцию: при изменении лимита хранилище выделяется заново
  const applyPopulation = () => {
    const cap = effectiveCapacity(state.params);
    if (cells.capacity !== cap) {
      cells = createCellStore(cap);
      state.cells = cells;
    }
    killRandomCells(cells, cells.count);
    spawnInitial(cells, state.params);
    state.resetRequested = true;
  };

  const controls = createControls(
    container, state,
    (peaceful, protector, aggressor) => {
      // Start
      state.params.initialPeacefulCount = peaceful;
      state.params.initialProtectorCount = protector;
      state.params.initialAggressorCount = aggressor;
      state.running = false;
      state.paused = false;
      state.tick = 0;
      applyPopulation();
      state.running = true;
    },
    () => {
      // Stop: пересоздаёт популяцию с текущими параметрами
      state.running = false;
      state.paused = false;
      state.tick = 0;
      applyPopulation();
    },
    () => modal.open(),
  );

  startLoop(state, ctx, statsCanvas, statsCtx,
    (p, r, a) => controls.updateLiveCounts(p, r, a));

  return state;
}

/** Заполняет хранилище начальной популяцией согласно params */
function spawnInitial(cells: ReturnType<typeof createCellStore>, params: SimParams): void {
  spawnCells(cells, params.initialPeacefulCount, params.initialPeacefulAggression, params);
  spawnCells(cells, params.initialProtectorCount, params.initialProtectorAggression, params);
  spawnCells(cells, params.initialAggressorCount, params.initialAggressorAggression, params);
}

/** Ёмкость хранилища: покрывает и API-параметр, и заданный лимит */
function effectiveCapacity(params: SimParams): number {
  return Math.max(params.maxCellCount, params.maxPopulation);
}
