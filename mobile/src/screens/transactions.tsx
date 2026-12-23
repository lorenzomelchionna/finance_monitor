import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { useInstruments, useTransactions, type Transaction } from '@/api/hooks';
import { useOpenImport } from '@/components/import-sheet';
import { Page } from '@/components/page';
import { T } from '@/components/text';
import { Button, Dot, EmptyState, Failed, IconButton, InstrumentPicker, Loading, Metric, Metrics, Panel, Stale } from '@/components/ui';
import { money, monthName, quantity, shortDate } from '@/lib/format';
import { useInstrumentColor } from '@/lib/instrument-color';
import { useTheme } from '@/theme';

const net = (rows: Transaction[]) => rows.reduce((sum, t) => sum + (t.sign === 'A' ? t.gross_amount : -t.gross_amount), 0);

export function Transactions() {
  const { colors } = useTheme();
  const { data, error, isRefetching, refetch } = useTransactions();
  const { data: instruments } = useInstruments();
  const colorOf = useInstrumentColor();
  const openImport = useOpenImport();
  const [filter, setFilter] = useState<number | null>(null);

  // The user's own names, not the broker's ("VAN FTSE ALL USD-AC").
  const names = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of data ?? []) map.set(t.instrument_id, t.name);
    for (const i of instruments ?? []) if (map.has(i.id)) map.set(i.id, i.name);
    return map;
  }, [data, instruments]);

  const rows = useMemo(() => (data ?? []).filter((t) => filter === null || t.instrument_id === filter), [data, filter]);
  const months = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const t of [...rows].sort((a, b) => b.trade_date.localeCompare(a.trade_date))) {
      const month = t.trade_date.slice(0, 7);
      groups.set(month, [...(groups.get(month) ?? []), t]);
    }
    return [...groups];
  }, [rows]);

  return (
    <Page
      back
      title="Transazioni"
      refreshing={isRefetching}
      onRefresh={() => void refetch()}
      action={rows.length > 0 && <IconButton icon="upload_file" label="Importa movimenti" onPress={openImport} />}>
      {data && <Stale error={error} />}
      {!data &&
        (error ? (
          <Failed text="Le transazioni non si sono caricate" error={messageOf(error)} onRetry={() => void refetch()} />
        ) : (
          <Loading label="Carico le transazioni" />
        ))}
      {data?.length === 0 && (
        <EmptyState title="Ancora nessuna transazione" text="Carica l'export «Movimenti Dossier Titoli» di Fineco.">
          <Button primary icon="upload_file" label="Importa movimenti" onPress={openImport} />
        </EmptyState>
      )}
      {rows.length > 0 && (
        <>
          <InstrumentPicker
            allLabel="Tutte"
            items={[...names].map(([id, name]) => ({ id, name, color: colorOf(id) }))}
            value={filter}
            onChange={setFilter}
          />
          <Panel>
            <Metrics>
              <Metric label="Investito" tip="Acquisti meno vendite, senza commissioni." value={money(net(rows))} />
              <Metric label="Commissioni" value={money(rows.reduce((sum, t) => sum + t.commissions, 0))} />
              <Metric label="Operazioni" value={String(rows.length)} />
            </Metrics>
          </Panel>
          {months.map(([month, list]) => (
            <Panel
              key={month}
              title={monthName(month).replace(/^./, (c) => c.toUpperCase())}
              aside={<T color="muted">{money(net(list))}</T>}>
              {list.map((t, i) => (
                <View
                  key={t.id}
                  accessible
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 14 }]}>
                  <Dot color={colorOf(t.instrument_id)} />
                  <View style={{ flex: 1 }}>
                    <T v="strong">
                      {names.get(t.instrument_id)}
                      {t.sign === 'V' && <T tone="neg"> vendita</T>}
                    </T>
                    <T v="small" color="muted">
                      {quantity(t.quantity)} {t.quantity === 1 ? 'quota' : 'quote'} a {money(t.price, t.currency)}
                      {t.commissions > 0 && `, ${money(t.commissions)} di commissioni`}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T v="strong">{money(t.sign === 'V' ? -t.gross_amount : t.gross_amount)}</T>
                    <T v="small" color="muted">
                      {shortDate(t.trade_date)}
                    </T>
                  </View>
                </View>
              ))}
            </Panel>
          ))}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12 } });
