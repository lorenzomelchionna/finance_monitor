import { parseLocaleNumber, parseMoney } from '@shared/number';
import { monthsToTarget, planToTarget, typicalMonthlyPayment } from '@shared/target';
import * as SecureStore from 'expo-secure-store';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { useSetTargets, type Instrument, type Position, type Transaction } from '@/api/hooks';
import { T } from '@/components/text';
import { Button, Notice, NumberField, Panel, styles as ui } from '@/components/ui';
import { money, percent } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { readSaved } from '@/lib/saved';
import { useInstrumentColor } from '@/lib/instrument-color';
import { useTheme } from '@/theme';

const TIP =
  'Quanto devi ancora comprare per arrivare ai pesi che vuoi, senza vendere nulla. I pesi si calcolano solo fra gli strumenti con un obiettivo: gli altri restano fuori dal conto.';

const PAYMENT_KEY = 'monthlyPayment';

function storePayment(value: string) {
  if (value.trim()) SecureStore.setItem(PAYMENT_KEY, value);
  else void SecureStore.deleteItemAsync(PAYMENT_KEY);
}

interface Props {
  instruments: Instrument[];
  transactions: Transaction[];
  positions: Position[];
  currency: string;
}

export function Target({ instruments, transactions, positions, currency }: Props) {
  const { colors } = useTheme();
  const colorOf = useInstrumentColor();
  const [editing, setEditing] = useState(false);
  // null = untouched: show the estimate from past purchases.
  const [payment, setPayment] = useState<string | null>(() => readSaved(PAYMENT_KEY));

  const tracked = instruments.filter((i) => i.included);
  const targeted = tracked.filter((i) => i.target_weight !== null);
  const positionOf = new Map(positions.map((p) => [p.instrument_id, p]));
  const nameOf = new Map(tracked.map((i) => [i.id, i.name]));
  const unpriced = targeted.filter((i) => positionOf.get(i.id)?.value_base === null);
  const plan =
    unpriced.length > 0
      ? null
      : planToTarget(
          targeted.map((i) => ({
            id: i.id,
            value: positionOf.get(i.id)?.value_base ?? 0,
            quantity: positionOf.get(i.id)?.quantity ?? 0,
            target: i.target_weight as number,
          })),
        );
  const estimate = typicalMonthlyPayment(transactions, new Set(targeted.map((i) => i.id)));
  const paymentText = payment ?? (estimate !== null ? String(Math.round(estimate)) : '');
  const months = plan ? monthsToTarget(plan, parseMoney(paymentText)) : null;

  const why =
    targeted.length === 0
      ? 'Scegli il peso che vuoi per ogni ETF: vedrai quanto manca e quando reimpostare il PAC.'
      : unpriced.length > 0
        ? `Manca il prezzo o il cambio di ${unpriced.map((i) => i.name).join(', ')}: senza, i pesi non si possono calcolare.`
        : !plan
          ? 'Gli obiettivi degli strumenti inclusi non sommano più a 100%, oppure non ne possiedi ancora nessuno. Controllali con «Modifica».'
          : null;

  return (
    <Panel
      title="Verso l'obiettivo"
      tip={TIP}
      aside={!editing && <Button label={targeted.length > 0 ? 'Modifica' : 'Imposta'} onPress={() => setEditing(true)} />}>
      {editing ? (
        <TargetForm instruments={tracked} onClose={() => setEditing(false)} />
      ) : !plan ? (
        <T color="muted">{why}</T>
      ) : (
        <>
          {plan.rows.map((r) => (
            <View key={r.id} style={{ gap: 6 }}>
              <View style={styles.head}>
                <T v="strong" style={{ flex: 1 }}>
                  {nameOf.get(r.id)}
                </T>
                <T v="strong">
                  {percent(r.weight)} <T color="muted">su {percent(r.target)}</T>
                </T>
              </View>
              <View style={{ height: 14 }}>
                <View style={[styles.track, { backgroundColor: colors.surface2 }]}>
                  <View style={{ width: `${r.weight * 100}%`, height: '100%', borderRadius: 7, backgroundColor: colorOf(r.id) }} />
                </View>
                <View style={[styles.goal, { left: `${r.target * 100}%`, backgroundColor: colors.text, borderColor: colors.surface }]} />
              </View>
              {!plan.reached && (
                <T v="small" color="muted">
                  {r.missing < 0.5
                    ? 'Per ora non comprarne.'
                    : r.missingShares === 0
                      ? 'Manca meno di mezza quota.'
                      : `Mancano ${money(r.missing, currency, 0)}${
                          r.missingShares !== null ? `, circa ${r.missingShares} ${r.missingShares === 1 ? 'quota' : 'quote'}` : ''
                        }. Destina il ${percent(r.paymentShare, 0)} di ogni rata.`}
                </T>
              )}
            </View>
          ))}
          {plan.reached ? (
            <Notice tone="ok">
              {`Obiettivo raggiunto: puoi reimpostare il PAC su ${plan.rows.map((r) => `${nameOf.get(r.id)} ${percent(r.target)}`).join(', ')}.`}
            </Notice>
          ) : (
            <>
              <T>
                {months !== null && (
                  <>
                    In circa <T v="strong">{months === 1 ? '1 mese' : `${months} mesi`}</T> arrivi entro 2 punti dall&apos;obiettivo.{' '}
                  </>
                )}
                Per i pesi esatti mancano {money(plan.totalMissing, currency, 0)}.{' '}
                <T color="muted">Stima ai prezzi di oggi: se si muovono, il conto cambia.</T>
              </T>
              <NumberField
                label="Rata mensile"
                tip="Parte dal valore tipico dei tuoi ultimi tre mesi di acquisti. Se la cambi, resta salvata su questo telefono."
                value={paymentText}
                suffix="€"
                onChange={(v) => {
                  // Emptied: back to the estimate next time.
                  setPayment(v);
                  storePayment(v);
                }}
              />
            </>
          )}
        </>
      )}
    </Panel>
  );
}

