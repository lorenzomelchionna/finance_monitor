import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { forgetCredentials } from '@/api/session';
import { Icon, type IconName } from '@/components/icon';
import { useOpenImport } from '@/components/import-sheet';
import { Page } from '@/components/page';
import { useSheet } from '@/components/sheet';
import { T } from '@/components/text';
import { Button, Panel, Segmented } from '@/components/ui';
import { readThemeChoice, saveThemeChoice, useTheme, type ThemeChoice } from '@/theme';

function Row({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.accentBg : colors.surface }]}>
      <View style={[styles.icon, { backgroundColor: colors.accentBg }]}>
        <Icon name={icon} color={colors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <T v="strong">{title}</T>
        <T v="small" color="muted">
          {text}
        </T>
      </View>
    </Pressable>
  );
}

export function More() {
  const openImport = useOpenImport();
  const sheet = useSheet();
  const [theme, setTheme] = useState<ThemeChoice>(readThemeChoice);
  const go = (href: Href) => () => router.push(href);

  return (
    <Page title="Altro">
      <View style={styles.group}>
        <Row icon="receipt_long" title="Transazioni" text="Acquisti, vendite e commissioni, mese per mese" onPress={go('/transazioni')} />
        <Row icon="tune" title="Strumenti" text="Nomi, ticker e cosa conta nel portafoglio" onPress={go('/strumenti')} />
        <Row icon="upload_file" title="Importa movimenti" text="Dall'export di Fineco, in formato .xlsx" onPress={openImport} />
      </View>
      <Panel title="Tema">
        <Segmented
          label="Tema"
          value={theme}
          onChange={(choice) => {
            setTheme(choice);
            saveThemeChoice(choice);
          }}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'light', label: 'Chiaro' },
            { value: 'dark', label: 'Scuro' },
          ]}
        />
      </Panel>
      <View style={styles.group}>
        <Row
          icon="logout"
          title="Esci"
          text="Toglie la password da questo telefono"
          onPress={() =>
            sheet.open(
              'Vuoi uscire?',
              <View style={{ gap: 16 }}>
                <T color="muted">Per rientrare ti servirà la password.</T>
                <Button
                  primary
                  label="Esci"
                  onPress={() => {
                    sheet.close();
                    forgetCredentials();
                  }}
                />
              </View>,
            )
          }
        />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  // Close together and round only outside: one list, not three cards.
  group: { gap: 3, borderRadius: 28, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 6 },
  icon: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
