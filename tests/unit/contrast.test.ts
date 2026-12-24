import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Rgb = [number, number, number];
const css = readFileSync("src/app/globals.css", "utf8");

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (over: Rgb, under: Rgb, alpha: number): Rgb => over.map((v, i) => v * alpha + under[i] * (1 - alpha)) as Rgb;
function luminance(color: Rgb): number {
  const [r, g, b] = color.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const NOTES = ["note-butter", "note-blush", "note-sage", "note-sky", "note-lilac"];
const WASHES = ["urgent-wash", "high-wash", "medium-wash", "low-wash"];
/** Text colour, then every surface the app sets it on. */
const PAIRS: [string, string[]][] = [
  ["ink", ["paper", "paper-dim", "wall", "wall-deep", "plum-soft", "sage", ...WASHES]],
  ["ink-soft", ["paper", "paper-dim", "wall"]],
  ["on-plum", ["plum"]],
  ["danger", ["paper", "paper-dim"]],
  ["kraft-ink", ["kraft"]],
  ["note-ink", NOTES],
];

describe.each([["daylight", ":root"], ["lamplight", '[data-theme="dark"]']])("%s text contrast", (_name, selector) => {
  const t = tokens(selector);
  it.each(PAIRS.flatMap(([text, surfaces]) => surfaces.map((surface) => [text, surface])))("%s on %s is at least 4.5:1", (text, surface) => {
    expect(contrast(rgb(t[text]), rgb(t[surface]))).toBeGreaterThanOrEqual(4.5);
  });

  it("holds on tinted surfaces", () => {
    const [paper, soft] = [rgb(t.paper), rgb(t["ink-soft"])];
    expect(contrast(rgb(t.danger), mix(rgb(t.danger), paper, 0.1)), "danger button").toBeGreaterThanOrEqual(4.5);
    expect(contrast(soft, mix(rgb(t["plum-soft"]), paper, 0.7)), "calendar day").toBeGreaterThanOrEqual(4.5);
    expect(contrast(soft, mix(paper, rgb(t.sage), 0.62)), "completed card").toBeGreaterThanOrEqual(4.5);
  });
});
