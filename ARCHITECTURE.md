# Архитектура In Silico Vita

Клеточная эволюционная симуляция. TypeScript, Canvas 2D, ноль зависимостей.

## Файловая структура

```
src/
├── types.ts         # Интерфейсы: CellStore, ResourceGrid, SimParams, SimState, хелперы
├── params.ts        # DEFAULT_PARAMS — все значения по умолчанию
├── params-defs.ts   # Реестр редактируемых параметров: keys, группы, тултипы (единый источник)
├── params-storage.ts # localStorage: loadStoredParams / saveStoredParams
├── params-modal.ts  # Модальное окно «Стартовые параметры» (createParamsModal)
├── params-modal.css.ts # CSS модального окна
├── index.ts         # Точка входа: createSimulation(container, options?)
├── engine.ts        # Главный цикл (requestAnimationFrame)
├── cellstore.ts     # Хранилище клеток (плоские типизированные массивы)
├── movement.ts      # Движение + хемотаксис (приоритеты целей)
├── metabolism.ts    # Энергия: метаболизм, питание из среды, смерть
├── resources.ts     # Ресурсная сетка («пастбища»): consumption, logistic regen
├── grid.ts          # Пространственная сетка для поиска соседей (O(1) на клетку)
├── behavior.ts      # Взаимодействия (налог + атаки) + деление с мутациями
├── events.ts        # Инфекции (скачки агрессии по расписанию)
├── render.ts        # Отрисовка: ресурсный фон (ImageData) + клетки (Canvas 2D)
├── stats.ts         # Сбор и отрисовка графиков (численность, средняя агрессия)
├── ui.ts            # DOM-панель управления (Start/Stop, Pause, Speed, поля ввода, Apply, «Стартовые параметры»)
```

## Главный цикл (engine.ts → tick)

Каждый кадр, если `running && !paused`, выполняется `speed` тактов:

1. **moveCells** — случайное движение + хемотаксис
2. **metabolize** — energyCost, питание из ресурсной сетки, смерть при E ≤ 0
3. **regen** — логистическое восстановление ресурсов
4. **handleInteractions** — налог мирных защитникам + атаки (красный/синий бой по энергии)
5. **divideCells** — деление при E ≥ energyDiv, возраст ≥ minDivisionAge, мутация N(0,σ)
6. **applyInfections** — раз в infectionInterval тактов скачки агрессии
7. **collectStats** — запись среза в историю для графиков

После тактов: **onFrame** (обновление UI), **render** (основной canvas), **renderStats** (график).

## Стартовые параметры и модальное окно

Редактируемые «стартовые» параметры (29 шт.: агрессия при спавне, энергия, эффективность, ресурсы, движение, размножение, взаимодействия, награды, инфекции, лимит клеток) задаются через модальное окно и применяются при пересоздании популяции.

- **Единый источник данных — реестр `params-defs.ts`**: массив `ParamDef` `{ key, group, label, desc, min?, max?, step? }`. Из него выводятся `EditableKey`, `PARAM_DEFS`, `STORED_KEYS`, `PARAM_GROUPS`. Новый параметр добавляется одной записью в этот массив.
- **Персистентность** (`params-storage.ts`): ключ `in-silico-vita:params`, объект без версии — все редактируемые поля (29 шт.). `loadStoredParams` применяет сохранённые значения по ключам (числа; отсутствующие/лишние ключи пропускаются), `saveStoredParams` перезаписывает хранилище полным набором при каждом изменении.
- **Приоритет значений**: `DEFAULT_PARAMS` → localStorage → явные `options` вызова `createSimulation`. `loadStoredParams` вызывается **до** `spawnInitial`, поэтому стартовая популяция уже создаётся с сохранённой агрессией.
- **UI** (`params-modal.ts`): кнопка «Стартовые параметры» в панели (disabled при `running`) открывает `<dialog>`. Изменение поля сразу пишет в `state.params[key]` и в localStorage; кнопка «Сброс» возвращает дефолты и чистит хранилище. Закрытие — крестик / клик по backdrop / Esc.
- **Спавн**: `spawnInitial(cells, state.params)` → `spawnCells(count, params.initial*Aggression, params)`. Хардкод 0/50/85 заменён на `initialPeacefulAggression`/`initialProtectorAggression`/`initialAggressorAggression`. Start и Stop используют один путь: Start записывает введённые счётчики в `state.params.initial*Count`, Stop пересоздаёт популяцию с текущими `state.params`, не сбрасывая их.
- **Лимит клеток** (`maxPopulation`, 9..9999): задаёт максимум числа клеток. Ёмкость хранилища = `max(maxCellCount, maxPopulation)`; в `applyPopulation()` (Start/Apply/Stop) хранилище пересоздаётся, если требуемая ёмкость изменилась, а `spawnCells`/`divideCells` не превышают выбранный лимит.

## Данные

### CellStore — плоские типизированные массивы

```
x:        Float64Array[capacity]   — координата X
y:        Float64Array[capacity]   — координата Y
genes:    Uint8Array[capacity × GENE_COUNT] — блок наследуемых генов (cell-major, доступ через gene()/setGene(); реестр — genes.ts)
energy:   Float64Array[capacity]   — запас энергии
age:      Uint32Array[capacity]    — возраст в тактах
alive:    Uint8Array[capacity]     — 1 жива, 0 мертва
taxCooldown: Uint16Array[capacity]  — оставшиеся такты «простоя» от налога у мирных
count                              — текущее число живых (активный диапазон [0..count))
capacity                           — размер выделенных массивов (= max(maxCellCount, maxPopulation))
```

