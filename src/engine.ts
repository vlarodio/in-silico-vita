import type { SimState } from "./types";
import { render, createResourceImage } from "./render";
import { renderStats } from "./stats";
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
  onFrame: (peaceful: number, protector: number, aggressor: number) => void,
): void {
  const { worldWidth, worldHeight } = state.params;
  const resourceImg = createResourceImage(state.resources, worldWidth, worldHeight);
  const cycle = createTickCycle(state);

  let hoverX: number | null = null;

  statsCanvas.addEventListener("mousemove", (e) => {
    const rect = statsCanvas.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    hoverX = cssX * (statsCanvas.width / rect.width);
  });
  statsCanvas.addEventListener("mouseleave", () => {
    hoverX = null;
  });

  let livePeaceful = 0, liveProtector = 0, liveAggressor = 0;

  /** Один кадр симуляции: сброс, такты, сбор статистики, рендер */
  function tick() {
    if (state.resetRequested) {
      cycle.reset();
    }

    if (state.running && !state.paused) {
      for (let s = 0; s < state.speed; s++) {
        cycle.step();
      }
      const counts = cycle.lastCounts();
      if (counts) {
        livePeaceful = counts.peaceful;
        liveProtector = counts.protector;
        liveAggressor = counts.aggressor;
      }
    }

    onFrame(livePeaceful, liveProtector, liveAggressor);
    render(ctx, state, resourceImg);
    renderStats(statsCtx, cycle.stats, hoverX);
    requestAnimationFrame(tick);
  }
  tick();
}
