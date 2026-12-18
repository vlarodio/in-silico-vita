import type { RandomSource } from "./seeded-random";

/**
 * Двумерная сетка ресурсов («пастбища»).
 * data — одномерный массив, layout row-major.
 */
export interface ResourceGrid {
  data: Float64Array;
  width: number;
  height: number;
}

/** Технический предел числа клеток: 2^20 (1 048 576) */
export const MAX_CELLS = 2 ** 20;

/**
 * Проверяет и нормализует начальную вместимость хранилища:
 * только целое число от 1 до MAX_CELLS; не степень двойки округляется
 * вверх до ближайшей степени двойки.
 */
export function normalizeInitialCapacity(value: number): number {
  if (!Number.isInteger(value) || value < 1 || value > MAX_CELLS) {
    throw new RangeError(
      `initialCapacity должно быть целым числом от 1 до ${MAX_CELLS}`,
    );
  }
  return capacityForCount(1, value);
}

/**
 * Возвращает вместимость не меньше count, вырастая удвоением от baseCapacity.
 * baseCapacity должна быть степенью двойки (начальная вместимость или
 * текущая capacity хранилища); неположительное значение заменяется на 1.
 */
export function capacityForCount(baseCapacity: number, count: number): number {
  let capacity = baseCapacity > 0 ? baseCapacity : 1;
  while (capacity < count) capacity *= 2;
  return capacity;
}

/**
 * Плоское хранилище данных всех клеток.
 *
 * Массивы имеют длину capacity — текущую вместимость хранилища. Она растёт
 * удвоением при заполнении (до MAX_CELLS); объект CellStore при этом
 * сохраняется, но ссылки на отдельные массивы могут устареть после роста.
 * Реальная популяция — count штук, они занимают первые count слотов.
 * При немедленном удалении killCell последняя живая клетка переносится
 * на место убитой (swap-with-last), count уменьшается на 1.
 * В фазе взаимодействий удаление отложенное: клетка помечается alive = 0
 * и удаляется из активного диапазона через compactAlive после обхода.
 * При делении новая клетка добавляется в конец активного диапазона (индекс count).
 * Если достигнут технический предел MAX_CELLS — деление не происходит.
 */
export interface CellStore {
  x: Float64Array;
  y: Float64Array;
  /**
   * Блок наследуемых генов: capacity * GENE_COUNT значений, cell-major.
   * Доступ — через gene()/setGene() из genes.ts.
   */
  genes: Uint32Array;
  /** Текущий запас энергии */
  energy: Float64Array;
  /** 1 — жива, 0 — мертва */
  alive: Uint8Array;
  /** Оставшиеся такты «простоя» от налога у мирных клеток (0 — активна) */
  taxCooldown: Uint16Array;
  /** Общий размер выделенных массивов (максимальная ёмкость) */
  capacity: number;
  /** Текущее количество живых клеток (count ≤ capacity) */
  count: number;
}

/** Параметры симуляции */
export interface SimParams {
  /** Ширина мира (совпадает с шириной canvas) */
  worldWidth: number;
  /** Высота мира (совпадает с высотой canvas) */
  worldHeight: number;
  /** Начальное количество мирных клеток */
  initialPeacefulCount: number;
  /** Начальное количество защитников */
  initialProtectorCount: number;
  /** Начальное количество агрессоров */
  initialAggressorCount: number;
  /** Начальная агрессия мирных клеток при создании */
  initialPeacefulAggression: number;
  /** Начальная агрессия защитников при создании */
  initialProtectorAggression: number;
  /** Начальная агрессия агрессоров при создании */
  initialAggressorAggression: number;

  // ─── Энергия ───
  /** Базовый расход энергии за такт (метаболизм) */
  energyCost: number;
  /** Расход энергии за один шаг движения */
  energyMoveCost: number;
  /** Базовая энергия, получаемая из среды (масштабируется через efficiency) */
  envBaseEnergy: number;
  /** Начальный запас энергии каждой клетки */
  initialEnergy: number;

  // ─── Эффективность питания из среды ───
  /** Верхняя граница мирного поведения (aggression ≤ peacefulMax → мирная) */
  peacefulMax: number;
  /** Верхняя граница защитного поведения (aggression ≤ protectorMax → защитник) */
  protectorMax: number;
  /** Процент эффективности питания мирных клеток (0..100) */
  peacefulEfficiency: number;
  /** Процент эффективности питания защитников (0..100) */
  protectorEfficiency: number;
  /** Процент эффективности питания агрессоров (0..100) */
  aggressorEfficiency: number;

