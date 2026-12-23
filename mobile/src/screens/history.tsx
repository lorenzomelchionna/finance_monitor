import { parseLocaleNumber } from '@shared/number';
import { drawdownSeries, maxDrawdown, riskStats } from '@shared/risk';
import { buildMarkers, HORIZONS, sliceByHorizon, type Horizon, type TsPoint } from '@shared/timeseries';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { messageOf } from '@/api/client';
import { useHistory, useTransactions } from '@/api/hooks';
import { DrawdownChart, HistoryChart, Legend, type HistoryMetric } from '@/components/charts';
import { useOpenImport } from '@/components/import-sheet';
import { Page } from '@/components/page';
import { T } from '@/components/text';
import { Button, EmptyState, Failed, InstrumentPicker, Loading, Metric, Metrics, Notice, NumberField, Panel, Segmented, Stale, Switch } from '@/components/ui';
import { amount, money, percent, shortDate, signedMoney, signedPercent, toneOf } from '@/lib/format';
import { useInstrumentColor } from '@/lib/instrument-color';
import { useTheme } from '@/theme';

const PERIODS = HORIZONS.map((value) => ({ value, label: value === 'MAX' ? 'Max' : value }));

export function HistoryScreen() {
  const { colors } = useTheme();
  const { etf } = useLocalSearchParams<{ etf?: string }>();
  const { data, error, isRefetching, refetch } = useHistory();
  const { data: transactions } = useTransactions();
  const colorOf = useInstrumentColor();
  const openImport = useOpenImport();
  const [metric, setMetric] = useState<HistoryMetric>('value');
  const [horizon, setHorizon] = useState<Horizon>('MAX');
  const [smoothing, setSmoothing] = useState(1);
  const [showBuys, setShowBuys] = useState(true);

  // One that isn't in the data (sold, excluded) falls back to the portfolio.
  const series = data?.series.find((s) => String(s.instrument_id) === etf) ?? null;
  const selected = series?.instrument_id ?? null;

  const { points, invested, index } = useMemo(() => {
    const none: TsPoint[] = [];
    if (!data) return { points: none, invested: none, index: none };
    const source = series
      ? series.points.map((p) => ({ date: p.date, value: p.position_value, invested: p.invested, index: p.index }))
      : data.portfolio;
    const column = (key: 'value' | 'invested' | 'index') =>
      sliceByHorizon(source.flatMap((p) => (p[key] != null ? [{ date: p.date, value: p[key] }] : [])), horizon);
    // `index` ignores payments: on the € value, each one would pass for a gain.
    return { points: column('value'), invested: column('invested'), index: column('index') };
  }, [data, horizon, series]);

  const drawdown = useMemo(() => {
    const worst = maxDrawdown(index);
    return worst ? { from: worst.peakDate, to: worst.troughDate } : undefined;
  }, [index]);

  const markers = useMemo(() => {
    if (!showBuys) return [];
    const buys = (transactions ?? [])
      .filter((t) => t.sign === 'A' && (selected === null || t.instrument_id === selected))
      .map((t) => ({ date: t.trade_date, quantity: t.quantity, price: t.price }));
    return buildMarkers(points, buys);
  }, [points, selected, showBuys, transactions]);

  if (!data) {
    return (
      <Page title="Storico">
        {error ? (
          <Failed text="Lo storico non si è caricato" error={messageOf(error)} onRetry={() => void refetch()} />
        ) : (
          <Loading label="Scarico i prezzi storici" height={420} />
        )}
      </Page>
    );
  }
  const pull = { refreshing: isRefetching, onRefresh: () => void refetch() };
  if (data.series.length === 0) {
    return (
      <Page title="Storico" {...pull}>
        <Stale error={error} />
        {data.warnings.length > 0 ? (
          <EmptyState title="Storico non disponibile" text={data.warnings.join('\n')}>
            <Button label="Controlla i ticker" onPress={() => router.push('/strumenti')} />
          </EmptyState>
        ) : (
          <EmptyState title="Ancora nessuno storico" text="Serve almeno un acquisto importato, con il ticker impostato in Strumenti.">
            <Button primary icon="upload_file" label="Importa movimenti" onPress={openImport} />
          </EmptyState>
        )}
      </Page>
    );
  }

  const last = points.at(-1);
  const paid = invested.at(-1)?.value ?? 0;
  const gain = last ? last.value - paid : 0;
  const currency = series?.currency ?? data.base_currency;
  const color = selected === null ? colors.accent : colorOf(selected);
  const average = smoothing > 1 ? `, media a ${smoothing} giorni` : '';

  return (
    <Page title="Storico" subject={etf} {...pull}>
      <Stale error={error} />
      <InstrumentPicker
        allLabel="Portafoglio"
        items={data.series.map((s) => ({ id: s.instrument_id, name: s.name, color: colorOf(s.instrument_id) }))}
        value={selected}
        onChange={(id) => router.setParams({ etf: id === null ? undefined : String(id) })}
      />
      {data.warnings.length > 0 && <Notice>{data.warnings.join('\n')}</Notice>}

      <Panel>
        {last && (
          <View>
            <T v="title">{money(last.value, currency)}</T>
            <T>
              {paid > 0 && (
                <T v="strong" tone={toneOf(gain)}>
                  {signedMoney(gain, currency)} ({signedPercent(gain / paid)}){' '}
                </T>
              )}
              <T color="muted">al {shortDate(last.date)}</T>
            </T>
          </View>
        )}
        <Segmented
          label="Cosa mostrare"
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'value', label: 'Euro' },
            { value: 'return', label: 'Percentuale' },
          ]}
        />
        <HistoryChart
          points={points}
          invested={invested}
          markers={markers}
          drawdown={drawdown}
          metric={metric}
          smoothing={smoothing}
          currency={currency}
          color={color}
          height={300}
        />
        <Legend
          items={[
            ...(metric === 'return'
              ? [{ label: `Guadagno in % sul versato${average}`, color }]
              : [
                  { label: `Valore${average}`, color },
                  { label: 'Versato', color: colors.paid },
                  ...(smoothing <= 1
                    ? [
                        { label: 'Guadagno', color: colors.pos, kind: 'area' as const, opacity: 0.5 },
                        { label: 'Perdita', color: colors.neg, kind: 'area' as const, opacity: 0.5 },
                      ]
                    : []),
                ]),
            ...(markers.length > 0 ? [{ label: 'Acquisto', color: colors.text, kind: 'dot' as const }] : []),
          ]}
        />
        <Segmented label="Periodo" value={horizon} onChange={setHorizon} options={PERIODS} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T>Segna gli acquisti</T>
          <Switch label="Segna gli acquisti" value={showBuys} onChange={setShowBuys} />
        </View>
        <View style={{ gap: 8 }}>
          <T v="small" color="muted">
            Media mobile, in giorni
          </T>
          <Segmented
            label="Media mobile, in giorni"
            value={smoothing}
            onChange={setSmoothing}
            options={[
              { value: 1, label: 'No' },
              { value: 7, label: '7' },
              { value: 30, label: '30' },
              { value: 90, label: '90' },
            ]}
          />
        </View>
      </Panel>

      <Risk points={index} />
    </Page>
  );
}

