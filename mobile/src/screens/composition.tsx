import { compositionLabel, OTHER } from '@shared/labels';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { useComposition, useRefreshComposition } from '@/api/hooks';
import { Page } from '@/components/page';
import { T } from '@/components/text';
import { Button, EmptyState, Failed, IconButton, InstrumentPicker, Loading, Notice, Panel, Stale } from '@/components/ui';
import { percent } from '@/lib/format';
import { useInstrumentColor } from '@/lib/instrument-color';
import { useTheme } from '@/theme';

const DIMENSIONS = [
  { key: 'geography', title: 'Paesi', empty: 'Nessun dato geografico.' },
  { key: 'sector', title: 'Settori', empty: 'Nessun dato settoriale: gli ETF obbligazionari non ne hanno.' },
] as const;

const TOP = 10;

function Ranking({ slices, color }: { slices: { key: string; weight: number }[]; color: string }) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  // "Other" is a remainder, not a country: always last, whatever its size.
  const ranked = [
    ...slices.filter((s) => s.key !== OTHER).sort((a, b) => b.weight - a.weight),
    ...slices.filter((s) => s.key === OTHER),
  ];
  const max = Math.max(...ranked.map((s) => s.weight));
  const collapsible = ranked.length > TOP + 2;
  const hidden = ranked.slice(TOP).reduce((sum, s) => sum + s.weight, 0);
  return (
    <View style={{ gap: 14 }}>
      {(collapsible && !expanded ? ranked.slice(0, TOP) : ranked).map((s) => (
        <View key={s.key} accessible style={{ gap: 5 }}>
          <View style={styles.row}>
            <T style={{ flex: 1 }}>{compositionLabel(s.key)}</T>
            <T v="strong">{percent(s.weight)}</T>
          </View>
          <View style={[styles.bar, { width: `${(s.weight / max) * 100}%`, backgroundColor: s.key === OTHER ? colors.paid : color }]} />
        </View>
      ))}
      {collapsible && (
        <Button
          label={expanded ? `Mostra i primi ${TOP}` : `Mostra gli altri ${ranked.length - TOP} (${percent(hidden)})`}
          onPress={() => setExpanded(!expanded)}
        />
      )}
    </View>
  );
}

export function Composition() {
  const { colors } = useTheme();
  const { etf } = useLocalSearchParams<{ etf?: string }>();
  const { data, error, isRefetching, refetch } = useComposition();
  const refresh = useRefreshComposition();
  const colorOf = useInstrumentColor();
  const selected = data?.instruments.find((i) => String(i.instrument_id) === etf) ?? null;

  return (
    <Page
      title="Composizione"
      lead="Dove sono investiti davvero i tuoi soldi, guardando dentro gli ETF."
      refreshing={isRefetching || refresh.isPending}
      onRefresh={() => void refetch()}
      action={<IconButton icon="refresh" label="Aggiorna i dati da JustETF" disabled={refresh.isPending} onPress={() => refresh.mutate(undefined)} />}>
      {refresh.isError && <Notice tone="error">{`Dati non aggiornati: ${messageOf(refresh.error)}`}</Notice>}
      {refresh.data && refresh.data.failed.length > 0 && (
        <Notice>{`Non aggiornati: ${refresh.data.failed.join(', ')}. Riprova fra poco.`}</Notice>
      )}
      {data && <Stale error={error} />}
      {!data &&
        (error ? (
          <Failed text="La composizione non si è caricata" error={messageOf(error)} onRetry={() => void refetch()} />
        ) : (
          <Loading label="Carico la composizione" height={360} />
        ))}
      {data?.instruments.length === 0 && (
        <EmptyState title="Ancora nessun dato" text="Scarica da JustETF paesi e settori dei tuoi ETF.">
          <Button primary label="Aggiorna dati" disabled={refresh.isPending} onPress={() => refresh.mutate(undefined)} />
        </EmptyState>
      )}
      {data && data.instruments.length > 0 && (
        <>
          <InstrumentPicker
            allLabel="Portafoglio"
            items={data.instruments.map((i) => ({ id: i.instrument_id, name: i.name, color: colorOf(i.instrument_id) }))}
            value={selected?.instrument_id ?? null}
            onChange={(id) => router.setParams({ etf: id === null ? undefined : String(id) })}
          />
          {DIMENSIONS.map(({ key, title, empty }) => {
            const slices = (selected ? selected.dimensions[key] : data.dimensions[key]) ?? [];
            const missing = data.missing[key] ?? [];
            const coverage = data.coverage[key] ?? 0;
            return (
              <Panel
                key={key}
                title={title}
                aside={
                  !selected &&
                  coverage < 0.995 && (
                    <T v="small" color="muted">
                      sul {percent(coverage, 0)} del valore
                    </T>
                  )
                }>
                {slices.length === 0 ? (
                  <T color="muted">{empty}</T>
                ) : (
                  <Ranking key={selected?.instrument_id ?? 'all'} slices={slices} color={selected ? colorOf(selected.instrument_id) : colors.accent} />
                )}
                {!selected && missing.length > 0 && (
                  <T v="small" color="muted">
                    Non conta {missing.join(', ')}, senza dati per questa voce.
                  </T>
                )}
              </Panel>
            );
          })}
          <T v="small" color="muted" style={{ paddingHorizontal: 4 }}>
            Dati di JustETF, fonte pubblica non ufficiale. Per cifre esatte fa fede il factsheet dell&apos;ETF.
          </T>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  bar: { height: 10, minWidth: 4, borderRadius: 5 },
});
