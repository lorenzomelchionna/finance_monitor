import { Host } from '@expo/ui';
import { ModalBottomSheet, RNHostView } from '@expo/ui/jetpack-compose';
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { T } from './text';
import { useTheme } from '@/theme';

interface Content {
  title: string;
  body: ReactNode;
}

interface Sheet {
  open: (title: string, body: ReactNode) => void;
  close: () => void;
}

const SheetContext = createContext<Sheet>({ open: () => {}, close: () => {} });

export const useSheet = () => use(SheetContext);

/** The bottom sheet of Android itself (Material 3), one for the whole app. */
export function SheetProvider({ children }: { children: ReactNode }) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const [content, setContent] = useState<Content | null>(null);
  const close = useCallback(() => setContent(null), []);
  const sheet = useMemo<Sheet>(() => ({ open: (title, body) => setContent({ title, body }), close }), [close]);

  return (
    <SheetContext value={sheet}>
      {children}
      {content && (
        <Host matchContents colorScheme={isDark ? 'dark' : 'light'} style={styles.host}>
          <ModalBottomSheet
            onDismissRequest={close}
            skipPartiallyExpanded
            containerColor={colors.surface}
            contentColor={colors.text}>
            <RNHostView matchContents>
              <View style={[styles.content, { width: Math.min(width, 640) }]}>
                <T v="heading" accessibilityRole="header">
                  {content.title}
                </T>
                {typeof content.body === 'string' ? <T color="muted">{content.body}</T> : content.body}
              </View>
            </RNHostView>
          </ModalBottomSheet>
        </Host>
      )}
    </SheetContext>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute' },
  content: { paddingHorizontal: 24, paddingBottom: 32, gap: 12 },
});
