import type { SimParams } from "./types";

/** Параметры симуляции по умолчанию */
export const DEFAULT_PARAMS: SimParams = {
  // ─── Мир ───
  worldWidth: 800,
  worldHeight: 600,

  // ─── Начальная популяция ───
  initialPeacefulCount: 500,
  initialProtectorCount: 0,
  initialAggressorCount: 0,
  initialPeacefulAggression: 0,
  initialProtectorAggression: 50,
  initialAggressorAggression: 85,

  // ─── Энергия ───
  energyCost: 1,
  energyMoveCost: 1,
  envBaseEnergy: 8,
  initialEnergy: 512,

  // ─── Пороги и эффективности ───
  peacefulMax: 30,
  protectorMax: 70,
  peacefulEfficiency: 100,
  protectorEfficiency: 80,
  aggressorEfficiency: 40,

  // ─── Ресурсная сетка ───
  resourceGridWidth: 64,
  resourceGridHeight: 48,
  resourceRegenRate: 4,
  resourceK: 256,

  // ─── Движение ───
  baseSpeed: 1,
  chemotaxisRadius: 60,

  // ─── Размножение ───
  energyDiv: 410,
  minDivisionAge: 20,
  aggressionSigma: 5,

  // ─── Взаимодействия ───
  taxRadius: 4,
  taxRate: 10,
  taxCooldown: 60,
  attackRadius: 4,

  // ─── Награды за убийство ───
  killAggressorReward: 50,
  killProtectorReward: 30,

  // ─── Инфекции ───
  infectionInterval: 0,
  infectionDelta: 50,
  infectionCount: 3,

  // ─── Случайность ───
  seed: 0,

  // ─── Лимит клеток ───
  maxPopulation: 3000,

  // ─── Хранилище ───
  maxCellCount: 3000,
};
