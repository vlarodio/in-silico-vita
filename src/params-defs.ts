import type { SimParams } from "./types";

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
  // ─── Агрессия при спавне ───
  {
    key: "initialPeacefulAggression",
    group: "Агрессия при спавне",
    label: "Агрессия мирных",
    desc: "Начальная агрессия мирных клеток при спавне (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "initialProtectorAggression",
    group: "Агрессия при спавне",
    label: "Агрессия защитников",
    desc: "Начальная агрессия защитников при спавне (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "initialAggressorAggression",
    group: "Агрессия при спавне",
    label: "Агрессия агрессоров",
    desc: "Начальная агрессия агрессоров при спавне (0..100).",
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
    label: "Расход за шаг",
    desc: "Расход энергии за один шаг движения.",
  },
  {
    key: "envBaseEnergy",
    group: "Энергия",
    label: "Энергия среды",
    desc: "Базовая энергия, получаемая из среды (масштабируется через efficiency).",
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
    desc: "Верхняя граница мирного поведения (aggression ≤ peacefulMax → мирная).",
  },
  {
    key: "protectorMax",
    group: "Эффективность",
    label: "Граница защитников",
    desc: "Верхняя граница защитного поведения (aggression ≤ protectorMax → защитник).",
  },
  {
    key: "peacefulEfficiency",
    group: "Эффективность",
    label: "КПД мирных",
    desc: "Процент эффективности питания мирных клеток (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "protectorEfficiency",
    group: "Эффективность",
    label: "КПД защитников",
    desc: "Процент эффективности питания защитников (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "aggressorEfficiency",
    group: "Эффективность",
    label: "КПД агрессоров",
    desc: "Процент эффективности питания агрессоров (0..100).",
    min: 0,
    max: 100,
    step: 1,
  },

  // ─── Ресурсы ───
  {
    key: "resourceRegenRate",
    group: "Ресурсы",
    label: "Скорость регенерации",
    desc: "Скорость логистического восстановления ресурса за такт.",
  },
  {
    key: "resourceK",
    group: "Ресурсы",
    label: "Ёмкость ячейки",
    desc: "Ёмкость ячейки ресурса (максимальное значение).",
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
    desc: "Радиус хемотаксиса: на каком расстоянии клетка чует цель.",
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
    label: "Сигма мутации агрессии",
    desc: "Стандартное отклонение мутации гена агрессивности (в единицах 0..100).",
  },

  // ─── Взаимодействия ───
  {
    key: "taxRadius",
    group: "Взаимодействия",
    label: "Радиус налога",
    desc: "Радиус сбора налога: мирная и защитник должны соприкоснуться.",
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
    label: "Кулдаун налога",
    desc: "Такты, в течение которых мирная клетка после уплаты налога не платит и невидима для защитников (0 — выкл).",
    min: 0,
    step: 1,
  },
  {
    key: "attackRadius",
    group: "Взаимодействия",
    label: "Радиус атаки",
    desc: "Радиус атаки: атакующий и цель должны соприкоснуться.",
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
    desc: "Процент энергии агрессора (0..100), получаемый защитником за его убийство.",
    min: 0,
    max: 100,
    step: 1,
  },

  // ─── Инфекции ───
  {
    key: "infectionInterval",
    group: "Инфекции",
    label: "Интервал",
    desc: "Интервал между инфекциями в тактах (0 — отключены).",
  },
  {
    key: "infectionDelta",
    group: "Инфекции",
    label: "Скачок агрессии",
    desc: "Величина скачка aggression при инфекции.",
  },
  {
    key: "infectionCount",
    group: "Инфекции",
    label: "Число заражённых",
    desc: "Сколько случайных клеток заражается за одну инфекцию.",
  },

  // ─── Лимит клеток ───
  {
    key: "maxPopulation",
    group: "Лимит клеток",
    label: "Общий лимит",
    desc: "Максимальное число клеток в симуляции (9..9999). При изменении хранилище пересоздаётся под это число при старте.",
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
