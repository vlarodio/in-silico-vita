import { MAX_CELLS, type SimState } from "./types";
import { applySnapshot, parseSnapshot, serializeSnapshot } from "./snapshot";
import { countRoles, type RoleCounts } from "./stats";

const PANEL_STYLE = `
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  font-family: monospace;
  font-size: 13px;
  color: #ccc;
`;

const BUTTON_STYLE = `
  padding: 4px 12px;
  cursor: pointer;
  font-family: inherit;
  font-size: inherit;
`;

const INPUT_STYLE = `
  width: 60px;
  padding: 2px 4px;
  font-family: inherit;
  font-size: inherit;
  background: #333;
  color: #ccc;
  border: 1px solid #555;
  border-radius: 2px;
`;

const MESSAGE_STYLE = `
  flex-basis: 100%;
  color: #f66;
`;

/** Объект управления UI: методы обновления и показа ошибок вызываются движком */
export interface Controls {
  updateLiveCounts(counts: RoleCounts): void;
  showError(err: unknown, fallback: string): void;
}

/**
 * Строит DOM-панель управления: Start/Stop, Pause/Resume, Speed,
 * три поля ввода количества клеток по типам, Apply, сохранение/загрузка.
 * Возвращает Controls для live-обновления значений из движка.
 */
export function createControls(
  container: HTMLElement,
  state: SimState,
  onStart: (peaceful: number, protector: number, aggressor: number) => void,
  onStop: () => void,
  onOpenParams: () => void,
  syncAfterSnapshotLoaded: () => void,
): Controls {
  const panel = document.createElement("div");
  panel.setAttribute("style", PANEL_STYLE);

  // Start / Stop
  const startStopBtn = document.createElement("button");
  startStopBtn.textContent = "Start";
  startStopBtn.setAttribute("style", BUTTON_STYLE);
  panel.appendChild(startStopBtn);

  // Pause / Resume
  const pauseBtn = document.createElement("button");
  pauseBtn.textContent = "Pause";
  pauseBtn.setAttribute("style", BUTTON_STYLE);
  pauseBtn.disabled = true;
  panel.appendChild(pauseBtn);

  const speed = speedControl(state);
  panel.appendChild(speed.element);

  panel.appendChild(document.createTextNode(" "));

  const peacefulInput = initInput(state.params.initialPeacefulCount);
  const protectorInput = initInput(state.params.initialProtectorCount);
  const aggressorInput = initInput(state.params.initialAggressorCount);

  panel.appendChild(labeledInput(peacefulInput, "Зелёные", "#4c4"));
  panel.appendChild(labeledInput(protectorInput, "Синие", "#44c"));
  panel.appendChild(labeledInput(aggressorInput, "Красные", "#c44"));

  // Стартовые параметры (модальное окно)
  const paramsBtn = document.createElement("button");
  paramsBtn.textContent = "Стартовые параметры";
  paramsBtn.setAttribute("style", BUTTON_STYLE);
  panel.appendChild(paramsBtn);

  // Apply
  const applyBtn = document.createElement("button");
  applyBtn.textContent = "Apply";
  applyBtn.setAttribute("style", BUTTON_STYLE);
  panel.appendChild(applyBtn);

  // Сохранение / загрузка состояния
  const saveBtn = document.createElement("button");
  saveBtn.textContent = "Сохранить состояние";
  saveBtn.setAttribute("style", BUTTON_STYLE);
  saveBtn.disabled = true;
  panel.appendChild(saveBtn);

  const loadBtn = document.createElement("button");
  loadBtn.textContent = "Загрузить состояние";
  loadBtn.setAttribute("style", BUTTON_STYLE);
  panel.appendChild(loadBtn);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".json,application/json";
  fileInput.style.display = "none";
  panel.appendChild(fileInput);

  const messageEl = document.createElement("div");
  messageEl.setAttribute("style", MESSAGE_STYLE);
  messageEl.setAttribute("role", "status");
  panel.appendChild(messageEl);

  let errorText: string | null = null;
  let limitReached = false;
  let shownText: string | null = null;
  let shownColor = "";
  const LIMIT_MESSAGE =
    `Достигнут технический предел ${MAX_CELLS.toLocaleString("ru-RU")} клеток — деление остановлено`;

  const setMessage = (text: string, color: string) => {
    if (text === shownText && color === shownColor) return;
    shownText = text;
    shownColor = color;
    messageEl.textContent = text;
    messageEl.style.color = color;
  };

  /** Перерисовывает сообщение: ошибка важнее предупреждения о пределе */
  const renderMessage = () => {
    if (errorText !== null) {
      setMessage(errorText, "#f66");
    } else if (limitReached) {
      setMessage(LIMIT_MESSAGE, "#fa0");
    } else {
      setMessage("", "#f66");
    }
  };

  /** Показывает текст ошибки в панели или запасное сообщение */
  const showError = (err: unknown, fallback: string) => {
    const message = err instanceof Error ? err.message : "";
    errorText = message !== "" ? message : fallback;
    renderMessage();
  };

  /** Сбрасывает показанную ошибку (предупреждение о пределе остаётся) */
  const clearError = () => {
    errorText = null;
    renderMessage();
  };

  container.appendChild(panel);

  // --- handlers ---

  /** Синхронизирует доступность кнопок и полей с running/paused */
  const syncControls = () => {
    const active = state.running;
    startStopBtn.textContent = active ? "Stop" : "Start";
    peacefulInput.disabled = active;
    protectorInput.disabled = active;
    aggressorInput.disabled = active;
    pauseBtn.disabled = !active;
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    applyBtn.disabled = active;
    paramsBtn.disabled = active;
    saveBtn.disabled = !(active && state.paused);
    loadBtn.disabled = active;
    speed.sync();
  };

  let wasActive = false;
  let wasPaused = false;
  let lastPeaceful = -1, lastProtector = -1, lastAggressor = -1;

  /** Обновляет поле только при изменении live-значения */
  const setLiveValue = (input: HTMLInputElement, value: number, last: number): number => {
    if (value === last) return last;
    input.value = String(value);
    return value;
  };

  /** Читает стартовые количества клеток из полей ввода */
  const readCounts = (): [number, number, number] => [
    parseInt(peacefulInput.value) || 0,
    parseInt(protectorInput.value) || 0,
    parseInt(aggressorInput.value) || 0,
  ];

  /** Обновляет live-счётчики и реагирует на смену running/paused */
  const updateLiveCounts = (counts: RoleCounts) => {
    const active = state.running;
    if (active !== wasActive || state.paused !== wasPaused) {
      syncControls();
    }
    limitReached = state.cells.count >= MAX_CELLS;
    renderMessage();

    if (active) {
      lastPeaceful = setLiveValue(peacefulInput, counts.peaceful, lastPeaceful);
      lastProtector = setLiveValue(protectorInput, counts.protector, lastProtector);
      lastAggressor = setLiveValue(aggressorInput, counts.aggressor, lastAggressor);
    } else if (wasActive) {
      // только что остановились — показать дефолты один раз
      peacefulInput.value = String(state.params.initialPeacefulCount);
      protectorInput.value = String(state.params.initialProtectorCount);
      aggressorInput.value = String(state.params.initialAggressorCount);
      state.paused = false;
      lastPeaceful = lastProtector = lastAggressor = -1;
    }

    wasActive = active;
    wasPaused = state.paused;
  };

  /** Синхронизирует поля и кнопки после загрузки снимка */
  const refreshAfterLoad = () => {
    wasActive = false;
    wasPaused = false;
    lastPeaceful = lastProtector = lastAggressor = -1;

    updateLiveCounts(countRoles(state.cells, state.params));
  };

  startStopBtn.onclick = () => {
    clearError();
    if (state.running) {
      onStop();
    } else {
      onStart(...readCounts());
    }
    syncControls();
  };

  pauseBtn.onclick = () => {
    state.paused = !state.paused;
    wasPaused = state.paused;
    syncControls();
  };

  applyBtn.onclick = () => {
    clearError();
    onStart(...readCounts());
    // Apply подготавливает клетки но не запускает
    state.running = false;
    state.paused = false;
    syncControls();
  };

  paramsBtn.onclick = () => onOpenParams();

  saveBtn.onclick = () => {
    if (!(state.running && state.paused)) return;
    clearError();
    try {
      const text = serializeSnapshot(state);
      const filename = `in-silico-vita-${state.activeSeed}-tick-${state.tick}.json`;
      downloadTextFile(filename, text, "application/json");
    } catch (err) {
      showError(err, "Не удалось сохранить состояние");
    }
  };

  loadBtn.onclick = () => {
    if (state.running) return;
    clearError();
    fileInput.value = "";
    fileInput.click();
  };

  /** Запрещает загрузку, пока симуляция запущена (включая паузу) */
  const assertCanLoad = () => {
    if (state.running) {
      throw new Error("Загрузка доступна только когда симуляция не запущена");
    }
  };

  /** Читает файл, строго проверяет его и применяет снимок */
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    clearError();
    try {
      assertCanLoad();
      const text = await file.text();
      assertCanLoad();
      const snapshot = parseSnapshot(text);
      applySnapshot(state, snapshot);
      syncAfterSnapshotLoaded();
      refreshAfterLoad();
    } catch (err) {
      showError(err, "Не удалось загрузить снимок");
    } finally {
      fileInput.value = "";
    }
  };

  return { updateLiveCounts, showError };
}

