import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { messageOf } from '@/api/client';
import { useInstruments, usePositions, useResolveTickers, useUpdateInstrument, type Instrument, type InstrumentPosition } from '@/api/hooks';
import { useOpenImport } from '@/components/import-sheet';
import { Page } from '@/components/page';
import { T } from '@/components/text';
import { Button, Dot, EmptyState, Failed, Loading, Notice, Panel, Switch, Stale } from '@/components/ui';
import { money, quantity } from '@/lib/format';
import { useInstrumentColor } from '@/lib/instrument-color';
import { FONT, useTheme } from '@/theme';

type Patch = { name?: string; ticker?: string; included?: boolean };

/** Saves when you leave it. Follows the saved value when it changes
 *  elsewhere (ticker lookup), but never under the user's hands. */
function SavedField({ label, saved, onSave, required = false, ...input }: { label: string; saved: string; onSave: (v: string) => void; required?: boolean } & TextInputProps) {
  const { colors } = useTheme();
  const [text, setText] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    if (!editing) setText(saved);
  }
  // `sent` avoids saving twice: once on leaving the field, once on closing.
  const sent = useRef(saved);
  function commit() {
    const trimmed = text.trim();
    if ((required && !trimmed) || trimmed === saved || trimmed === sent.current) return;
    sent.current = trimmed;
    onSave(trimmed);
  }
  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  useEffect(() => {
    sent.current = saved;
  }, [saved]);
  // Going back with the field still active never leaves it.
  useEffect(() => () => latest.current(), []);
  return (
    <View style={{ gap: 6 }}>
      <T v="small" color="muted">
        {label}
      </T>
      <TextInput
        {...input}
        accessibilityLabel={label}
        value={text}
        onChangeText={setText}
        onFocus={() => {
          setEditing(true);
          // Trying again after a failure has to go through.
          sent.current = saved;
        }}
        onBlur={() => {
          setEditing(false);
          if (required && !text.trim()) setText(saved);
          else commit();
        }}
        returnKeyType="done"
        placeholderTextColor={colors.muted}
        cursorColor={colors.accent}
        selectionColor={colors.borderStrong}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface2, borderColor: editing ? colors.accent : 'transparent' }]}
      />
    </View>
  );
}

function Card({ i, color, position, onPatch }: { i: Instrument; color: string; position: InstrumentPosition | null | undefined; onPatch: (patch: Patch) => void }) {
  return (
    <Panel>
      <View style={styles.head}>
        <Dot color={color} />
        <T v="heading" style={{ flex: 1 }}>
          {i.name}
        </T>
        <Switch label={`Conta ${i.name} nel portafoglio`} value={i.included} onChange={(included) => onPatch({ included })} />
      </View>
      <View style={{ gap: 12 }}>
        <SavedField required label="Nome" saved={i.name} onSave={(name) => onPatch({ name })} />
        <SavedField
          label="Ticker"
          placeholder="es. VWCE.MI"
          autoCapitalize="characters"
          autoCorrect={false}
          saved={i.ticker ?? ''}
          onSave={(ticker) => onPatch({ ticker })}
        />
      </View>
      <T v="small" color="muted">
        {!i.included
          ? 'Escluso dal portafoglio'
          : position
            ? `${quantity(position.quantity)} ${position.quantity === 1 ? 'quota' : 'quote'} a ${money(position.avg_cost)} di media, ${money(position.invested)} in tutto, commissioni incluse`
            : position === undefined
              ? '–'
              : 'Nessuna quota in portafoglio'}
        {i.isin && `\nISIN ${i.isin}`}
      </T>
    </Panel>
  );
}

export function Instruments() {
  const { data, error, isRefetching, refetch } = useInstruments();
  const { data: positions, isError: positionsFailed, isRefetching: positionsRefetching, refetch: refetchPositions } = usePositions();
  const update = useUpdateInstrument();
  const resolve = useResolveTickers();
  const colorOf = useInstrumentColor();
  const openImport = useOpenImport();

  const missing = (data ?? []).filter((i) => !i.ticker);
  const positionOf = new Map((positions ?? []).map((p) => [p.instrument.id, p]));
  const found = Object.entries(resolve.data?.resolved ?? {});
  const unresolved = resolve.data?.unresolved ?? [];

  return (
    <Page
      back
      title="Strumenti"
      lead="Qui imposti il ticker da cui prendere i prezzi e scegli cosa conta: uno strumento spento esce da tutte le analisi, ma le sue transazioni restano."
      refreshing={isRefetching || positionsRefetching}
      onRefresh={() => {
        void refetch();
        void refetchPositions();
      }}>
      {data && <Stale error={error} />}
      {!data &&
        (error ? (
          <Failed text="Gli strumenti non si sono caricati" error={messageOf(error)} onRetry={() => void refetch()} />
        ) : (
          <Loading label="Carico gli strumenti" />
        ))}
      {positionsFailed && <Notice tone="error">Quote e costi non si sono caricati. Trascina in giù per riprovare.</Notice>}
      {update.isError && <Notice tone="error">{`Modifica non salvata: ${messageOf(update.error)}`}</Notice>}
      {missing.length > 0 && (
        <Notice
          action={<Button label={resolve.isPending ? 'Cerco…' : "Cerca il ticker dall'ISIN"} disabled={resolve.isPending} onPress={() => resolve.mutate(undefined)} />}>
          {[
            missing.length === 1
              ? `${missing[0].name} non ha un ticker: il suo prezzo non si aggiorna da solo.`
              : `${missing.length} strumenti non hanno un ticker: i loro prezzi non si aggiornano da soli.`,
            unresolved.length > 0 && `Non trovati in automatico, da scrivere a mano: ${unresolved.join(', ')}.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </Notice>
      )}
      {resolve.isError && <Notice tone="error">Ricerca non riuscita. Riprova fra poco.</Notice>}
      {found.length > 0 && <Notice tone="ok">{`Trovati: ${found.map(([name, ticker]) => `${name} (${ticker})`).join(', ')}.`}</Notice>}
      {data?.length === 0 && (
        <EmptyState title="Ancora nessuno strumento" text="Compaiono da soli quando importi i movimenti di Fineco.">
          <Button primary icon="upload_file" label="Importa movimenti" onPress={openImport} />
        </EmptyState>
      )}
      {data?.map((i) => (
        <Card
          key={i.id}
          i={i}
          color={colorOf(i.id)}
          position={positions ? (positionOf.get(i.id) ?? null) : undefined}
          onPatch={(patch) => update.mutate({ id: i.id, ...patch })}
        />
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: { minHeight: 50, borderRadius: 16, borderWidth: 2, paddingHorizontal: 14, fontFamily: FONT, fontSize: 16, fontWeight: '500' },
});
