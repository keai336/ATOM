export function parseDateString(value: string): Date | null {
  if (!value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return startOfDay(parsed);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

export function daysBetween(start: Date, end: Date): number {
  return Math.floor((end.getTime() - start.getTime()) / 86400000);
}

export function isDateInRange(value: Date, start: Date, end: Date): boolean {
  const time = startOfDay(value).getTime();
  return time >= start.getTime() && time <= end.getTime();
}

export function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function formatDateKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5d0, 0x14573, 0x052d0, 0x0a9a8, 0x0e950, 0x06aa0,
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b5a0, 0x195a6,
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0,
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
  0x05aa0, 0x076a3, 0x096d0, 0x04bd7, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0
];

export function leapMonth(year: number): number {
  return LUNAR_INFO[year - 1900] & 0xf;
}

export function monthDays(year: number, month: number): number {
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) ? 30 : 29;
}

export function leapDays(year: number): number {
  return leapMonth(year) ? ((LUNAR_INFO[year - 1900] & 0x10000) ? 30 : 29) : 0;
}

export function lunarYearDays(year: number): number {
  let sum = 348;
  for (let mask = 0x8000; mask > 0x8; mask >>= 1) sum += (LUNAR_INFO[year - 1900] & mask) ? 1 : 0;
  return sum + leapDays(year);
}

export function lunar2Solar(year: number, month: number, day: number): Date {
  let offset = 0;
  for (let current = 1900; current < year; current += 1) offset += lunarYearDays(current);
  const leap = leapMonth(year);
  for (let current = 1; current < month; current += 1) {
    offset += monthDays(year, current);
    if (current === leap) offset += leapDays(year);
  }
  offset += day - 1;
  const date = new Date(new Date(1900, 0, 31).getTime() + offset * 86400000 + 43200000);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function solar2Lunar(value: Date): { year: number; month: number; day: number } {
  let temp = 0;
  const baseDate = new Date(1900, 0, 31);
  let offset = Math.floor((value.getTime() - baseDate.getTime()) / 86400000);
  let index = 1900;
  for (; index < 2050 && offset > 0; index += 1) {
    temp = lunarYearDays(index);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    index -= 1;
  }
  const year = index;
  const leap = leapMonth(index);
  let isLeap = false;
  for (index = 1; index < 13 && offset > 0; index += 1) {
    if (leap > 0 && index === leap + 1 && !isLeap) {
      index -= 1;
      isLeap = true;
      temp = leapDays(year);
    } else {
      temp = monthDays(year, index);
    }
    if (isLeap && index === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && index === leap + 1) {
    if (isLeap) isLeap = false;
    else {
      isLeap = true;
      index -= 1;
    }
  }
  if (offset < 0) {
    offset += temp;
    index -= 1;
  }
  return { year, month: index, day: offset + 1 };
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

export function inDateWindow(day: string, startDate?: string, endDate?: string): boolean {
  const date = parseDate(day);
  if (!date) return !startDate && !endDate;
  const start = parseDate(startDate ?? "");
  const end = parseDate(endDate ?? "");
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}
