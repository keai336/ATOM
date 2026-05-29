export interface ParsedFrontmatter {
  frontmatter: Record<string, unknown>;
  body: string;
  bodyStartLine?: number;
}

export function parseFrontmatter(content: string): ParsedFrontmatter {
  if (!content.startsWith("---")) return { frontmatter: {}, body: content, bodyStartLine: 1 };
  const end = content.indexOf("\n---", 3);
  if (end < 0) return { frontmatter: {}, body: content, bodyStartLine: 1 };
  const yaml = content.slice(3, end).trim();
  const frontmatter: Record<string, unknown> = {};
  const lines = yaml.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (!value) {
      const items: string[] = [];
      while (index + 1 < lines.length) {
        const itemMatch = lines[index + 1].match(/^\s*-\s*(.+?)\s*$/);
        if (!itemMatch) break;
        items.push(unquoteYamlScalar(itemMatch[1]));
        index += 1;
      }
      frontmatter[key] = items;
    } else if (value.startsWith("[") && value.endsWith("]")) {
      frontmatter[key] = value.slice(1, -1).split(",").map((item) => unquoteYamlScalar(item.trim())).filter(Boolean);
    } else if (value.includes(",")) {
      frontmatter[key] = value.split(",").map((item) => unquoteYamlScalar(item.trim())).filter(Boolean);
    } else {
      frontmatter[key] = unquoteYamlScalar(value);
    }
  }
  return { frontmatter, body: content.slice(end + 4), bodyStartLine: content.slice(0, end + 4).split(/\r?\n/).length + 1 };
}

function unquoteYamlScalar(value: string): string {
  return value.replace(/^["']|["']$/g, "");
}
