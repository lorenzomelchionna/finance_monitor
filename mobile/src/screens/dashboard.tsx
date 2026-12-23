import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { useHistory, useInstruments, useRefreshPrices, useSummary, useTransactions, type Position } from '@/api/hooks';
import { HistoryChart, Legend } from '@/components/charts';
import { useOpenImport } from '@/components/import-sheet';
import { Page } from '@/components/page';
import { T } from '@/components/text';
import { Button, EmptyState, Failed, IconButton, Loading, Metric, Metrics, Notice, Panel, Stale } from '@/components/ui';
import { money, percent, signedMoney, signedPercent, toneOf } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { Contributions } from './dashboard/contributions';
import { Positions } from './dashboard/positions';
import { Target } from './dashboard/target';

const TIP = {
  ret: 'Guadagno diviso per quanto hai versato, commissioni incluse. È il totale su tutto il periodo, non un tasso annuo.',
  xirr: "Rendimento annuo (XIRR) che tiene conto di quando hai fatto ogni versamento. Con meno di un anno di storia tende a esagerare, in un senso o nell'altro.",
  contribution:
    'Quanti punti del rendimento totale vengono da ogni posizione: quota del capitale versato per rendimento della posizione. Sommati danno il rendimento qui sopra. Un ETF piccolo può rendere molto e contribuire poco.',
};

/** What you paid in versus what the market did with it. On a loss the red
 *  part is carved out of your money instead of added to it. */
function Split({ paid, value, currency }: { paid: number; value: number; currency: string }) {
  const { colors } = useTheme();
  const gain = value - paid;
  if (Math.max(paid, value) <= 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.split}>
        <View style={{ flexGrow: Math.min(paid, value), backgroundColor: colors.paid }} />
        {gain !== 0 && <View style={{ flexGrow: Math.abs(gain), backgroundColor: gain > 0 ? colors.pos : colors.neg }} />}
      </View>
      <View style={styles.between}>
        <View>
          <T v="small" color="muted">
            Versati da te
          </T>
          <T v="strong">{money(paid, currency)}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="small" color="muted">
            {gain >= 0 ? 'Aggiunti dal mercato' : 'Tolti dal mercato'}
          </T>
          <T v="strong" tone={toneOf(gain)}>
            {signedMoney(gain, currency)}
          </T>
        </View>
      </View>
    </View>
  );
}

/** Loads on its own: the history comes from the price provider and must
 *  never hold back the figures, which are already stored. */
function Growth({ positions }: { positions: Position[] }) {
  const { colors } = useTheme();
  const { data, isLoading } = useHistory();
  const [value, invested] = useMemo(
    () => [
      (data?.portfolio ?? []).map((p) => ({ date: p.date, value: p.value })),
      (data?.portfolio ?? []).map((p) => ({ date: p.date, value: p.invested })),
    ],
    [data],
  );
  if (isLoading) return <Loading label="Carico l'andamento" height={220} />;
  if (!data || value.length < 2) return null;
  const leftOut = positions.filter(
    (p) => data.series.find((s) => s.instrument_id === p.instrument_id)?.currency !== data.base_currency,
  );
  return (
    <View style={{ gap: 10 }}>
      <HistoryChart whole points={value} invested={invested} currency={data.base_currency} color={colors.accent} height={230} />
      <View style={styles.between}>
        <Legend
          items={[
            { label: 'Versato', color: colors.paid, kind: 'area', opacity: 0.6 },
            { label: 'Valore', color: colors.accent },
          ]}
        />
        <Pressable accessibilityRole="link" hitSlop={14} onPress={() => router.navigate('/storico')}>
          <T v="small" style={{ fontWeight: '600', textDecorationLine: 'underline' }}>
            Apri lo storico
          </T>
        </Pressable>
      </View>
      {leftOut.length > 0 && (
        <T v="small" color="muted">
          Il grafico non comprende {leftOut.map((p) => p.instrument_name).join(', ')}.
        </T>
      )}
    </View>
  );
}

