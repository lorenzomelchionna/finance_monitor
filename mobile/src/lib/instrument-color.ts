import { useInstruments } from '@/api/hooks';
import { SERIES, useTheme } from '@/theme';

/** One fixed colour per instrument, the same everywhere and the same as on
 *  the website: by order of creation, so nothing is repainted when the
 *  weights change. */
export function useInstrumentColor(): (id: number) => string {
  const { isDark, colors } = useTheme();
  const { data } = useInstruments();
  const ids = (data ?? []).map((i) => i.id).sort((a, b) => a - b);
  const palette = isDark ? SERIES.dark : SERIES.light;
  return (id) => palette[ids.indexOf(id)] ?? colors.borderStrong;
}
