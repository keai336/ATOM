export type QuerySource = "atoms" | "objects" | "extensions" | "projections";
export type QueryOperator = "=" | "!=" | ">" | "<" | ">=" | "<=" | "contains" | "startsWith" | "isEmpty" | "isNotEmpty";
export type QueryDisplay = "table" | "list" | "cards" | "timeline";

export interface QueryWhereClause {
  field: string;
  operator: QueryOperator;
  value: string | number | boolean | null;
}

export interface QuerySort {
  field: string;
  direction: "asc" | "desc";
}

export interface QuerySpec {
  from: QuerySource;
  where: QueryWhereClause[];
  sort?: QuerySort;
  limit?: number;
  display: QueryDisplay;
  columns: string[];
}

export class QueryParseError extends Error {
  constructor(message: string, readonly line?: number) {
    super(line ? `Line ${line}: ${message}` : message);
    this.name = "QueryParseError";
  }
}

const SOURCES = new Set<QuerySource>(["atoms", "objects", "extensions", "projections"]);
const DISPLAYS = new Set<QueryDisplay>(["table", "list", "cards", "timeline"]);
const WHERE_EMPTY_PATTERN = /^([A-Za-z0-9_.-]+)\s*(isEmpty|isNotEmpty)\s*$/i;
const WHERE_PATTERN = /^([A-Za-z0-9_.-]+)\s*(>=|<=|!=|=|>|<|contains|startsWith)\s*(.+)$/i;

export function parseQueryBlock(source: string): QuerySpec {
  const where: QueryWhereClause[] = [];
  let from: QuerySource | undefined;
  let sort: QuerySort | undefined;
  let limit: number | undefined;
  let display: QueryDisplay = "table";
  let columns: string[] = [];

  source.split(/\r?\n/).forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) return;

    const separator = line.indexOf(":");
    if (separator < 0) throw new QueryParseError("Expected key: value syntax.", lineNumber);
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (!value) throw new QueryParseError(`Missing value for ${key}.`, lineNumber);

    switch (key) {
      case "from":
        from = parseSource(value, lineNumber);
        break;
      case "where":
        where.push(parseWhere(value, lineNumber));
        break;
      case "sort":
        sort = parseSort(value, lineNumber);
        break;
      case "limit":
        limit = parseLimit(value, lineNumber);
        break;
      case "display":
        display = parseDisplay(value, lineNumber);
        break;
      case "columns":
        columns = value.split(",").map((column) => column.trim()).filter(Boolean);
        if (!columns.length) throw new QueryParseError("Columns must include at least one field.", lineNumber);
        break;
      default:
        throw new QueryParseError(`Unknown query key "${key}".`, lineNumber);
    }
  });

  if (!from) throw new QueryParseError("Missing required from clause.");
  return { from, where, sort, limit, display, columns: columns.length ? columns : defaultColumns(from) };
}

function parseSource(value: string, line: number): QuerySource {
  const source = value.toLowerCase() as QuerySource;
  if (!SOURCES.has(source)) throw new QueryParseError(`Unsupported source "${value}".`, line);
  return source;
}

function parseDisplay(value: string, line: number): QueryDisplay {
  const display = value.toLowerCase() as QueryDisplay;
  if (!DISPLAYS.has(display)) throw new QueryParseError(`Unsupported display "${value}".`, line);
  return display;
}

function parseWhere(value: string, line: number): QueryWhereClause {
  const emptyMatch = value.match(WHERE_EMPTY_PATTERN);
  if (emptyMatch) return { field: emptyMatch[1], operator: normalizeOperator(emptyMatch[2]), value: null };
  const match = value.match(WHERE_PATTERN);
  if (!match) throw new QueryParseError("Invalid where clause.", line);
  const operator = normalizeOperator(match[2]);
  return { field: match[1], operator, value: parseLiteral(match[3]) };
}

function normalizeOperator(value: string): QueryOperator {
  const lower = value.toLowerCase();
  if (lower === "startswith") return "startsWith";
  if (lower === "isempty") return "isEmpty";
  if (lower === "isnotempty") return "isNotEmpty";
  return value as QueryOperator;
}

function parseSort(value: string, line: number): QuerySort {
  const [field, direction = "asc", ...rest] = value.split(/\s+/).filter(Boolean);
  if (!field || rest.length) throw new QueryParseError("Sort must be: field [asc|desc].", line);
  const normalized = direction.toLowerCase();
  if (normalized !== "asc" && normalized !== "desc") throw new QueryParseError("Sort direction must be asc or desc.", line);
  return { field, direction: normalized };
}

function parseLimit(value: string, line: number): number {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1) throw new QueryParseError("Limit must be a positive integer.", line);
  return limit;
}

function parseLiteral(value: string): string | number | boolean | null {
  const trimmed = value.trim();
  const quoted = trimmed.match(/^(['"])(.*)\1$/);
  if (quoted) return quoted[2];
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) && trimmed !== "" ? numeric : trimmed;
}

function defaultColumns(from: QuerySource): string[] {
  switch (from) {
    case "atoms":
      return ["displayText", "atomType", "occurredAt", "sourcePath"];
    case "objects":
      return ["name", "objectType", "supertag", "sourcePath"];
    case "extensions":
      return ["namespace", "ownerType", "ownerId", "version"];
    case "projections":
      return ["namespace", "key", "ownerId", "dirty"];
  }
}