/** Скачивает текст как файл через Blob и временную ссылку */
function downloadTextFile(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Создаёт слайдер скорости: label + range + span с текущим значением */
function speedControl(state: SimState): { element: HTMLElement; sync(): void } {
  const label = document.createElement("label");
  label.textContent = "Speed: ";

  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "1";
  slider.max = "10";
  slider.value = String(state.speed);

  const display = document.createElement("span");
  display.textContent = `${state.speed}x`;
  display.style.minWidth = "24px";

  slider.oninput = () => {
    state.speed = parseInt(slider.value);
    display.textContent = `${state.speed}x`;
  };

  label.appendChild(slider);
  label.appendChild(display);
  return {
    element: label,
    sync() {
      slider.value = String(state.speed);
      display.textContent = `${state.speed}x`;
    },
  };
}

/** Создаёт <input type="number"> с заданным значением и стилем */
function initInput(value: number): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.value = String(value);
  input.setAttribute("style", INPUT_STYLE);
  return input;
}

/** Оборачивает input в label с цветной точкой и подписью */
function labeledInput(input: HTMLInputElement, title: string, color: string): HTMLElement {
  const wrap = document.createElement("label");
  wrap.style.display = "inline-flex";
  wrap.style.alignItems = "center";
  wrap.style.gap = "3px";

  const dot = document.createElement("span");
  dot.style.display = "inline-block";
  dot.style.width = "8px";
  dot.style.height = "8px";
  dot.style.borderRadius = "50%";
  dot.style.backgroundColor = color;
  dot.title = title;
  wrap.appendChild(dot);
  wrap.appendChild(input);
  return wrap;
}
