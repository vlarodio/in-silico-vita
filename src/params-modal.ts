import type { SimState } from "./types";
import { DEFAULT_PARAMS } from "./params";
import { PARAM_DEFS, PARAM_GROUPS, type EditableKey } from "./params-defs";
import { STORAGE_KEY, saveStoredParams } from "./params-storage";
import { PARAMS_MODAL_CSS, PARAMS_MODAL_STYLE_ID } from "./params-modal.css";
import { isValidSeed } from "./seeded-random";

export interface ParamsModal {
  open(): void;
  close(): void;
}

/**
 * Создаёт модальное окно «Стартовые параметры».
 * Значения полей синхронизируются с state.params; изменения применяются
 * сразу (без кнопки «Применить») и сохраняются в localStorage.
 */
export function createParamsModal(
  container: HTMLElement,
  state: SimState,
): ParamsModal {
  injectStyles(container);

  const dialog = document.createElement("dialog");
  dialog.className = "pm-root";

  const head = document.createElement("div");
  head.className = "pm-head";
  const title = document.createElement("span");
  title.textContent = "Стартовые параметры";
  const closeBtn = document.createElement("button");
  closeBtn.className = "pm-close";
  closeBtn.textContent = "\u00d7";
  closeBtn.type = "button";
  closeBtn.title = "Закрыть";
  head.appendChild(title);
  head.appendChild(closeBtn);
  dialog.appendChild(head);

  const fieldsByKey = new Map<EditableKey, HTMLInputElement>();

  const groups = document.createElement("div");
  groups.className = "pm-groups";
  for (const group of PARAM_GROUPS) {
    const groupEl = document.createElement("div");
    const groupTitle = document.createElement("div");
    groupTitle.className = "pm-group-title";
    groupTitle.textContent = group.title;
    groupEl.appendChild(groupTitle);
    for (const def of group.defs) {
      const key = def.key;
      const field = document.createElement("label");
      field.className = "pm-field";
      field.title = def.desc;

      const name = document.createElement("span");
      name.className = "pm-name";
      name.textContent = def.label;

      const input = document.createElement("input");
      input.type = "number";
      input.step = def.step != null ? String(def.step) : "any";
      if (def.min != null) input.min = String(def.min);
      if (def.max != null) input.max = String(def.max);

      const defSpan = document.createElement("span");
      defSpan.className = "pm-default";
      defSpan.hidden = true;

      const isSeed = key === "seed";
      const applyValue = (raw: number): void => {
        if (isSeed && !isValidSeed(raw)) {
          input.value = String(state.params[key]);
          return;
        }
        let v = raw;
        if (def.max != null && v > def.max) v = def.max;
        if (def.min != null && v < def.min) v = def.min;
        if (v !== raw) input.value = String(v);
        state.params[key] = v;
        saveStoredParams(state.params);
        const defDefault = DEFAULT_PARAMS[key];
        defSpan.textContent = `default: ${defDefault}`;
        defSpan.hidden = v === defDefault;
      };

      // oninput: не даём превысить max (не мешает набору числа с нуля)
      input.addEventListener("input", () => {
        const num = input.valueAsNumber;
        if (isSeed) {
          if (input.validity.badInput) {
            input.value = String(state.params[key]);
            return;
          }
          if (input.value === "") return;
          if (!Number.isFinite(num)) {
            input.value = String(state.params[key]);
            return;
          }
          applyValue(num);
          return;
        }
        if (!Number.isFinite(num)) return;
        let v = num;
        if (def.max != null && v > def.max) v = def.max;
        if (v !== num) input.value = String(v);
        applyValue(v);
      });

      // onchange (потеря фокуса/Enter)
      input.addEventListener("change", () => {
        const num = input.valueAsNumber;
        if (isSeed) {
          applyValue(num);
          return;
        }
        if (!Number.isFinite(num)) return;
        applyValue(num);
      });

      field.appendChild(name);
      field.appendChild(input);
      field.appendChild(defSpan);
      groupEl.appendChild(field);
      fieldsByKey.set(key, input);
    }
    groups.appendChild(groupEl);
  }
  dialog.appendChild(groups);

  const foot = document.createElement("div");
  foot.className = "pm-foot";
  const resetBtn = document.createElement("button");
  resetBtn.textContent = "Сброс стартовых параметров";
  resetBtn.type = "button";
  foot.appendChild(resetBtn);
  dialog.appendChild(foot);

  const syncAll = () => {
    for (const [key, input] of fieldsByKey) {
      const current = state.params[key];
      input.value = String(current);
      const def = DEFAULT_PARAMS[key];
      const defSpan = input.nextElementSibling as HTMLSpanElement | null;
      if (defSpan) {
        defSpan.textContent = `default: ${def}`;
        defSpan.hidden = current === def;
      }
    }
  };

  resetBtn.addEventListener("click", () => {
    for (const def of PARAM_DEFS) {
      state.params[def.key] = DEFAULT_PARAMS[def.key];
    }
    syncAll();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  });

  closeBtn.addEventListener("click", () => {
    if (dialog.open) dialog.close();
  });

  dialog.addEventListener("click", (e) => {
    const rect = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside && dialog.open) dialog.close();
  });

  container.appendChild(dialog);

  return {
    open() {
      if (dialog.open) return;
      syncAll();
      dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}

function injectStyles(container: HTMLElement): void {
  if (document.getElementById(PARAMS_MODAL_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = PARAMS_MODAL_STYLE_ID;
  style.textContent = PARAMS_MODAL_CSS;
  (container.ownerDocument ?? document).head.appendChild(style);
}