export function Dashboard() {
  const summary = useSummary();
  const instruments = useInstruments();
  const transactions = useTransactions();
  const refresh = useRefreshPrices();
  const openImport = useOpenImport();

  const refreshPrices = () => {
    haptic();
    refresh.mutate(undefined, { onSuccess: () => haptic('confirm'), onError: () => haptic('reject') });
  };

  const { data } = summary;
  if (!data) {
    return (
      <Page title="Dashboard">
        {summary.isError ? (
          <Failed text="Il portafoglio non si è caricato" error={messageOf(summary.error)} onRetry={() => void summary.refetch()} />
        ) : (
          <Loading label="Carico il portafoglio" height={420} />
        )}
      </Page>
    );
  }
  if (data.positions.length === 0) {
    return (
      <Page title="Dashboard" refreshing={summary.isRefetching} onRefresh={() => void summary.refetch()}>
        <Stale error={summary.error} />
        <EmptyState title="Il portafoglio è vuoto" text="Importa i movimenti di Fineco: posizioni, costi e rendimenti si calcolano da lì.">
          <Button primary icon="upload_file" label="Importa movimenti" onPress={openImport} />
        </EmptyState>
      </Page>
    );
  }

  const base = data.base_currency;
  const invested = data.total_cost_base;
  const simpleReturn = invested > 0 ? data.total_pnl_base / invested : null;
  const unpriced = data.positions.filter((p) => p.value_base === null);
  const missingFx = unpriced.some((p) => p.exclusion_reason === 'missing_fx');
  const missingPrice = unpriced.some((p) => p.exclusion_reason !== 'missing_fx');
  const refreshed = (refresh.data ?? []).filter((r) => data.positions.some((p) => p.instrument_id === r.instrument_id));
  const stale = data.positions.filter((p) => refreshed.some((r) => r.instrument_id === p.instrument_id && r.status !== 'ok'));
  const currencies = Object.entries(data.currency_exposure);

  return (
    <Page
      title="Dashboard"
      refreshing={refresh.isPending}
      onRefresh={refreshPrices}
      action={<IconButton icon="refresh" label="Aggiorna prezzi" disabled={refresh.isPending} onPress={refreshPrices} />}>
      <Stale error={summary.error} />
      {refresh.isError && <Notice tone="error">{`Prezzi non aggiornati: ${messageOf(refresh.error)}`}</Notice>}
      {refresh.isSuccess && stale.length > 0 && (
        <Notice>
          {stale.length === refreshed.length
            ? 'Nessun prezzo aggiornato. Riprova fra poco.'
            : `Prezzi aggiornati, tranne ${stale.map((p) => p.instrument_name).join(', ')}.`}
        </Notice>
      )}
      {unpriced.length > 0 && (
        <Notice>
          {[
            unpriced.length === 1
              ? `${unpriced[0].instrument_name} è fuori dai totali, perché manca il prezzo o il cambio.`
              : `${unpriced.length} posizioni sono fuori dai totali, perché manca il prezzo o il cambio.`,
            missingPrice && 'Scrivi il prezzo nella lista qui sotto, oppure imposta il ticker in Altro, Strumenti.',
            missingFx && 'Per il cambio, riprova più tardi ad aggiornare i prezzi.',
          ]
            .filter(Boolean)
            .join(' ')}
        </Notice>
      )}

      <View style={styles.hero}>
        <View>
          <T color="muted">Il tuo portafoglio vale</T>
          <T v="hero" adjustsFontSizeToFit numberOfLines={1}>
            {money(data.total_value_base, base)}
          </T>
        </View>
        <Split paid={invested} value={data.total_value_base} currency={base} />
        <Metrics>
          <Metric label="Rendimento" tip={TIP.ret} value={simpleReturn !== null ? signedPercent(simpleReturn) : '–'} tone={toneOf(simpleReturn)} />
          <Metric label="Annualizzato" tip={TIP.xirr} value={data.xirr !== null ? signedPercent(data.xirr) : '–'} tone={toneOf(data.xirr)} />
        </Metrics>
        <Growth positions={data.positions} />
      </View>

      <Panel
        title="Posizioni"
        aside={
          currencies.length > 1 && (
            <T v="small" color="muted">
              {currencies.map(([c, share]) => `${c} ${percent(share, 0)}`).join(', ')}
            </T>
          )
        }>
        <Positions positions={data.positions} total={data.total_value_base} currency={base} />
      </Panel>

      {instruments.data && (
        <Target instruments={instruments.data} transactions={transactions.data ?? []} positions={data.positions} currency={base} />
      )}

      {simpleReturn !== null && (
        <Panel
          title="Contributo al rendimento"
          tip={TIP.contribution}
          aside={
            <T v="small" color="muted">
              Totale {signedPercent(simpleReturn)}
            </T>
          }>
          <Contributions positions={data.positions} totalCost={invested} currency={base} />
        </Panel>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 20, paddingHorizontal: 4, paddingBottom: 8 },
  split: { flexDirection: 'row', height: 18, gap: 3, borderRadius: 9, overflow: 'hidden' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
});