  // ─── Ресурсная сетка ───
  /** Количество ячеек сетки ресурсов по горизонтали */
  resourceGridWidth: number;
  /** Количество ячеек сетки ресурсов по вертикали */
  resourceGridHeight: number;
  /** Скорость логистического восстановления ресурса за такт */
  resourceRegenRate: number;
  /** Ёмкость ячейки ресурса (максимальное значение) */
  resourceK: number;

  // ─── Движение ───
  /** Скорость клетки (единиц мира за такт) */
  baseSpeed: number;
  /** Радиус хемотаксиса: на каком расстоянии клетка чует цель */
  chemotaxisRadius: number;

  // ─── Размножение и мутация ───
  /** Стартовый порог энергии для деления (задаёт ген divisionThreshold новых клеток) */
  energyDiv: number;

  // ─── Взаимодействия ───
  /** Радиус сбора налога: мирная и защитник должны соприкоснуться */
  taxRadius: number;
  /** Процент энергии (0..100), отдаваемый мирной клеткой защитнику за такт контакта */
  taxRate: number;
  /** Такты «простоя» после уплаты налога: мирная не платит и невидима для защитников (0 — выкл) */
  taxCooldown: number;
  /** Радиус атаки: атакующий и цель должны соприкоснуться */
  attackRadius: number;

  // ─── Награды за убийство (процент от энергии убитой клетки) ───
  /** Процент энергии жертвы (0..100), получаемый агрессором за убийство */
  killAggressorReward: number;
  /** Процент энергии агрессора (0..100), получаемый защитником за его убийство */
  killProtectorReward: number;

  // ─── Инфекции ───
  /** Интервал между инфекциями в тактах (0 — отключены) */
  infectionInterval: number;
  /** Величина скачка aggression при инфекции */
  infectionDelta: number;
  /** Сколько раз случайно выбирается клетка за одну инфекцию (одна и та же клетка может быть выбрана несколько раз) */
  infectionCount: number;

  /** Целый seed 0..4294967295: 0 — случайный на запуск, 1..4294967295 — детерминированный */
  seed: number;

  /** Начальная вместимость хранилища клеток (степень двойки, 1..MAX_CELLS, дефолт 2048) */
  initialCapacity: number;
}

/** Поля истории статистики */
export const STATS_FIELDS = [
  "ticks",
  "peaceful",
  "protector",
  "aggressor",
  "avgAgg",
] as const;

/** Имя поля истории статистики */
export type StatsField = (typeof STATS_FIELDS)[number];

/** История статистики: последние MAX_LENGTH тактов */
export type StatsHistory = Record<StatsField, number[]>;

/** Рантайм-состояние симуляции, объединяет данные и флаги управления */
export interface SimState {
  params: SimParams;
  cells: CellStore;
  /** Ресурсная сетка («пастбища») */
  resources: ResourceGrid;
  /** История статистики текущего запуска */
  stats: StatsHistory;
  /** Номер текущего такта */
  tick: number;
  /** Запущена ли симуляция */
  running: boolean;
  /** Поставлена ли на паузу */
  paused: boolean;
  /** Множитель скорости (тактов за кадр) */
  speed: number;
  /** Версия популяции: увеличивается при пересоздании/загрузке */
  populationVersion: number;
  /** Источник случайных чисел симуляции */
  rng: RandomSource;
  /** Фактический seed текущего запуска */
  activeSeed: number;
}

/**
 * Возвращает эффективность питания клетки из среды в процентах (0..100).
 * Мирные питаются лучше всех (100), агрессоры — хуже всех (40).
 * Вызывающий делит на 100, чтобы получить множитель.
 */
export function efficiency(aggression: number, p: SimParams): number {
  if (aggression <= p.peacefulMax) return p.peacefulEfficiency;
  if (aggression <= p.protectorMax) return p.protectorEfficiency;
  return p.aggressorEfficiency;
}

/**
 * Заворачивает координату по тору на любой сдвиг, в том числе
 * превышающий размер мира или отрицательный.
 */
export function wrap(worldSize: number, coord: number): number {
  return ((coord % worldSize) + worldSize) % worldSize;
}
