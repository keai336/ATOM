const PROJECT_IDENTITY_TAGS = new Set(["项目", "project", "人物", "person", "任务", "task", "钱包", "wallet"]);

export function projectTagFromConfig(config: Record<string, unknown>): string {
  const explicit = firstConfigText(config, [
    "projectTag",
    "项目标签",
    "projectCategory",
    "项目分类",
    "category",
    "classification",
    "group",
    "分组",
    "板块",
    "领域",
    "分类"
  ]);
  if (explicit) return explicit;

  return firstTagValue([config["标签"], config.tags, config.tag]);
}

export function projectNumericConfig(config: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = config[key];
    if (value === undefined || value === null || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

function firstConfigText(config: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const text = firstTagValue([config[key]]);
    if (text) return text;
  }
  return "";
}

function firstTagValue(values: unknown[]): string {
  for (const value of values) {
    const candidates = Array.isArray(value) ? value : [value];
    for (const candidate of candidates) {
      const text = normalizeProjectTag(candidate);
      if (text && !PROJECT_IDENTITY_TAGS.has(text.toLowerCase())) return text;
    }
  }
  return "";
}

function normalizeProjectTag(value: unknown): string {
  let text = String(value ?? "").trim();
  const wiki = text.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
  if (wiki) text = wiki[2] ?? wiki[1] ?? "";
  text = text
    .replace(/^#/, "")
    .replace(/\.md$/i, "")
    .trim();
  const lastSlash = text.lastIndexOf("/");
  if (lastSlash >= 0) text = text.slice(lastSlash + 1).trim();
  return text;
}
