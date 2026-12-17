import type { CellStore, SimParams } from "./types";

/** Идентификаторы наследуемых генов */
export type GeneId =
  | "aggression"
  | "divisionThreshold"
  | "divisionSplit"
  | "mutability";

/** Описание одного гена в реестре */
export interface GeneDef {
  readonly id: GeneId;
  readonly label: string;
  readonly desc: string;
  /** Нижняя граница значения гена */
  readonly min: number;
  /** Верхняя граница значения гена */
  readonly max: number;
  /** Шаг изменения значения */
  readonly step: number;
  /** Базовая sigma мутации гена (масштабируется через mutability / 100) */
  readonly baseSigma: number;
  /** Фиксированная sigma мутации гена, не зависящая от mutability */
  readonly fixedSigma?: number;
}

/**
 * Реестр генов. Порядок записей задаёт раскладку значений в общем блоке
 * `CellStore.genes`. Новый ген добавляется одной записью сюда.
 */
export const GENES = [
  {
    id: "aggression",
    label: "Агрессивность",
    desc: "Степень агрессивности клетки (0..100): определяет её роль.",
    min: 0,
    max: 100,
    step: 1,
    baseSigma: 5,
  },
  {
    id: "divisionThreshold",
    label: "Порог деления",
    desc: "Порог энергии для деления клетки (1..10000).",
    min: 1,
    max: 10000,
    step: 1,
    baseSigma: 20,
  },
  {
    id: "divisionSplit",
    label: "Доля потомка",
    desc: "Процент энергии, уходящий потомку при делении (25..75).",
    min: 25,
    max: 75,
    step: 1,
    baseSigma: 5,
  },
  {
    id: "mutability",
    label: "Мутабельность",
    desc: "Масштаб скорости мутаций всех генов, % (0..200).",
    min: 0,
    max: 200,
    step: 1,
    baseSigma: 0.25,
    fixedSigma: 0.25,
  },
] as const satisfies readonly GeneDef[];

/** Количество генов (ширина одной «строки» клетки в блоке) */
export const GENE_COUNT = GENES.length;

/** Индекс гена внутри строки клетки */
export const GENE_INDEX = Object.fromEntries(
  GENES.map((def, i) => [def.id, i]),
) as Record<GeneId, number>;

/**
 * Читает значение гена клетки `i`.
 * Раскладка блока — cell-major: `i * GENE_COUNT + GENE_INDEX[id]`.
 */
export function gene(cells: CellStore, i: number, id: GeneId): number {
  return cells.genes[i * GENE_COUNT + GENE_INDEX[id]];
}

/**
 * Записывает значение гена клетки `i` с округлением и обрезкой
 * в границы гена из реестра.
 */
export function setGene(
  cells: CellStore,
  i: number,
  id: GeneId,
  value: number,
): void {
  const def = GENES[GENE_INDEX[id]];
  let v = Math.round(value);
  if (v < def.min) v = def.min;
  if (v > def.max) v = def.max;
  cells.genes[i * GENE_COUNT + GENE_INDEX[id]] = v;
}

/**
 * Инициализирует все гены новой клетки `i`:
 * aggression — переданным значением, divisionThreshold — из params.energyDiv,
 * divisionSplit = 50, mutability = 100.
 */
export function initGenes(
  cells: CellStore,
  i: number,
  aggression: number,
  params: SimParams,
): void {
  setGene(cells, i, "aggression", aggression);
  setGene(cells, i, "divisionThreshold", params.energyDiv);
  setGene(cells, i, "divisionSplit", 50);
  setGene(cells, i, "mutability", 100);
}