/** Of the visible window. `points` must ignore payments and be unsmoothed. */
function Risk({ points }: { points: TsPoint[] }) {
  const [riskFree, setRiskFree] = useState('2');
  const rate = parseLocaleNumber(riskFree) / 100;
  const stats = useMemo(() => riskStats(points, rate), [points, rate]);
  const underwater = useMemo(() => drawdownSeries(points), [points]);
  if (!stats) return null;
  const worst = stats.maxDrawdown;

  return (
    <Panel title="Rischio e rendimento" tip="Tutto calcolato sul periodo scelto nel grafico qui sopra, al netto dei versamenti.">
      <Metrics>
        <Metric
          label="Rendimento"
          tip="Andamento del mercato sulle quote che avevi, al netto dei versamenti (time-weighted) e senza commissioni. Per questo è diverso dal guadagno sul versato."
          value={signedPercent(stats.periodReturn)}
          tone={toneOf(stats.periodReturn)}
          note={stats.annualReturn !== null ? `${signedPercent(stats.annualReturn)} annuo` : 'Meno di un anno: nessun tasso annuo'}
        />
        <Metric
          label="Volatilità annua"
          tip="Quanto oscillano i rendimenti giornalieri, riportato su base annua. Un ETF azionario globale sta di solito fra 12% e 18%."
          value={stats.volatility !== null ? percent(stats.volatility) : '–'}
        />
        <Metric
          label="Sharpe"
          tip="Rendimento annuo oltre il tasso privo di rischio, diviso per la volatilità: quanto sei stato pagato per il rischio preso. Su uno o due anni dipende molto dalla fortuna."
          value={stats.sharpe !== null && Number.isFinite(stats.sharpe) ? amount(stats.sharpe) : '–'}
          note={stats.sharpe === null ? 'Serve almeno un anno' : undefined}
        />
        <Metric
          label="Calo massimo"
          tip="La peggiore discesa da un massimo (drawdown) nel periodo visibile. È la fascia grigia nel grafico qui sopra."
          value={worst ? signedPercent(-worst.depth) : percent(0)}
          tone={worst ? 'neg' : undefined}
          note={
            worst
              ? `Dal ${shortDate(worst.peakDate)} al ${shortDate(worst.troughDate)}, ${
                  worst.recoveryDate ? `recuperato il ${shortDate(worst.recoveryDate)}` : 'non ancora recuperato'
                }`
              : undefined
          }
        />
      </Metrics>
      <View>
        <T v="strong">Distanza dal massimo</T>
        <T v="small" color="muted">
          {stats.currentDrawdown > 0 ? `Oggi ${signedPercent(-stats.currentDrawdown)}` : 'Oggi al massimo'}
        </T>
      </View>
      <DrawdownChart points={underwater} />
      <NumberField
        label="Tasso privo di rischio"
        tip="Quanto rende un investimento senza rischio, come un BOT o un conto deposito. Serve solo per lo Sharpe."
        suffix="%"
        value={riskFree}
        onChange={setRiskFree}
      />
    </Panel>
  );
}
