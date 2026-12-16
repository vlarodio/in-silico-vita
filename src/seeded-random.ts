export const MAX_SEED = 0xffffffff;

export interface RandomSource {
  next(): number;
  int(maxExclusive: number): number;
  normal(): number;
  getState(): number;
}

/** Проверяет, что seed — целое число в допустимом диапазоне 0..4294967295 */
export function isValidSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED;
}

/**
 * Преобразует параметр seed в конкретный seed запуска:
 * 0 — новый случайный из диапазона 1..4294967295,
 * целое 1..4294967295 — детерминированный seed,
 * остальные значения запрещены (RangeError).
 */
export function resolveSeed(seed: number): number {
  if (!isValidSeed(seed)) {
    throw new RangeError(`seed must be an integer in 0..${MAX_SEED}`);
  }
  if (seed === 0) {
    return (Math.floor(Math.random() * MAX_SEED) + 1) >>> 0;
  }
  return seed;
}

/** Создаёт генератор для запуска и возвращает его вместе с фактическим seed */
export function createRunRandom(seedParam: number): {
  rng: RandomSource;
  activeSeed: number;
} {
  const activeSeed = resolveSeed(seedParam);
  return { rng: createSeededRandom(activeSeed), activeSeed };
}

/**
 * Восстанавливает mulberry32 из сохранённого 32-битного состояния
 * без расхода случайных чисел.
 */
export function createSeededRandomFromState(state: number): RandomSource {
  if (!isValidSeed(state)) {
    throw new RangeError(`rng state must be an integer in 0..${MAX_SEED}`);
  }
  return createSeededRandom(state);
}

/**
 * Сидируемый генератор (mulberry32) с равномерным next/int
 * и нормальным normal() через преобразование Бокса–Мюллера.
 */
export function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(maxExclusive: number): number {
      return Math.floor(next() * maxExclusive);
    },
    normal(): number {
      let u = 0;
      let v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    /** Возвращает текущее внутреннее состояние ГПСЧ для снимка */
    getState(): number {
      return state >>> 0;
    },
  };
}
