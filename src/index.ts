import { effectiveCapacity, type SimState, type SimParams } from "./types";
import type { RandomSource } from "./seeded-random";
import { DEFAULT_PARAMS } from "./params";
import { createCellStore, spawnCells, killRandomCells } from "./cellstore";
import { createResourceGrid } from "./resources";
import { startLoop } from "./engine";
import { createControls } from "./ui";
import { createParamsModal } from "./params-modal";
import { loadStoredParams } from "./params-storage";
import { createRunRandom } from "./seeded-random";
import { clearStatsHistory, createStatsHistory } from "./stats";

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
  params.attackRadius = Math.max(1, params.attackRadius);
  params.taxRadius = Math.max(1, params.taxRadius);
  params.resourceK = Math.max(1, params.resourceK);
  const cells = createCellStore(effectiveCapacity(params));
  const resources = createResourceGrid(
    params.resourceGridWidth,
    params.resourceGridHeight,
    params.resourceK,
  );
  const { rng, activeSeed } = createRunRandom(params.seed);

  const state: SimState = {
    params,
    cells,
    resources,
    stats: createStatsHistory(),
    tick: 0,
    running: false,
    paused: false,
    speed: 1,
    populationVersion: 0,
    rng,
    activeSeed,
  };

  spawnInitial(cells, params, rng);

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

  // Пересоздаёт популяцию, синхронно сбрасывает статистику и ресурсы,
  // а populationVersion сообщает движку о необходимости обновить счётчики
  const applyPopulation = () => {
    const next = createRunRandom(state.params.seed);
    const cap = effectiveCapacity(state.params);
    if (state.cells.capacity !== cap) {
      state.cells = createCellStore(cap);
    }
    const cells = state.cells;
    killRandomCells(cells, cells.count, state.rng);
    state.rng = next.rng;
    state.activeSeed = next.activeSeed;
    spawnInitial(cells, state.params, state.rng);
    clearStatsHistory(state.stats);
    state.resources.data.fill(state.params.resourceK);
    state.populationVersion++;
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
    () => {
      // Подгоняет canvas под размеры мира из загруженного снимка
      canvas.width = state.params.worldWidth;
      canvas.height = state.params.worldHeight;
      syncStatsWidth();
    },
  );

  startLoop(state, ctx, statsCanvas, statsCtx,
    (counts) => controls.updateLiveCounts(counts));

  return state;
}

/** Заполняет хранилище начальной популяцией согласно params */
function spawnInitial(
  cells: ReturnType<typeof createCellStore>,
  params: SimParams,
  rng: RandomSource,
): void {
  spawnCells(cells, params.initialPeacefulCount, params.initialPeacefulAggression, params, rng);
  spawnCells(cells, params.initialProtectorCount, params.initialProtectorAggression, params, rng);
  spawnCells(cells, params.initialAggressorCount, params.initialAggressorAggression, params, rng);
}
