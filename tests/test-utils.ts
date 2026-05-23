export interface FakeElementOptions {
  cls?: string;
  text?: string | number;
  type?: string;
  placeholder?: string;
  attr?: Record<string, string>;
}

export interface FakeEvent {
  preventDefault: () => void;
  stopPropagation: () => void;
}

export class FakeElement {
  readonly children: FakeElement[] = [];
  readonly classes = new Set<string>();
  readonly style: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly options: string[] = []; // 用于 option 标签兼容性
  parentElement: FakeElement | null = null;
  tagName: string;
  value = "";
  private textValue = "";
  private listeners = new Map<string, Array<(event: FakeEvent) => void>>();

  constructor(tagName = "div") {
    this.tagName = tagName.toLowerCase();
  }

  get tag(): string {
    return this.tagName;
  }

  get attrs(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const [key, val] of this.attributes.entries()) {
      result[key] = val;
    }
    return result;
  }

  get textContent(): string {
    return this.textValue + this.children.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    this.textValue = String(value ?? "");
    this.children.length = 0;
  }

  empty(): void {
    this.textValue = "";
    this.children.length = 0;
  }

  addClass(cls: string): void {
    for (const token of cls.split(/\s+/).filter(Boolean)) {
      this.classes.add(token);
    }
  }

  toggleClass(cls: string, active: boolean): void {
    if (active) {
      this.classes.add(cls);
    } else {
      this.classes.delete(cls);
    }
  }

  appendText(text: string): void {
    this.textValue += text;
  }

  setText(text: string): void {
    this.textValue = text;
  }

  createDiv(options?: string | FakeElementOptions): FakeElement {
    if (typeof options === "string") {
      return this.createEl("div", { cls: options });
    }
    return this.createEl("div", options);
  }

  createEl(tagName: string, options: FakeElementOptions = {}): FakeElement {
    const child = new FakeElement(tagName);
    child.parentElement = this;
    if (options.cls) child.addClass(options.cls);
    if (options.text !== undefined) child.appendText(String(options.text));
    if (options.type) child.setAttribute("type", options.type);
    if (options.placeholder) child.setAttribute("placeholder", options.placeholder);
    for (const [key, value] of Object.entries(options.attr ?? {})) {
      child.setAttribute(key, value);
    }
    this.children.push(child);
    if (tagName.toLowerCase() === "option" && options.text !== undefined) {
      this.options.push(String(options.text));
    }
    return child;
  }

  appendChild(child: FakeElement): FakeElement {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  removeChild(child: FakeElement): FakeElement {
    const index = this.children.indexOf(child);
    if (index >= 0) {
      this.children.splice(index, 1);
    }
    return child;
  }

  remove(): void {
    this.parentElement?.removeChild(this);
  }

  setAttribute(key: string, value: string): void {
    this.attributes.set(key, value);
    if (key === "value") {
      this.value = value;
    }
    if (key.startsWith("data-")) {
      const datasetKey = key.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      this.dataset[datasetKey] = value;
    }
  }

  getAttribute(key: string): string | null {
    return this.attributes.get(key) ?? null;
  }

  addEventListener(type: string, listener: (event: FakeEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  dispatch(event: string): void {
    const fakeEv: FakeEvent = {
      preventDefault: () => undefined,
      stopPropagation: () => undefined
    };
    for (const listener of this.listeners.get(event) ?? []) {
      listener(fakeEv);
    }
  }

  click(): void {
    this.dispatch("click");
  }

  querySelectorAll(selector?: string): FakeElement[] {
    if (!selector) {
      return this.children;
    }
    const tags = new Set(selector.split(",").map((item) => item.trim().toLowerCase()));
    return this.descendants().filter((item) => tags.has(item.tagName));
  }

  findByClass(cls: string): FakeElement | null {
    return this.descendants(true).find((item) => item.classes.has(cls)) ?? null;
  }

  findByTag(tagName: string): FakeElement | null {
    return this.descendants(true).find((item) => item.tagName === tagName.toLowerCase()) ?? null;
  }

  text(): string {
    return [
      this.tagName,
      ...this.classes,
      ...[...this.attributes.entries()].flatMap(([key, value]) => [key, value]),
      this.textValue,
      ...this.children.map((child) => child.text())
    ].join(" ");
  }

  private descendants(includeSelf = false): FakeElement[] {
    const result: FakeElement[] = includeSelf ? [this] : [];
    for (const child of this.children) {
      result.push(child, ...child.descendants(true));
    }
    return result;
  }
}

export function findByAttr(root: FakeElement, key: string, value: string): FakeElement | null {
  if (root.attributes.get(key) === value) return root;
  for (const child of root.children) {
    const match = findByAttr(child, key, value);
    if (match) return match;
  }
  return null;
}

export function findByTag(root: FakeElement, tag: string): FakeElement | null {
  if (root.tagName === tag.toLowerCase()) return root;
  for (const child of root.children) {
    const match = findByTag(child, tag);
    if (match) return match;
  }
  return null;
}
