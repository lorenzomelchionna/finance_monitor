import { parseLocaleNumber, parseMoney } from '@shared/number';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { useHistory, useMonteCarlo, useSummary, type Calibration, type MonteCarloResponse } from '@/api/hooks';
import { FanChart, Legend } from '@/components/charts';
import { Page } from '@/components/page';
import { T } from '@/components/text';
import { Button, Disclosure, Loading, Metric, Metrics, Notice, NumberField, Panel, Segmented, styles as ui } from '@/components/ui';
import { amount, money, percent, shortDate, signedPercent } from '@/lib/format';
import { useTheme } from '@/theme';

const DELAY_MS = 450;
const euro = (v: number) => money(v, 'EUR', 0);
const number = (text: string) => (text.trim() ? parseLocaleNumber(text) : NaN);

const CHECKS = {
  'Capitale iniziale': (v: number) => v >= 0,
  'Versamento mensile': (v: number) => v >= 0,
  Durata: (v: number) => Number.isInteger(v) && v >= 1 && v <= 60,
  Rendimento: () => true,
  Volatilità: (v: number) => v >= 0,
  Inflazione: (v: number) => v >= -10 && v <= 100,
};
type Name = keyof typeof CHECKS;

export function Simulation() {
  const { colors } = useTheme();
  const { data: summary, isError: summaryFailed } = useSummary();
  const { data: history, isLoading: historyLoading } = useHistory();
  const { mutate, isPending } = useMonteCarlo();

  // null = untouched: follows the current portfolio value.
  const [seedText, setSeedText] = useState<string | null>(null);
  const [monthly, setMonthly] = useState('200');
  const [years, setYears] = useState('20');
  const [expectedReturn, setExpectedReturn] = useState('7');
  const [volatility, setVolatility] = useState('15');
  const [inflation, setInflation] = useState('2');
  const [fatTails, setFatTails] = useState(true);
  // Real by default: over 20 years nominal figures flatter the plan.
  const [showReal, setShowReal] = useState(true);
  const [result, setResult] = useState<MonteCarloResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const seed = seedText ?? (summary ? amount(summary.total_value_base) : summaryFailed ? '0' : null);

  // Checked field by field, so the message can name the wrong one.
  const { body, invalid } = useMemo(() => {
    const fields: Record<Name, number> = {
      'Capitale iniziale': parseMoney(seed ?? ''),
      'Versamento mensile': parseMoney(monthly),
      Durata: number(years),
      Rendimento: number(expectedReturn),
      Volatilità: number(volatility),
      Inflazione: number(inflation),
    };
    // Still waiting for the portfolio value: not an error, just not yet.
    const invalid = (Object.keys(fields) as Name[]).filter(
      (n) => !(n === 'Capitale iniziale' && seed === null) && !(Number.isFinite(fields[n]) && CHECKS[n](fields[n])),
    );
    if (seed === null || invalid.length > 0) return { body: null, invalid };
    return {
      invalid,
      body: {
        seed_capital: fields['Capitale iniziale'],
        monthly_contribution: fields['Versamento mensile'],
        years: fields.Durata,
        expected_annual_return: fields.Rendimento / 100,
        annual_volatility: fields.Volatilità / 100,
        annual_inflation: fields.Inflazione / 100,
        n_paths: 10000,
        distribution: fatTails ? ('student_t' as const) : ('normal' as const),
        // ~5 df matches monthly equity returns empirically.
        degrees_of_freedom: 5,
        // Same draws every time, so a figure only moves when an input does.
        random_seed: 1,
      },
    };
  }, [seed, monthly, years, expectedReturn, volatility, inflation, fatTails]);

  // Runs by itself shortly after the last change. The previous result stays
  // on screen meanwhile, which makes comparing two plans easy.
  useEffect(() => {
    if (body === null) return;
    const timer = setTimeout(() => {
      mutate(body, {
        onSuccess: (r) => {
          setResult(r);
          setServerError(null);
        },
        onError: (e) => setServerError(messageOf(e)),
      });
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [body, mutate]);

  // Everything shown comes from here, so no figure can be in the other unit.
  const view = useMemo(() => {
    if (!result) return null;
    const last = result.price_index.length - 1;
    const real = (v: number, month: number) => (showReal ? v / result.price_index[month] : v);
    return {
      fan: {
        p5: result.p5.map(real),
        p25: result.p25.map(real),
        p50: result.p50.map(real),
        p75: result.p75.map(real),
        p95: result.p95.map(real),
      },
      median: real(result.final_median, last),
      low: real(result.final_p5, last),
      high: real(result.final_p95, last),
      mean: real(result.final_mean, last),
      paid: showReal ? result.total_contributed_real : result.total_contributed,
      below: showReal ? result.prob_below_contributed_real : result.prob_below_contributed,
      years: last / 12,
      prices: result.price_index[last],
    };
  }, [result, showReal]);

  const problem =
    invalid.length > 0
      ? `Da correggere: ${invalid.map((n) => (n === 'Durata' ? 'Durata (anni interi, da 1 a 60)' : n)).join(', ')}.`
      : serverError;

  return (
    <Page title="Simulazione" lead="10.000 futuri possibili del tuo PAC. Un ventaglio di esiti, non una previsione.">
      <Panel title="Il piano">
        <View style={ui.metrics}>
          <NumberField label="Capitale iniziale" suffix="€" value={seed ?? ''} onChange={setSeedText} invalid={invalid.includes('Capitale iniziale')} />
          <NumberField label="Versamento mensile" suffix="€" value={monthly} onChange={setMonthly} invalid={invalid.includes('Versamento mensile')} />
          <NumberField label="Durata" suffix="anni" value={years} onChange={setYears} invalid={invalid.includes('Durata')} />
        </View>
        <Disclosure
          title="Ipotesi sul mercato"
          summary={body ? `${percent(body.expected_annual_return)} l'anno, inflazione ${percent(body.annual_inflation)}` : undefined}>
          <View style={ui.metrics}>
            <NumberField
              label="Rendimento"
              tip="Media annua nominale, cioè senza togliere l'inflazione: a quella pensa il suo campo."
              suffix="%"
              value={expectedReturn}
              onChange={setExpectedReturn}
              invalid={invalid.includes('Rendimento')}
            />
            <NumberField
              label="Volatilità"
              tip="Quanto oscilla il mercato. Un ETF azionario globale sta di solito fra 12% e 18%."
              suffix="%"
              value={volatility}
              onChange={setVolatility}
              invalid={invalid.includes('Volatilità')}
            />
            <NumberField
              label="Inflazione"
              tip="Costante per tutta la durata. 2% è l'obiettivo della BCE."
              suffix="%"
              value={inflation}
              onChange={setInflation}
              invalid={invalid.includes('Inflazione')}
            />
          </View>
          {historyLoading && (
            <T v="small" color="muted">
              Calcolo le cifre del tuo storico…
            </T>
          )}
          {history?.calibration && (
            <FromHistory
              c={history.calibration}
              onApply={(v, r) => {
                setVolatility(amount(v * 100, 1));
                // The field reads what a keyboard types, not the typographic minus.
                if (r !== undefined) setExpectedReturn(amount(r * 100, 1).replace('−', '-'));
              }}
            />
          )}
        </Disclosure>
        <Disclosure title="Modello statistico" summary={fatTails ? 'Code grasse' : 'Normale'}>
          <Segmented
            label="Distribuzione degli shock"
            value={fatTails ? 't' : 'normal'}
            onChange={(v) => setFatTails(v === 't')}
            options={[
              { value: 't', label: 'Code grasse' },
              { value: 'normal', label: 'Normale' },
            ]}
          />
          <T v="small" color="muted">
            Le code grasse (t di Student) rendono più probabili i crolli, come succede davvero. Gli shock mensili sono
            indipendenti: il modello non riproduce i periodi in cui i cali si susseguono.
          </T>
        </Disclosure>
      </Panel>

      {problem && <Notice tone="error">{problem}</Notice>}
      {!view && !problem && <Loading label="Simulo 10.000 scenari" height={360} />}
      {result && view && (
        <View style={{ gap: 14, opacity: isPending || problem ? 0.5 : 1 }}>
          <Panel title={view.years === 1 ? 'Fra 1 anno' : `Fra ${view.years} anni`}>
            <Segmented
              label="Unità"
              value={showReal ? 'real' : 'nominal'}
              onChange={(v) => setShowReal(v === 'real')}
              options={[
                { value: 'real', label: 'Euro di oggi' },
                { value: 'nominal', label: 'Nominali' },
              ]}
            />
            <View>
              <T color="muted">In metà degli scenari hai più di</T>
              <T v="hero" adjustsFontSizeToFit numberOfLines={1}>
                {euro(view.median)}
              </T>
            </View>
            <T>
              Avrai versato {euro(view.paid)}. In 9 scenari su 10 finisci fra {euro(view.low)} e {euro(view.high)}.
            </T>
            <FanChart fan={view.fan} height={280} />
            <Legend
              items={[
                { label: 'Mediana', color: colors.accent },
                { label: 'Metà degli scenari', color: colors.accent, kind: 'area', opacity: 0.33 },
                { label: '9 scenari su 10', color: colors.accent, kind: 'area', opacity: 0.15 },
              ]}
            />
            <T v="small" color="muted">
              {showReal
                ? `Cifre in potere d'acquisto di oggi: quello che ora costa 100 € ne costerà ${euro(100 * view.prices)}. Anche i versamenti sono riportati a oggi, perché l'importo mensile resta fisso e col tempo vale meno.`
                : 'Gli euro che vedrai sul conto, senza contare quanto saranno aumentati i prezzi.'}
            </T>
          </Panel>
          <Panel title="Quanto può andare male">
            <Metrics>
              <Metric
                label="Calo tipico"
                tip="Massima discesa da un picco, nello scenario mediano. È il calo che con ogni probabilità dovrai sopportare almeno una volta."
                value={signedPercent(-result.median_max_drawdown)}
                tone="neg"
              />
              <Metric
                label="Calo pesante"
                tip="Massima discesa da un picco nel 5% di scenari peggiori. Serve per capire se reggeresti il piano."
                value={signedPercent(-result.worst_max_drawdown)}
                tone="neg"
              />
              <Metric
                label="Sotto il versato"
                tip="Quota di scenari che finiscono sotto il totale versato. In euro di oggi vuol dire aver perso potere d'acquisto; in valori nominali, che avresti fatto meglio a tenere i soldi fermi."
                value={percent(view.below)}
              />
              <Metric
                label="Media degli scenari"
                tip="Più alta della mediana perché pochi scenari molto fortunati la tirano su. La mediana descrive meglio cosa aspettarsi."
                value={euro(view.mean)}
              />
            </Metrics>
          </Panel>
        </View>
      )}
    </Page>
  );
}

/** Historical figures of today's mix, offered as inputs. Applying is
 *  explicit: the return is far too uncertain to slip into the form. */
function FromHistory({ c, onApply }: { c: Calibration; onApply: (volatility: number, expectedReturn?: number) => void }) {
  const { colors } = useTheme();
  const low = c.expected_annual_return - c.return_std_error * 2;
  const high = c.expected_annual_return + c.return_std_error * 2;
  return (
    <View style={[styles.note, { backgroundColor: colors.surface2 }]}>
      <T>
        Dal {shortDate(c.start_date)} il tuo mix di oggi avrebbe reso il <T v="strong">{signedPercent(c.cagr)}</T> annuo, con volatilità{' '}
        <T v="strong">{percent(c.annual_volatility)}</T>.
      </T>
      {c.missing_instruments.length > 0 && (
        <Notice>
          {`Il calcolo non comprende ${c.missing_instruments.join(', ')} (senza storico prezzi o in valuta diversa): descrive solo il resto del portafoglio.`}
        </Notice>
      )}
      <Button label="Usa la volatilità" onPress={() => onApply(c.annual_volatility)} />
      <Button label="Usa anche il rendimento" onPress={() => onApply(c.annual_volatility, c.expected_annual_return)} />
      <Disclosure title="Quanto sono affidabili">
        <T v="small" color="muted">
          La volatilità è una stima solida. Il rendimento no: con {amount(c.years, 1)} anni di dati il valore vero può stare fra{' '}
          {signedPercent(low, 0)} e {signedPercent(high, 0)}. Nel campo va {percent(c.expected_annual_return)}, la media annua: è più
          alta del rendimento composto perché l&apos;effetto della volatilità lo applica già la simulazione. Il calo massimo sarebbe
          stato del {percent(c.max_drawdown)}.
          {c.late_instruments.length > 0 &&
            ` ${c.late_instruments.join(', ')}: quotazione più recente, entra nel calcolo solo da quando ha prezzi.`}
        </T>
      </Disclosure>
    </View>
  );
}

const styles = StyleSheet.create({ note: { borderRadius: 20, padding: 16, gap: 12 } });
