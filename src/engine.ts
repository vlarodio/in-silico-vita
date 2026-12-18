import type { SimState } from "./types";
import { render, createResourceImage } from "./render";
import { countRoles, renderStats, type RoleCounts } from "./stats";
import { createTickCycle } from "./tick-cycle";

/**
 * Запускает главный цикл симуляции через requestAnimationFrame.
 *
 * Каждый кадр (если running && !paused) выполняет speed тактов ядра
 * (движение → метаболизм → реген ресурсов → взаимодействия → деление →
 * инфекции → сбор статистики). Затем вызывает onFrame для обновления UI
 * и отрисовывает основной canvas и график.
 */
export function startLoop(
  state: SimState,
  ctx: CanvasRenderingContext2D,
  statsCanvas: HTMLCanvasElement,
  statsCtx: CanvasRenderingContext2D,
  onFrame: (counts: RoleCounts) => void,
  onError: (err: unknown) => void,
): void {
  const cycle = createTickCycle(state);
  let resourceImg = createResourceImage(
    state.resources,
    state.params.worldWidth,
    state.params.worldHeight,
  );
  // Кеш параметров ресурсной картинки: пересоздаётся после загрузки снимка
  let resourceGrid = state.resources;
  let resourceWorldWidth = state.params.worldWidth;
  let resourceWorldHeight = state.params.worldHeight;

  // Кеш live-счётчиков: обновляется после такта или замены популяции
  let countedCells = state.cells;
  let countedVersion = state.populationVersion;
  let counts: RoleCounts = countRoles(countedCells, state.params);

  let hoverX: number | null = null;
  // Отрисовка выполняется только при изменениях (первый кадр — тоже)
  let dirty = true;
  let drawnHoverX: number | null = null;
  let drawnStatsWidth = -1;

  statsCanvas.addEventListener("mousemove", (e) => {
    const rect = statsCanvas.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    hoverX = cssX * (statsCanvas.width / rect.width);
  });
  statsCanvas.addEventListener("mouseleave", () => {
    hoverX = null;
  });

  /** Один кадр симуляции: такты, сбор статистики, рендер */
  function tick() {
    let stepped = false;
    if (state.running && !state.paused) {
      try {
        for (let s = 0; s < state.speed; s++) {
          cycle.step();
        }
        stepped = true;
      } catch (err) {
        state.running = false;
        onError(err);
        dirty = true;
      }
    }

    if (
      stepped ||
      countedCells !== state.cells ||
      countedVersion !== state.populationVersion
    ) {
      countedCells = state.cells;
      countedVersion = state.populationVersion;
      dirty = true;
      // После такта берём готовый срез статистики, иначе считаем по клеткам
      const len = state.stats.peaceful.length;
      if (stepped && len > 0) {
        const i = len - 1;
        counts = {
          peaceful: state.stats.peaceful[i],
          protector: state.stats.protector[i],
          aggressor: state.stats.aggressor[i],
        };
      } else {
        counts = countRoles(countedCells, state.params);
      }
    }

    if (
      resourceGrid !== state.resources ||
      resourceWorldWidth !== state.params.worldWidth ||
      resourceWorldHeight !== state.params.worldHeight
    ) {
      resourceGrid = state.resources;
      resourceWorldWidth = state.params.worldWidth;
      resourceWorldHeight = state.params.worldHeight;
      resourceImg = createResourceImage(
        resourceGrid,
        resourceWorldWidth,
        resourceWorldHeight,
      );
      dirty = true;
    }

    if (hoverX !== drawnHoverX || statsCanvas.width !== drawnStatsWidth) {
      dirty = true;
    }

    if (dirty) {
      onFrame(counts);
      render(ctx, state, resourceImg);
      renderStats(statsCtx, state.stats, hoverX);
      drawnHoverX = hoverX;
      drawnStatsWidth = statsCanvas.width;
      dirty = false;
    }
    requestAnimationFrame(tick);
  }
  tick();
}
