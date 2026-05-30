import {
  prismFacetTokenLabel,
  splitPrismFacetValues
} from "../prism/prism-token-input";
import {
  prismBuilderAvailableFacetSuggestions,
  prismBuilderFacetSuggestionTokenText,
  prismBuilderFacetSuggestionValue,
  type PrismBuilderFacetDimension,
  type PrismBuilderFacetKey,
  type PrismBuilderFacetParams,
  type PrismBuilderFacetSuggestionLike
} from "./prism-builder-facet-inputs";

export interface PrismBuilderFacetTokenInputState<TSuggestion extends PrismBuilderFacetSuggestionLike> {
  label: string;
  key: PrismBuilderFacetKey;
  dimension: PrismBuilderFacetDimension;
  placeholder: string;
  params: PrismBuilderFacetParams;
  suggestions: TSuggestion[];
  suggestionOptionLabel(suggestion: TSuggestion): string;
  suggestionButtonLabel(suggestion: TSuggestion): string;
}

export interface PrismBuilderFacetTokenInputHandlers {
  onCommitTokenText(text: string): void;
  onRemoveValue(value: string): void;
  onValuesChange(values: string[]): void;
}

export interface PrismBuilderFacetSuggestionButtonSpec {
  text: string;
  token: string;
}

export function prismBuilderFacetInputValues(
  params: PrismBuilderFacetParams,
  key: PrismBuilderFacetKey
): string[] {
  return splitPrismFacetValues(params[key]);
}

export function prismBuilderFacetSuggestionDatalistValue(
  dimension: PrismBuilderFacetDimension,
  suggestion: PrismBuilderFacetSuggestionLike
): string {
  const value = prismBuilderFacetSuggestionValue(dimension, suggestion);
  return dimension === "tag" ? `#${suggestion.label}` : `[[${value}]]`;
}

export function prismBuilderNextFacetSuggestionIndex(
  currentIndex: number,
  delta: 1 | -1,
  suggestionCount: number
): number {
  return suggestionCount ? (currentIndex + delta + suggestionCount) % suggestionCount : -1;
}

export function prismBuilderFacetSuggestionButtonSpecs<TSuggestion extends PrismBuilderFacetSuggestionLike>(
  params: PrismBuilderFacetParams,
  key: PrismBuilderFacetKey,
  dimension: PrismBuilderFacetDimension,
  suggestions: TSuggestion[],
  label: (suggestion: TSuggestion) => string
): PrismBuilderFacetSuggestionButtonSpec[] {
  return prismBuilderAvailableFacetSuggestions(params, key, dimension, suggestions).map((suggestion) => {
    const value = prismBuilderFacetSuggestionValue(dimension, suggestion);
    return {
      text: label(suggestion),
      token: prismBuilderFacetSuggestionTokenText(key, dimension, value)
    };
  });
}

