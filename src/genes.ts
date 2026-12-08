import type { CellStore, SimParams } from "./types";

/** Идентификаторы наследуемых генов */
export type GeneId = "aggression";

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
  /** Ключ параметра SimParams, задающего sigma мутации гена */
  readonly sigmaParam: keyof SimParams;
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
    sigmaParam: "aggressionSigma",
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
