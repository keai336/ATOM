export function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function formatDateKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function parseDate(value: string): Date | null {
  const normalized = String(value ?? "").trim();
  const compact = normalized.match(/^(\d{4})(\d{2})(\d{2})$/);
  const parsed = new Date(compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function dateFromTimestamp(value: number | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateKey(date);
}

export function normalizeDateString(value: string | undefined): string {
  const date = parseDate(value ?? "");
  return date ? formatDateKey(date) : "";
}
