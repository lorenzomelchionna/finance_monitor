/** Geometry of the charts, apart from the drawing so it can be tested. */

/** Round values that cover the range, about `count` of them. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw * 0.999) ?? raw;
  const ticks: number[] = [];
  for (let i = Math.floor(min / step + 1e-9); i <= Math.ceil(max / step - 1e-9); i++) {
    // Off the integer, or 0.1 + 0.2 would creep in.
    ticks.push(Number((i * step).toPrecision(12)));
  }
  return ticks;
}

export interface XY {
  x: number;
  y: number;
}

const at = (p: XY) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;

export function linePath(points: XY[]): string {
  return points.length ? `M${points.map(at).join('L')}` : '';
}

/** Between two lines with the same x, the first from the left and the other back. */
export function bandPath(top: XY[], bottom: XY[]): string {
  return top.length ? `M${top.map(at).join('L')}L${[...bottom].reverse().map(at).join('L')}Z` : '';
}

/** Splits the band between a value and a reference where they cross, so
 *  each side can have its colour. `rows` has both, in data units. */
export function splitAtCrossings(rows: { x: number; value: number; base: number }[]) {
  const all: typeof rows = [];
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    if (prev) {
      const a = prev.value - prev.base;
      const b = row.value - row.base;
      if (a * b < 0) {
        const t = a / (a - b);
        const base = prev.base + (row.base - prev.base) * t;
        all.push({ x: prev.x + (row.x - prev.x) * t, value: base, base });
      }
    }
    all.push(row);
  });
  return all;
}
