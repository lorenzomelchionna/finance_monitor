/** Shared chart styling. SVG presentation attributes accept var(), so
 * charts use the CSS tokens directly and follow theme changes live. */
export const chart = {
  axis: "var(--text-muted)",
  grid: "var(--border)",
  accent: "var(--accent)",
  paid: "var(--paid)",
  text: "var(--text)",
  surface: "var(--surface)",
  pos: "var(--pos)",
  neg: "var(--neg)",
  muted: "var(--text-muted)",
};

/** No axis line, no tick marks, muted labels: the data carries the ink. */
export const axisProps = {
  stroke: "transparent",
  tick: { fill: chart.axis, fontSize: 12 },
  tickLine: false,
  axisLine: false,
} as const;

export const gridProps = { stroke: chart.grid, vertical: false } as const;

/** Recharts' entrance animation can leave charts blank, so every series
 * opts out. */
export const noAnimation = { isAnimationActive: false } as const;
