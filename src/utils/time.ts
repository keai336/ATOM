export function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

export function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}