function TargetForm({ instruments, onClose }: { instruments: Instrument[]; onClose: () => void }) {
  const save = useSetTargets();
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      instruments.map((i) => [
        i.id,
        // Rounded so 0.3 * 100 doesn't surface as 30.000000000000004.
        i.target_weight !== null ? String(Number((i.target_weight * 100).toFixed(4))).replace('.', ',') : '',
      ]),
    ),
  );
  const [error, setError] = useState<string | null>(null);
  const parsed = instruments.map((i) => ({ id: i.id, pct: parseLocaleNumber((values[i.id] ?? '').trim() || '0') }));
  const sum = parsed.reduce((s, p) => s + p.pct, 0);

  function submit() {
    const chosen = parsed.filter((p) => p.pct > 0);
    const problem = parsed.some((p) => !(p.pct >= 0))
      ? 'Scrivi percentuali valide, oppure lascia vuoto.'
      : chosen.length > 0 && Math.abs(sum - 100) > 0.005
        ? 'Le percentuali devono sommare a 100.'
        : null;
    setError(problem);
    if (problem) {
      haptic('reject');
      return;
    }
    save.mutate(Object.fromEntries(chosen.map((p) => [String(p.id), p.pct / 100])), {
      onSuccess: () => {
        haptic('confirm');
        onClose();
      },
      onError: (e) => setError(messageOf(e)),
    });
  }

  return (
    <>
      <View style={ui.metrics}>
        {instruments.map((i, n) => (
          <NumberField
            key={i.id}
            label={i.name}
            suffix="%"
            placeholder="Escluso"
            invalid={error !== null && Number.isNaN(parsed[n].pct)}
            value={values[i.id] ?? ''}
            onChange={(v) => setValues((prev) => ({ ...prev, [i.id]: v }))}
          />
        ))}
      </View>
      <T v="small" color="muted">
        Totale {Number.isNaN(sum) ? '–' : percent(sum / 100, 2)}. Lascia vuoto ciò che non deve contare.
      </T>
      {error && <Notice tone="error">{error}</Notice>}
      <View style={ui.row}>
        <Button primary label={save.isPending ? 'Salvo…' : 'Salva obiettivi'} disabled={save.isPending} onPress={submit} />
        <Button label="Annulla" onPress={onClose} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12 },
  track: { height: 14, borderRadius: 7, overflow: 'hidden' },
  goal: { position: 'absolute', top: -4, bottom: -4, width: 6, marginLeft: -3, borderRadius: 3, borderWidth: 1.5 },
});
