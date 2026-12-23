import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import bold from 'expo-symbols/androidWeights/bold';
import medium from 'expo-symbols/androidWeights/medium';
import type { ColorValue } from 'react-native';

type Names = Extract<SymbolViewProps['name'], object>;
export type IconName = NonNullable<Names['android']>;

/** Material Symbols, the icons of Android itself. */
export function Icon({
  name,
  size = 24,
  color,
  heavy = false,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
  heavy?: boolean;
}) {
  return (
    <SymbolView
      // The weight is a font file, picked up only when the icon mounts.
      key={heavy ? 'bold' : 'medium'}
      name={{ android: name }}
      weight={{ ios: heavy ? 'bold' : 'medium', android: heavy ? bold : medium }}
      size={size}
      tintColor={color}
    />
  );
}
