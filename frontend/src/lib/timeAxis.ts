import type { TsPoint } from "./timeseries";

/** Month/year tick. The axis previously formatted every point and let
 * Recharts thin them out, which produced duplicate labels ("06/26"
 * twice) whenever two kept ticks fell in the same month. Ticks are now
 * chosen explicitly: one per month boundary, thinned to fit. */
export function monthLabel(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(2)}`;
}

export function pickTicks(points: TsPoint[], max = 8): string[] {
  if (points.length === 0) return [];
  // First date of each distinct month present in the series.
  const firstOfMonth: string[] = [];
  let seen = "";
  for (const p of points) {
    const key = p.date.slice(0, 7);
    if (key !== seen) {
      seen = key;
      firstOfMonth.push(p.date);
    }
  }
  if (firstOfMonth.length <= max) return firstOfMonth;
  const step = Math.ceil(firstOfMonth.length / max);
  return firstOfMonth.filter((_, i) => i % step === 0);
}
