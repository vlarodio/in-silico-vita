import type { SimState } from "./types";
import { moveCells } from "./movement";
import { metabolize } from "./metabolism";
import { regen } from "./resources";
import { handleInteractions, divideCells } from "./behavior";
import { applyInfections } from "./events";
import { collectStats, createStatsHistory, type StatsHistory } from "./stats";

export interface TickCounts {
  peaceful: number;
  protector: number;
  aggressor: number;
}

export interface TickCycle {
  readonly stats: StatsHistory;
  step(): void;
  reset(): void;
  lastCounts(): TickCounts | null;
}

/**
 * Цикл одного такта симуляции: упорядоченные фазы, сброс ресурсов/статистики
 * и доступ к последним счётчикам. Не зависит от DOM и отрисовки.
 */
export function createTickCycle(state: SimState): TickCycle {
  const stats = createStatsHistory();

  return {
    stats,

    step(): void {
      const { cells, resources, params, rng } = state;
      moveCells(cells, resources, params, rng);
      metabolize(cells, resources, params);
      regen(resources, params.resourceRegenRate, params.resourceK);
      handleInteractions(cells, params);
      divideCells(cells, params, rng);
      applyInfections(cells, params, state.tick, rng);
      collectStats(stats, state);
      state.tick++;
    },

    reset(): void {
      stats.ticks.length = 0;
      stats.peaceful.length = 0;
      stats.protector.length = 0;
      stats.aggressor.length = 0;
      stats.avgAgg.length = 0;
      state.resources.data.fill(state.params.resourceK);
      state.resetRequested = false;
    },

    lastCounts(): TickCounts | null {
      const len = stats.peaceful.length;
      if (len === 0) return null;
      const i = len - 1;
      return {
        peaceful: stats.peaceful[i],
        protector: stats.protector[i],
        aggressor: stats.aggressor[i],
      };
    },
  };
}
