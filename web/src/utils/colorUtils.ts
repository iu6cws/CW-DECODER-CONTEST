export function hslToRgb(
  h: number,
  s: number,
  l: number
): [number, number, number] {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export type WaterfallScheme = "classic" | "amber" | "green" | "viridis" | "gray";
export const WATERFALL_SCHEMES: WaterfallScheme[] = ["classic", "amber", "green", "viridis", "gray"];

// Viridis (matplotlib), 9 punti fra cui si interpola
const VIRIDIS: [number, number, number][] = [
  [68, 1, 84], [71, 44, 122], [59, 81, 139], [44, 113, 142], [33, 144, 141],
  [39, 173, 129], [92, 200, 99], [170, 220, 50], [253, 231, 37],
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function ramp(stops: [number, number, number][], t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  return [0, 1, 2].map((k) => lerp(stops[i][k], stops[i + 1][k], f)) as [number, number, number];
}

/** Colore 0-255 di un livello 0-1 (dopo la gamma) nello schema scelto. */
function schemeColor(scheme: WaterfallScheme, t: number): [number, number, number] {
  switch (scheme) {
    case "amber":
      return ramp([[12, 8, 4], [60, 30, 4], [170, 95, 10], [242, 169, 59], [255, 236, 190]], t);
    case "green":
      return ramp([[3, 12, 6], [8, 50, 22], [30, 140, 60], [90, 230, 120], [220, 255, 225]], t);
    case "viridis":
      return ramp([[8, 10, 30], ...VIRIDIS], t);
    case "gray":
      return ramp([[10, 12, 16], [235, 238, 242]], t);
    default: {
      const hue = (220 * (1 - t)) / 360;
      const [r, g, b] = hslToRgb(hue, 1.0, 0.15 + 0.75 * t);
      return [r, g, b];
    }
  }
}

export function buildColorLUT(
  brightness: number = 1,
  scheme: WaterfallScheme = "classic",
): Array<[number, number, number]> {
  const lut: Array<[number, number, number]> = new Array(256);
  const brightnessScale = Math.max(0, brightness);
  for (let v = 0; v < 256; v++) {
    const t = Math.pow(v / 255, 2.2);
    const [r, g, b] = schemeColor(scheme, t);
    lut[v] = [
      Math.min(255, Math.round(r * brightnessScale)),
      Math.min(255, Math.round(g * brightnessScale)),
      Math.min(255, Math.round(b * brightnessScale)),
    ];
  }
  return lut;
}
