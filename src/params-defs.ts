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
  readonly aggression?: boolean;
}

const RAW_DEFS = [
  // ─── Агрессия при спавне ───
  {
    key: "initialPeacefulAggression",
    group: "Агрессия при спавне",
    label: "Агрессия мирных",
    desc: "Начальная агрессия мирных клеток при спавне (0..100).",
    aggression: true,
  },
  {
    key: "initialProtectorAggression",
    group: "Агрессия при спавне",
    label: "Агрессия защитников",
    desc: "Начальная агрессия защитников при спавне (0..100).",
    aggression: true,
  },
  {
    key: "initialAggressorAggression",
    group: "Агрессия при спавне",
    label: "Агрессия агрессоров",
    desc: "Начальная агрессия агрессоров при спавне (0..100).",
    aggression: true,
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
    desc: "Множитель эффективности питания для мирных клеток.",
  },
  {
    key: "protectorEfficiency",
    group: "Эффективность",
    label: "КПД защитников",
    desc: "Множитель эффективности питания для защитников.",
  },
  {
    key: "aggressorEfficiency",
    group: "Эффективность",
    label: "КПД агрессоров",
    desc: "Множитель эффективности питания для агрессоров.",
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
    key: "mutationSigma",
    group: "Размножение",
    label: "Сигма мутации",
    desc: "Стандартное отклонение мутации агрессивности (в единицах 0..100).",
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
    desc: "Доля энергии, отдаваемая мирной клеткой защитнику.",
  },
  {
    key: "attackRadius",
    group: "Взаимодействия",
    label: "Радиус атаки",
    desc: "Радиус атаки: атакующий и цель должны соприкоснуться.",
  },

  // ─── Награды ───
  {
    key: "killAggressorReward",
    group: "Награды",
    label: "Награда агрессору",
    desc: "Энергия агрессору за убийство клетки.",
  },
  {
    key: "killProtectorReward",
    group: "Награды",
    label: "Награда защитнику",
    desc: "Энергия защитнику за убийство агрессора.",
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
  /** Агрессия при спавне: целое значение в диапазоне 0..100 */
  readonly aggression?: boolean;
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
