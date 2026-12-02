/**
 * Farben vorab mischen: die Bodentextur liegt immer auf der Grundfarbe ihrer Fläche, also wird das
 * Ergebnis einmal ausgerechnet und deckend gezeichnet, statt dass Skia bei starkem Zoom pro Pixel
 * mischt. Wo sich zwei Texturschichten überlagern, dunkelt die obere die untere nicht weiter ab;
 * bei Erde und Gras fällt das nicht auf.
 */

const parse = (hex: string): [number, number, number] => {
  const value = hex.replace("#", "");

  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;

  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
};

const toHex = (channel: number): string =>
  Math.max(0, Math.min(255, Math.round(channel)))
    .toString(16)
    .padStart(2, "0");

/** `color` mit `alpha` über `base` gelegt, als deckende Farbe. */
export const over = (base: string, color: string, alpha: number): string => {
  const [br, bg, bb] = parse(base);
  const [cr, cg, cb] = parse(color);
  const mix = (b: number, c: number) => b + (c - b) * alpha;

  return `#${toHex(mix(br, cr))}${toHex(mix(bg, cg))}${toHex(mix(bb, cb))}`;
};
