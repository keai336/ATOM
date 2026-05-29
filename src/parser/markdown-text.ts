export const INLINE_TAG_REGEX = /#[^\s#[\]]+/gu;

export function inlineTagNames(text: string): string[] {
  return [...String(text || "").matchAll(INLINE_TAG_REGEX)]
    .map((match) => match[0]
      .replace(/^#/, "")
      .replace(/\[\[[\s\S]*$/, "")
      .replace(/[\[\]]/g, "")
      .trim())
    .filter(Boolean);
}

export function hasJournalTag(text: string): boolean {
  return inlineTagNames(text).includes("\u8bb0\u8d26");
}

export function stripTags(text: string): string {
  return text.replace(INLINE_TAG_REGEX, " ");
}

export function stripTaskMarker(text: string): string {
  return String(text ?? "").replace(/^\s*(?:[-*+]\s*)?\[(?:\s|x|X|\/)\]\s*/, "");
}

export function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
