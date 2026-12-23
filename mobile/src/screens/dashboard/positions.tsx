import { parseLocaleNumber } from '@shared/number';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { useSetManualPrice, type Position } from '@/api/hooks';
import { Icon } from '@/components/icon';
import { T } from '@/components/text';
import { Button, Dot, Metric, Metrics, NumberField } from '@/components/ui';
import { money, percent, quantity, signedMoney, signedPercent, toneOf } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useInstrumentColor } from '@/lib/instrument-color';
import { useTheme } from '@/theme';

const XIRR =
  "Rendimento annualizzato (XIRR): tiene conto di quando hai fatto ogni acquisto. Con meno di un anno di storia tende a esagerare, in un senso o nell'altro.";

function ManualPrice({ position }: { position: Position }) {
  const save = useSetManualPrice();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  if (position.exclusion_reason === 'missing_fx') return <T color="muted">Manca il cambio.</T>;

  function submit() {
    const price = parseLocaleNumber(text);
    setInvalid(!(price > 0));
    if (price > 0) save.mutate({ instrumentId: position.instrument_id, price, currency: position.price_currency });
  }
  return (
    <View style={{ gap: 12 }}>
      <NumberField label="Manca il prezzo: scrivilo qui" suffix={position.price_currency} value={text} onChange={setText} invalid={invalid} />
      {(invalid || save.isError) && (
        <T v="small" tone="neg">
          {invalid ? 'Scrivi un prezzo maggiore di zero.' : messageOf(save.error)}
        </T>
      )}
      <Button label={save.isPending ? 'Salvo…' : 'Salva'} disabled={save.isPending} onPress={submit} />
    </View>
  );
}

function Row({ p, color, total, currency }: { p: Position; color: string; total: number; currency: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(p.value_base === null);
  const weight = p.value_base !== null && total > 0 ? p.value_base / total : null;
  const ret = p.pnl_base !== null && p.cost_base ? p.pnl_base / p.cost_base : null;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        android_ripple={{ color: colors.accentBg }}
        onPress={() => {
          haptic();
          setOpen(!open);
        }}
        style={styles.row}>
        <Dot color={color} />
        <View style={{ flex: 1 }}>
          <T v="strong">{p.instrument_name}</T>
          <T v="small" color="muted">
            {weight !== null ? percent(weight) : 'Fuori dai totali'}
            {p.price_status === 'manual' && ', prezzo manuale'}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="strong">{p.value_base !== null ? money(p.value_base, currency) : '–'}</T>
          {ret !== null && (
            <T v="small" tone={toneOf(p.pnl_base)}>
              {signedPercent(ret)}
            </T>
          )}
        </View>
        <Icon name={open ? 'expand_less' : 'expand_more'} size={20} color={colors.muted} />
      </Pressable>
      {open && (
        <View style={styles.details}>
          {p.value_base === null && <ManualPrice position={p} />}
          <Metrics>
            <Metric label="Guadagno" value={p.pnl_base !== null ? signedMoney(p.pnl_base, currency) : '–'} tone={toneOf(p.pnl_base)} />
            <Metric label="Costo" value={p.cost_base !== null ? money(p.cost_base, currency) : '–'} />
            <Metric label="Annualizzato" tip={XIRR} value={p.xirr !== null ? signedPercent(p.xirr) : '–'} tone={toneOf(p.xirr)} />
            <Metric label="Quote" value={quantity(p.quantity)} />
          </Metrics>
          <Button
            icon="show_chart"
            label="Apri lo storico"
            onPress={() => router.navigate({ pathname: '/storico', params: { etf: p.instrument_id } })}
          />
        </View>
      )}
    </View>
  );
}

export function Positions({ positions, total, currency }: { positions: Position[]; total: number; currency: string }) {
  const colorOf = useInstrumentColor();
  const rows = [...positions].sort((a, b) => (b.value_base ?? -1) - (a.value_base ?? -1));
  return (
    <View>
      <View importantForAccessibility="no-hide-descendants" style={styles.allocation}>
        {rows
          .filter((p) => p.value_base)
          .map((p) => (
            <View key={p.instrument_id} style={{ flexGrow: p.value_base ?? 0, backgroundColor: colorOf(p.instrument_id), borderRadius: 4 }} />
          ))}
      </View>
      {rows.map((p) => (
        <Row key={p.instrument_id} p={p} color={colorOf(p.instrument_id)} total={total} currency={currency} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  allocation: { flexDirection: 'row', height: 14, gap: 3, borderRadius: 7, overflow: 'hidden', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 10 },
  details: { gap: 16, paddingTop: 6, paddingBottom: 18, paddingLeft: 22 },
});
