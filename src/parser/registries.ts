import type { AtomRecord, MarkdownFileSnapshot, ObjectRecord } from "../types";

export interface AtomTypeDefinition {
  type: string;
  matches(text: string): boolean;
  parseValue(text: string): Record<string, number | string | boolean | null>;
}

export interface ObjectTypeDefinition {
  objectType: string;
  supertags: string[];
  version: string;
}

export class AtomTypeRegistry {
  private readonly definitions = new Map<string, AtomTypeDefinition>();

  register(definition: AtomTypeDefinition): void {
    this.definitions.set(definition.type, definition);
  }

  unregister(type: string): boolean {
    return this.definitions.delete(type);
  }

  has(type: string): boolean {
    return this.definitions.has(type);
  }

  resolve(text: string): AtomTypeDefinition {
    const definitions = [...this.definitions.values()];
    for (const definition of definitions.reverse()) {
      if (definition.type === "event") continue;
      if (definition.matches(text)) return definition;
    }
    const event = this.definitions.get("event");
    if (event) return event;
    return {
      type: "event",
      matches: () => true,
      parseValue: () => ({})
    };
  }

  list(): AtomTypeDefinition[] {
    return Array.from(this.definitions.values());
  }
}

export class ObjectTypeRegistry {
  private readonly definitions = new Map<string, ObjectTypeDefinition>();

  register(definition: ObjectTypeDefinition): void {
    this.definitions.set(definition.objectType, definition);
  }

  unregister(objectType: string): boolean {
    return this.definitions.delete(objectType);
  }

  has(objectType: string): boolean {
    return this.definitions.has(objectType);
  }

  resolve(frontmatter: Record<string, unknown>): ObjectTypeDefinition | null {
    const tags = frontmatterTags(frontmatter);
    for (const definition of this.definitions.values()) {
      if (definition.supertags.some((tag) => tags.includes(tag))) return definition;
    }
    return null;
  }

  list(): ObjectTypeDefinition[] {
    return Array.from(this.definitions.values());
  }
}

export function createDefaultAtomRegistry(): AtomTypeRegistry {
  const registry = new AtomTypeRegistry();
  registry.register({
    type: "bill",
    matches: (text) => /\bBILL\s*:/i.test(text) || /[+-]?\d+(?:\.\d+)?\s*(?:元|CNY|RMB)?/i.test(text),
    parseValue: (text) => {
      const amountMatch = text.match(/([+-]?\d+(?:\.\d+)?)\s*(?:元|CNY|RMB)?/i);
      const billMatch = text.match(/\bBILL\s*:\s*([\d-]{8,10})/i);
      return {
        amount: amountMatch ? Number(amountMatch[1]) : null,
        billDate: billMatch?.[1] ?? null
      };
    }
  });
  registry.register({
    type: "event",
    matches: () => true,
    parseValue: () => ({})
  });
  return registry;
}

export function createDefaultObjectRegistry(): ObjectTypeRegistry {
  const registry = new ObjectTypeRegistry();
  registry.register({ objectType: "wallet", supertags: ["钱包"], version: "walletObject@1" });
  registry.register({ objectType: "person", supertags: ["人物", "人"], version: "personObject@1" });
  registry.register({ objectType: "project", supertags: ["项目"], version: "projectObject@1" });
  registry.register({ objectType: "task", supertags: ["任务"], version: "taskObject@1" });
  return registry;
}

export function frontmatterTags(frontmatter: Record<string, unknown>): string[] {
  const raw = frontmatter.tags;
  if (Array.isArray(raw)) return raw.map(String).map(trimTag).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[,\s]+/).map(trimTag).filter(Boolean);
  return [];
}

function trimTag(tag: string): string {
  return tag.trim().replace(/^#/, "");
}

export interface ParsedMarkdownDocument {
  snapshot: MarkdownFileSnapshot;
  object: ObjectRecord | null;
  atoms: AtomRecord[];
}
