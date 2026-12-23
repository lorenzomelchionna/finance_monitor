import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  useInstruments,
  useSetTargetAllocation,
  useTransactions,
  type InstrumentOut,
  type PortfolioSummaryOut,
} from "../api/hooks";
import { extractErrorMessage } from "../lib/apiError";
import { money, percent } from "../lib/format";
import { parseLocaleNumber, parseMoney } from "../lib/number";
import { monthsToTarget, planToTarget, typicalMonthlyPayment } from "../lib/target";
import { useInstrumentColor } from "../lib/useInstrumentColor";
import { Notice, NumberField, Panel } from "./ui";

const TIP =
  "Quanto devi ancora comprare per arrivare ai pesi che vuoi, senza vendere nulla. I pesi si calcolano solo fra gli strumenti con un obiettivo: gli altri restano fuori dal conto.";

const PAYMENT_KEY = "fm.monthlyPayment";

function readStoredPayment(): string | null {
  try {
    return localStorage.getItem(PAYMENT_KEY);
  } catch {
    return null; // storage blocked: the estimate still works
  }
}

function storePayment(value: string) {
  try {
    if (value.trim()) localStorage.setItem(PAYMENT_KEY, value);
    else localStorage.removeItem(PAYMENT_KEY);
  } catch {
    // Not remembered next time; nothing else depends on it.
  }
}

export function TargetPanel({
  positions,
  currency,
}: {
  positions: PortfolioSummaryOut["positions"];
  currency: string;
}) {
  const { data: instruments } = useInstruments();
  const { data: transactions } = useTransactions();
  const colorOf = useInstrumentColor();
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const [editing, setEditing] = useState(false);

  // The form takes the button's place: give focus back when it closes.
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  // null = untouched: show the estimate from past purchases.
  const [payment, setPayment] = useState<string | null>(readStoredPayment);

  if (!instruments) return null;

  const tracked = instruments.filter((i) => i.included);
  const targeted = tracked.filter((i) => i.target_weight != null);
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

  const estimate = typicalMonthlyPayment(transactions ?? [], new Set(targeted.map((i) => i.id)));
  const paymentText = payment ?? (estimate != null ? String(Math.round(estimate)) : "");
  const months = plan ? monthsToTarget(plan, parseMoney(paymentText)) : null;
  const mix = plan?.rows.map((r) => `${nameOf.get(r.id)} ${percent(r.target)}`).join(", ");

  const action = !editing && (
    <button ref={editButton} type="button" className="btn" onClick={() => setEditing(true)}>
      {targeted.length > 0 ? "Modifica" : "Imposta"}
    </button>
  );

  return (
    <Panel title="Verso l'obiettivo" tip={TIP} aside={action}>
      {editing ? (
        <TargetForm instruments={tracked} onClose={() => setEditing(false)} />
      ) : targeted.length === 0 ? (
        <p className="muted">
          Scegli il peso che vuoi per ogni ETF: vedrai quanto manca e quando reimpostare il PAC.
        </p>
      ) : unpriced.length > 0 ? (
        <p className="muted">
          Manca il prezzo o il cambio di {unpriced.map((i) => i.name).join(", ")}: senza, i pesi non
          si possono calcolare.
        </p>
      ) : !plan ? (
        <p className="muted">
          Gli obiettivi degli strumenti inclusi non sommano più a 100%, oppure non ne possiedi ancora
          nessuno. Controllali con "Modifica".
        </p>
      ) : (
        <>
          <ul className="bar-list">
            {plan.rows.map((r) => (
              <li key={r.id}>
                <span className="bar-name">{nameOf.get(r.id)}</span>
                <span className="bar-value">
                  {percent(r.weight)} <span className="muted">su {percent(r.target)}</span>
                </span>
                <div className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${r.weight * 100}%`, background: colorOf(r.id) }} />
                  <span className="bar-goal" style={{ left: `${r.target * 100}%` }} />
                </div>
                {!plan.reached && (
                  <p className="bar-note">
                    {r.missing < 0.5
                      ? "Per ora non comprarne."
                      : r.missingShares === 0
                        ? "Manca meno di mezza quota."
                        : `Mancano ${money(r.missing, currency, 0)}${
                            r.missingShares != null
                              ? `, circa ${r.missingShares} ${r.missingShares === 1 ? "quota" : "quote"}`
                              : ""
                          }. Destina il ${percent(r.paymentShare, 0)} di ogni rata.`}
                  </p>
                )}
              </li>
            ))}
          </ul>

          {plan.reached ? (
            <Notice tone="ok">Obiettivo raggiunto: puoi reimpostare il PAC su {mix}.</Notice>
          ) : (
            <div className="target-footer">
              <p>
                {months != null && (
                  <>
                    In circa <strong>{months === 1 ? "1 mese" : `${months} mesi`}</strong> arrivi entro 2
                    punti dall'obiettivo.{" "}
                  </>
                )}
                Per i pesi esatti mancano {money(plan.totalMissing, currency, 0)}.{" "}
                <span className="muted">Stima ai prezzi di oggi: se si muovono, il conto cambia.</span>
              </p>
              <NumberField
                label="Rata mensile"
                tip="Parte dal valore tipico dei tuoi ultimi tre mesi di acquisti. Se la cambi, resta salvata in questo browser."
                value={paymentText}
                suffix="€"
                onChange={(v) => {
                  setPayment(v);
                  storePayment(v);
                }}
              />
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function TargetForm({ instruments, onClose }: { instruments: InstrumentOut[]; onClose: () => void }) {
  const save = useSetTargetAllocation();
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      instruments.map((i) => [
        i.id,
        // Rounded so 0.3 * 100 doesn't surface as 30.000000000000004.
        i.target_weight != null ? String(Number((i.target_weight * 100).toFixed(4))).replace(".", ",") : "",
      ]),
    ),
  );
  const [error, setError] = useState<string | null>(null);

  const parsed = instruments.map((i) => ({ id: i.id, pct: parseLocaleNumber((values[i.id] ?? "").trim() || "0") }));
  const sum = parsed.reduce((s, p) => s + p.pct, 0);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (parsed.some((p) => Number.isNaN(p.pct) || p.pct < 0)) {
      setError("Scrivi percentuali valide, oppure lascia vuoto.");
      return;
    }
    const chosen = parsed.filter((p) => p.pct > 0);
    if (chosen.length > 0 && Math.abs(sum - 100) > 0.005) {
      setError("Le percentuali devono sommare a 100.");
      return;
    }
    setError(null);
    save.mutate(Object.fromEntries(chosen.map((p) => [p.id, p.pct / 100])), {
      onSuccess: onClose,
      onError: (err) => setError(extractErrorMessage(err)),
    });
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <div className="form-grid">
        {instruments.map((i, index) => (
          <NumberField
            key={i.id}
            focusOnMount={index === 0}
            invalid={error !== null && Number.isNaN(parsed[index].pct)}
            label={i.name}
            suffix="%"
            placeholder="Escluso"
            value={values[i.id] ?? ""}
            onChange={(v) => setValues((prev) => ({ ...prev, [i.id]: v }))}
          />
        ))}
      </div>
      <p className="muted" role="status">
        Totale {Number.isNaN(sum) ? "–" : percent(sum / 100, 2)}. Lascia vuoto ciò che non deve contare.
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="row">
        <button type="submit" className="btn btn-primary" disabled={save.isPending}>
          {save.isPending ? "Salvo…" : "Salva obiettivi"}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Annulla
        </button>
      </div>
    </form>
  );
}
