import type { SimParams } from "./types";
import { MAX_SEED } from "./seeded-random";

type NumericKey<K extends keyof SimParams> = SimParams[K] extends number ? K : never;

/** Ключ числового параметра SimParams */
type EditableParamKey = NumericKey<keyof SimParams>;

/** Декларация одного редактируемого параметра (для проверки набора ключей) */
interface RawParamDef {
  readonly key: EditableParamKey;
  readonly group: string;
  readonly label: string;
  readonly desc: string;
  /** Ограничения ввода (используются для целых процентов 0..100) */
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
}

const RAW_DEFS = [
  // ─── Агрессия при старте ───
  {
    key: "initialPeacefulAggression",
    group: "Агрессия при старте",
    label: "Агрессия мирных",
    desc: "Начальная агрессия мирных клеток при старте (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "initialProtectorAggression",
    group: "Агрессия при старте",
    label: "Агрессия защитников",
    desc: "Начальная агрессия защитников при старте (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "initialAggressorAggression",
    group: "Агрессия при старте",
    label: "Агрессия агрессоров",
    desc: "Начальная агрессия агрессоров при старте (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },

  // ─── Энергия ───
  {
    key: "energyCost",
    group: "Энергия",
    label: "Расход за такт",
    desc: "Базовый расход энергии за такт (метаболизм).",
  },
  {
    key: "energyMoveCost",
    group: "Энергия",
    label: "Расход на шаг движения",
    desc: "Расход энергии за один шаг перемещения клетки.",
  },
  {
    key: "envBaseEnergy",
    group: "Энергия",
    label: "Энергия среды",
    desc: "Базовая энергия, получаемая из среды (умножается на эффективность питания клетки).",
  },
  {
    key: "initialEnergy",
    group: "Энергия",
    label: "Стартовая энергия",
    desc: "Начальный запас энергии каждой клетки.",
  },

  // ─── Эффективность ───
  {
    key: "peacefulMax",
    group: "Эффективность",
    label: "Граница мирных",
    desc: "Если агрессия клетки не выше этого значения, она считается мирной.",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "protectorMax",
    group: "Эффективность",
    label: "Граница защитников",
    desc: "Если агрессия клетки выше границы мирных, но не выше этого значения, она считается защитником.",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "peacefulEfficiency",
    group: "Эффективность",
    label: "Эффективность мирных",
    desc: "Насколько полно мирная клетка усваивает энергию пищи (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "protectorEfficiency",
    group: "Эффективность",
    label: "Эффективность защитников",
    desc: "Насколько полно защитник усваивает энергию пищи (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "aggressorEfficiency",
    group: "Эффективность",
    label: "Эффективность агрессоров",
    desc: "Насколько полно агрессор усваивает энергию пищи (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },

  // ─── Ресурсы ───
  {
    key: "resourceRegenRate",
    group: "Ресурсы",
    label: "Скорость регенерации",
    desc: "Скорость восстановления ресурса за такт (быстрее, когда запас ниже).",
  },
  {
    key: "resourceK",
    group: "Ресурсы",
    label: "Ёмкость ячейки",
    desc: "Ёмкость ячейки ресурса (максимальное значение).",
    min: 1,
  },

  // ─── Движение ───
  {
    key: "baseSpeed",
    group: "Движение",
    label: "Скорость",
    desc: "Скорость клетки (единиц мира за такт).",
  },
  {
    key: "chemotaxisRadius",
    group: "Движение",
    label: "Радиус хемотаксиса",
    desc: "Радиус хемотаксиса: еда ищется в пределах этого радиуса, клетки обнаруживаются только в соседних ячейках сетки (0 — отключено).",
    min: 0,
  },

  // ─── Размножение ───
  {
    key: "energyDiv",
    group: "Размножение",
    label: "Порог деления",
    desc: "Порог энергии для деления.",
  },
  {
    key: "minDivisionAge",
    group: "Размножение",
    label: "Мин. возраст",
    desc: "Минимальный возраст для деления (в тактах).",
  },
  {
    key: "aggressionSigma",
    group: "Размножение",
    label: "Разброс мутации агрессии",
    desc: "Стандартное отклонение случайного изменения агрессии у потомков.",
  },

  // ─── Взаимодействия ───
  {
    key: "taxRadius",
    group: "Взаимодействия",
    label: "Радиус налога",
    desc: "Радиус сбора налога: мирная клетка и защитник должны оказаться рядом.",
    min: 1,
    step: 1,
  },
  {
    key: "taxRate",
    group: "Взаимодействия",
    label: "Ставка налога",
    desc: "Процент энергии мирной клетки (0..100), отдаваемый защитнику за такт контакта.",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "taxCooldown",
    group: "Взаимодействия",
    label: "Пауза после налога",
    desc: "Такты, в течение которых мирная клетка после уплаты налога не платит и невидима для защитников (0 — отключено).",
    min: 0,
    max: 65535,
    step: 1,
  },
  {
    key: "attackRadius",
    group: "Взаимодействия",
    label: "Радиус атаки",
    desc: "Радиус атаки: атакующий и цель должны оказаться на этом расстоянии.",
    min: 1,
    step: 1,
  },

  // ─── Награды (процент от энергии убитой клетки) ───
  {
    key: "killAggressorReward",
    group: "Награды",
    label: "Награда агрессору",
    desc: "Процент энергии жертвы (0..100), получаемый агрессором за убийство.",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "killProtectorReward",
    group: "Награды",
    label: "Награда защитнику",
    desc: "Процент энергии убитого агрессора (0..100), получаемый защитником.",
    min: 0,
    max: 100,
    step: 1,
  },

  // ─── Инфекции ───
  {
    key: "infectionInterval",
    group: "Инфекции",
    label: "Интервал",
    desc: "Интервал инфекций в тактах: первая происходит в первом такте, затем через каждые N тактов (0 — отключено).",
    min: 0,
    step: 1,
  },
  {
    key: "infectionDelta",
    group: "Инфекции",
    label: "Скачок агрессии",
    desc: "На сколько повышается агрессия клетки при заражении (результат округляется и ограничивается диапазоном 0..100).",
    step: 1,
  },
  {
    key: "infectionCount",
    group: "Инфекции",
    label: "Число выборов за инфекцию",
    desc: "Сколько раз случайно выбирается клетка за одну инфекцию; одна и та же клетка может быть выбрана несколько раз.",
    min: 0,
    step: 1,
  },

  // ─── Случайность ───
  {
    key: "seed",
    group: "Случайность",
    label: "Случайное зерно",
    desc: "Зерно генератора случайных чисел (0..4294967295): 0 — новое зерно при каждом запуске, 1..4294967295 — одно и то же зерно, поэтому запуски повторяются; дробные и значения вне диапазона не допускаются.",
    min: 0,
    max: MAX_SEED,
    step: 1,
  },

  // ─── Лимит клеток ───
  {
    key: "maxPopulation",
    group: "Лимит клеток",
    label: "Общий лимит",
    desc: "Максимальное число клеток в симуляции (9..9999). Применяется при следующем запуске.",
    min: 9,
    max: 9999,
    step: 1,
  },
] as const satisfies readonly RawParamDef[];

/** Ключи всех редактируемых параметров */
export type EditableKey = (typeof RAW_DEFS)[number]["key"];

/** Декларация одного редактируемого параметра */
export interface ParamDef {
  /** Ключ в SimParams */
  readonly key: EditableKey;
  /** Заголовок группы в модальном окне */
  readonly group: string;
  /** Короткая подпись поля */
  readonly label: string;
  /** Описание */
  readonly desc: string;
  /** Ограничения ввода (используются для целых процентов 0..100) */
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
}

/** Все редактируемые параметры по порядку появления */
export const PARAM_DEFS: readonly ParamDef[] = RAW_DEFS;

/** Список ключей для записи/чтения в localStorage */
export const STORED_KEYS: readonly EditableKey[] = RAW_DEFS.map((def) => def.key);

/** Группы параметров для отрисовки модального окна */
export const PARAM_GROUPS: ReadonlyArray<{
  readonly title: string;
  readonly defs: readonly ParamDef[];
}> = (() => {
  const titles: string[] = [];
  for (const def of RAW_DEFS) {
    if (!titles.includes(def.group)) titles.push(def.group);
  }
  return titles.map((title) => ({
    title,
    defs: RAW_DEFS.filter((def) => def.group === title) as readonly ParamDef[],
  }));
})();
