export type AtomValueVector = Record<string, number | string | boolean | null>;

export function hasNonZeroVector(value: AtomValueVector): boolean {
  return Number(value.amount ?? 0) !== 0
    || Number(value.money ?? 0) !== 0
    || Number(value.time ?? 0) !== 0
    || Number(value.emotion ?? 0) !== 0;
}

export function stripProtocolText(text: string): string {
  return text
    .replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "")
    .replace(/\bLIFE\s*:\s*\d+(?:@@|@[^\s;,，]*)?/gi, "")
    .replace(/\bMULTI\s*:\s*[^\s;,，]+/gi, "")
    .replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseBillValue(text: string, valueText?: string): AtomValueVector {
  const source = `${text} ${valueText ?? ""}`;
  const amountMatch = valueText?.match(/([+-]?\d+(?:\.\d+)?)/)
    ?? source.match(/([+-]?\d+(?:\.\d+)?)\s*(?:元|CNY|RMB)/i)
    ?? source.replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "").match(/([+-]?\d+(?:\.\d+)?)/);
  const billMatch = source.match(/\bBILL\s*:\s*([\d-]{8,10})/i);
  return {
    amount: amountMatch ? Number(amountMatch[1]) : null,
    billDate: billMatch?.[1] ?? null
  };
}

export function parseEventValue(valueText?: string): AtomValueVector {
  if (!valueText) return { money: 0, time: 0, emotion: 0, valueDefaulted: true };
  const numbers = valueText.match(/[+-]?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length >= 2) return { money: 0, time: numbers[0], emotion: numbers[1], valueDefaulted: false };
  if (numbers.length === 1) return { money: 0, time: numbers[0], emotion: 0, valueDefaulted: false };
  return { money: 0, time: 0, emotion: 0, valueDefaulted: true };
}

export function isValueLine(text: string): boolean {
  if (/\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text)) return false;
  if (text.includes("[[") || text.includes("#")) return false;

  const clean = stripTags(stripProtocolText(text))
    .replace(/\[\[.*?\]\]/g, "")
    .replace(/[\[\]]/g, "")
    .replace(/^[,，]\s*|\s*[,，]$/g, "")
    .trim();
  return /^-?\d+(?:\.\d+)?(?:\s*[,，\s]\s*-?\d+(?:\.\d+)?){0,2}$/.test(clean);
}

export function isProtocolOnlyLine(text: string): boolean {
  const withoutProtocols = stripProtocolText(text).replace(/[;；,，]/g, " ").trim();
  return withoutProtocols.length === 0 && /\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text)
    || /^\s*(?:\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?)(?:#\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?)*\s*$/.test(text)
    || /^\s*(?:REPAY|还款)\s*:\s*[^\s;,，]+/i.test(text);
}

export function looksLikeMalformedValueLine(text: string): boolean {
  const clean = stripTags(stripProtocolText(text)).replace(/\[\[[^\]]+\]\]/g, "").trim();
  return /[+-]?\d/.test(clean)
    && /\b(?:心情|emotion|专注|focus|time|amount|金额|元)\b|[:：]/i.test(clean);
}

export function hasInlineCurrencyAmount(text: string): boolean {
  return /(?:^|\s)[+-]?\d+(?:\.\d+)?\s+(?:元|CNY|RMB)(?=\s|$|[;；,，])/i.test(stripProtocolText(text));
}

const INLINE_TAG_REGEX = /#[^\s#[\]]+/gu;

function stripTags(text: string): string {
  return text.replace(INLINE_TAG_REGEX, " ");
}
