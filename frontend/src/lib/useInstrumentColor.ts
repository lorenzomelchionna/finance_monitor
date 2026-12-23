import { useInstruments } from "../api/hooks";

const SLOTS = 8;

/** The same hue, deeper on the light theme: a 2px line needs more contrast
 * with white than a bar or a dot does. */
export const lineColor = (color: string) =>
  `light-dark(color-mix(in oklab, ${color} 80%, black), ${color})`;

/** One fixed colour per instrument, the same on every screen. Assigned by
 * creation order rather than by size, so nothing gets repainted when
 * weights change or something is filtered out. */
export function useInstrumentColor(): (id: number) => string {
  const { data } = useInstruments();
  const ids = (data ?? []).map((i) => i.id).sort((a, b) => a - b);
  return (id) => {
    const slot = ids.indexOf(id);
    return slot >= 0 && slot < SLOTS ? `var(--series-${slot + 1})` : "var(--text-faint)";
  };
}
