export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(" ");

/** A steady small number from an id, so each card always sits at the same angle. */
export function tiltFor(id: string, range: number): number {
  let n = 0;
  for (const char of id) n = (n * 31 + char.charCodeAt(0)) % 1009;
  return Number(((n / 1009 - 0.5) * 2 * range).toFixed(2));
}
