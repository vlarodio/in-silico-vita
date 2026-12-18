import type { SimState } from "./types";
import { moveCells, createMovementWorkspace } from "./movement";
import { metabolize } from "./metabolism";
import { regen } from "./resources";
import { handleInteractions, divideCells } from "./behavior";
import { applyInfections } from "./events";
import { collectStats } from "./stats";

export interface TickCycle {
  step(): void;
}

/**
 * Цикл одного такта симуляции: упорядоченные фазы.
 * Не зависит от DOM и отрисовки.
 */
export function createTickCycle(state: SimState): TickCycle {
  const workspace = createMovementWorkspace();

  return {
    step(): void {
      const { cells, resources, params, rng } = state;
      moveCells(cells, resources, params, rng, workspace);
      metabolize(cells, resources, params);
      regen(resources, params.resourceRegenRate, params.resourceK);
      handleInteractions(cells, params, workspace.grid);
      divideCells(cells, rng);
      applyInfections(cells, params, state.tick, rng);
      collectStats(state.stats, state);
      state.tick++;
    },
  };
}