export function renderPrismBuilderFacetTokenInput<TSuggestion extends PrismBuilderFacetSuggestionLike>(
  container: HTMLElement,
  state: PrismBuilderFacetTokenInputState<TSuggestion>,
  handlers: PrismBuilderFacetTokenInputHandlers
): void {
  const row = container.createDiv({ cls: "atom-prism-builder-token-row" });
  row.createDiv({ cls: "atom-prism-builder-token-label", text: state.label });
  const box = row.createDiv({ cls: `atom-prism-builder-token-box is-${state.dimension}` });
  const values = prismBuilderFacetInputValues(state.params, state.key);
  for (const value of values) {
    const chip = box.createEl("button", {
      cls: `atom-prism-builder-chip atom-prism-builder-token is-${state.key.startsWith("exclude") ? "exclude" : "include"}`,
      text: `${prismFacetTokenLabel(value, state.dimension)} ×`,
      attr: { type: "button" }
    });
    chip.addEventListener("click", () => handlers.onRemoveValue(value));
  }
  const input = box.createEl("input", {
    cls: "atom-prism-builder-token-input",
    attr: {
      type: "text",
      placeholder: state.placeholder,
      "aria-label": state.label,
      list: `atom-prism-${state.key}-suggestions`
    }
  });
  renderPrismBuilderFacetDatalist(box, state);
  const commitInput = () => {
    const text = input.value.trim();
    if (!text) return;
    handlers.onCommitTokenText(text);
    input.value = "";
  };
  const suggestionButtons = renderPrismBuilderFacetTokenSuggestions(row, state, handlers);
  let activeSuggestionIndex = -1;
  const setActiveSuggestion = (nextIndex: number) => {
    activeSuggestionIndex = suggestionButtons.length ? nextIndex : -1;
    suggestionButtons.forEach((button, index) => {
      button.toggleClass("is-active", index === activeSuggestionIndex);
      button.setAttr("aria-selected", index === activeSuggestionIndex ? "true" : "false");
    });
  };
  const commitActiveSuggestion = (): boolean => {
    const button = suggestionButtons[activeSuggestionIndex];
    const token = button?.dataset.prismToken;
    if (!token) return false;
    handlers.onCommitTokenText(token);
    input.value = "";
    return true;
  };
  input.addEventListener("keydown", (event) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestionButtons.length) {
      event.preventDefault();
      setActiveSuggestion(prismBuilderNextFacetSuggestionIndex(
        activeSuggestionIndex,
        event.key === "ArrowDown" ? 1 : -1,
        suggestionButtons.length
      ));
      return;
    }
    if (event.key === "Enter" || event.key === "," || event.key === "，") {
      event.preventDefault();
      if (event.key === "Enter" && commitActiveSuggestion()) return;
      commitInput();
    }
    if (event.key === "Escape" && activeSuggestionIndex >= 0) {
      event.preventDefault();
      suggestionButtons.forEach((button) => {
        button.removeClass("is-active");
        button.setAttr("aria-selected", "false");
      });
      activeSuggestionIndex = -1;
    }
    if (event.key === " " && state.dimension === "tag") {
      event.preventDefault();
      commitInput();
    }
    if (event.key === "Backspace" && !input.value && values.length) {
      handlers.onValuesChange(values.slice(0, -1));
    }
  });
  input.addEventListener("blur", commitInput);
  input.addEventListener("paste", () => setTimeout(commitInput, 0));
}

function renderPrismBuilderFacetDatalist<TSuggestion extends PrismBuilderFacetSuggestionLike>(
  container: HTMLElement,
  state: PrismBuilderFacetTokenInputState<TSuggestion>
): void {
  const datalist = container.createEl("datalist", { attr: { id: `atom-prism-${state.key}-suggestions` } });
  for (const suggestion of state.suggestions) {
    datalist.createEl("option", {
      attr: {
        value: prismBuilderFacetSuggestionDatalistValue(state.dimension, suggestion),
        label: state.suggestionOptionLabel(suggestion)
      }
    });
  }
}

function renderPrismBuilderFacetTokenSuggestions<TSuggestion extends PrismBuilderFacetSuggestionLike>(
  container: HTMLElement,
  state: PrismBuilderFacetTokenInputState<TSuggestion>,
  handlers: PrismBuilderFacetTokenInputHandlers
): HTMLButtonElement[] {
  const specs = prismBuilderFacetSuggestionButtonSpecs(
    state.params,
    state.key,
    state.dimension,
    state.suggestions,
    state.suggestionButtonLabel
  );
  if (!specs.length) return [];
  const row = container.createDiv({ cls: `atom-prism-builder-token-suggestions is-${state.dimension}` });
  const buttons: HTMLButtonElement[] = [];
  for (const spec of specs) {
    const button = row.createEl("button", {
      cls: "atom-prism-builder-token-suggestion",
      text: spec.text,
      attr: { type: "button", "data-prism-token": spec.token, "aria-selected": "false" }
    });
    button.addEventListener("mouseenter", () => {
      buttons.forEach((item) => item.removeClass("is-active"));
      button.addClass("is-active");
    });
    button.addEventListener("click", () => handlers.onCommitTokenText(spec.token));
    buttons.push(button);
  }
  return buttons;
}