Удаление клетки:
- `killCell` — немедленный swap с последней живой и `count--` (используется в метаболизме и массовом удалении);
- `compactAlive` — отложенное удаление после фазы взаимодействий: убитые клетки помечаются `alive = 0` и пропускаются циклом и поиском соседей, затем живые уплотняются в начало с сохранением порядка, `count` обновляется. После завершения фазы активный диапазон `[0..count)` непрерывен.

### ResourceGrid — 2D-сетка ресурсов

```
data:  Float64Array[gridWidth * gridHeight]  — значения ресурса в ячейках
width, height                                 — размеры сетки (не пиксели)
```

Логистический реген: `resource += regenRate * (1 - resource / K)`.

### Пространственная сетка (grid.ts)

Мир разбит на ячейки размером `max(attackRadius, taxRadius)`. Ключ = `gy * gridW + gx`, значение = список индексов клеток в ячейке. Перестраивается каждый такт (O(n)). Поиск соседей: 3×3 ячейки + фильтр по тороидальному расстоянию.

## Поведение клеток

### Пороги агрессивности

Границы диапазонов — параметры `peacefulMax` и `protectorMax`; КПД — `peacefulEfficiency`/`protectorEfficiency`/`aggressorEfficiency`. В таблице — значения по умолчанию.

| Диапазон | Тип | Цвет | Эффективность питания |
|---|---|---|---|
| 0–30 | Мирный | Зелёный | 100% |
| 31–70 | Защитник | Синий | 80% |
| 71–100 | Агрессор | Красный | 40% |

### Взаимодействия (при касании, радиус 4)

- **Мирный** → платит taxRate% своей энергии ближайшему защитнику (за такт контакта); после уплаты taxCooldown тактов не платит и невидим для защитников
- **Защитник** → атакует ближайшего агрессора. Бой по энергии: умирает тот, у кого меньше; победитель получает % энергии жертвы
- **Агрессор** → атакует мирного или защитника, красных не трогает. Мирного убивает мгновенно, с защитником — бой по энергии. Награда агрессору = % энергии убитой клетки

### Хемотаксис (приоритеты, радиус 60, bias 30%)

| Тип | Приоритет 1 | Приоритет 2 | Приоритет 3 |
|---|---|---|---|
| Зелёный | — | — | Еда |
| Синий | Агрессор | Мирный | Еда |
| Красный | Мирный | Еда | — |

### Деление

E ≥ 410 (0.8 × 512), age ≥ 20. Энергия пополам. Дочерняя агрессия = родитель + N(0, 5), обрезка [0, 100].

## Параметры по умолчанию

| Параметр | Значение | Описание |
|---|---|---|
| worldWidth × worldHeight | 800 × 600 | Размер мира (и canvas) |
| initialPeacefulCount | 500 | Стартовое число мирных |
| initialProtectorCount | 0 | Стартовое число защитников |
| initialAggressorCount | 0 | Стартовое число агрессоров |
| initialPeacefulAggression | 0 | Агрессия мирных при спавне |
| initialProtectorAggression | 50 | Агрессия защитников при спавне |
| initialAggressorAggression | 85 | Агрессия агрессоров при спавне |
| energyCost | 1 | Расход энергии за такт |
| energyMoveCost | 1 | Расход энергии за шаг |
| envBaseEnergy | 8 | Базовая отдача среды (× efficiency) |
| initialEnergy | 512 | Начальная энергия клетки |
| peacefulMax | 30 | Верхняя граница «мирный» |
| protectorMax | 70 | Верхняя граница «защитник» |
| peacefulEfficiency | 100 | КПД питания мирных (%) |
| protectorEfficiency | 80 | КПД питания защитников (%) |
| aggressorEfficiency | 40 | КПД питания агрессоров (%) |
| energyDiv | 410 | Порог энергии для деления |
| minDivisionAge | 20 | Мин. возраст для деления |
| aggressionSigma | 5 | σ мутации гена агрессивности |
| resourceGridWidth × Height | 64 × 48 | Размер ресурсной сетки |
| resourceRegenRate | 4 | Скорость регена |
| resourceK | 256 | Максимум ресурса в ячейке |
| baseSpeed | 1 | Скорость клеток |
| chemotaxisRadius | 60 | Радиус хемотаксиса |
| taxRadius / attackRadius | 4 | Радиус касания |
| taxRate | 10 | Процент энергии мирной, отдаваемый защитнику за такт контакта |
| taxCooldown | 60 | Такты «простоя» мирной после уплаты налога (0 = выкл) |
| killAggressorReward | 50 | % энергии жертвы, получаемый агрессором за убийство |
| killProtectorReward | 30 | % энергии агрессора, получаемый защитником за его убийство |
| infectionInterval | 0 | Интервал инфекций (0 = выкл) |
| infectionDelta | 50 | Скачок агрессии при инфекции |
| infectionCount | 3 | Сколько клеток заражать |
| maxCellCount | 3000 | Ёмкость хранилища (массивы) |
| maxPopulation | 3000 | Общий лимит числа клеток (9..9999) |
