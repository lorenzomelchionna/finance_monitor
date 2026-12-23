import { useState, type FormEvent } from "react";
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
import { InfoTip } from "./InfoTip";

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
  const [editing, setEditing] = useState(false);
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

  return (
    <section className="panel">
      <div className="panel-header">
        <div className="panel-title">
          <h2>
            Verso l'obiettivo <InfoTip text={TIP} />
          </h2>
        </div>
        {!editing && (
          <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
            {targeted.length > 0 ? "Modifica obiettivi" : "Imposta obiettivi"}
          </button>
        )}
      </div>

      {editing ? (
        <TargetForm instruments={tracked} onClose={() => setEditing(false)} />
      ) : targeted.length === 0 ? (
        <p className="placeholder">
          Imposta il peso che vuoi per ogni ETF: vedrai quanto manca e quando reimpostare il PAC.
        </p>
      ) : unpriced.length > 0 ? (
        <p className="placeholder">
          Manca il prezzo o il cambio di {unpriced.map((i) => i.name).join(", ")}: senza, i pesi non
          si possono calcolare.
        </p>
      ) : !plan ? (
        <p className="placeholder">
          Gli obiettivi degli strumenti inclusi non sommano più a 100%, oppure non ne possiedi ancora
          nessuno. Controllali con "Modifica obiettivi".
        </p>
      ) : (
        <>
          {plan.rows.map((r) => (
            <div key={r.id} className="contrib-row">
              <span className="cell-primary">{nameOf.get(r.id)}</span>
              <div className="target-track" aria-hidden="true">
                <div className="target-bar" style={{ width: `${r.weight * 100}%` }} />
                <div className="target-mark" style={{ left: `${r.target * 100}%` }} />
              </div>
              <span className="contrib-value">{percent(r.weight)}</span>
              <span className="contrib-detail">
                obiettivo {percent(r.target)}
                {plan.reached
                  ? ""
                  : r.missing < 0.5
                    ? " · per ora non comprarne"
                    : r.missingShares === 0
                      ? " · manca meno di mezza quota"
                    : ` · mancano ${money(r.missing, currency, 0)}${
                        r.missingShares != null
                          ? ` (circa ${r.missingShares} ${r.missingShares === 1 ? "quota" : "quote"})`
                          : ""
                      } · ${percent(r.paymentShare, 0)} di ogni rata`}
              </span>
            </div>
          ))}

          {plan.reached ? (
            <div className="notice" style={{ marginTop: "var(--s5)", marginBottom: 0 }}>
              <span aria-hidden="true">✓</span>
              <span>Obiettivo raggiunto: puoi reimpostare il PAC su {mix}.</span>
            </div>
          ) : (
            <div className="target-footer">
              <label className="field">
                <span className="field-label">
                  Rata mensile ({currency}
                  {payment === null && estimate != null ? ", stimata dai tuoi acquisti" : ""})
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={paymentText}
                  onChange={(e) => {
                    setPayment(e.target.value);
                    storePayment(e.target.value);
                  }}
                />
              </label>
              <p>
                Mancano <strong>{money(plan.totalMissing, currency, 0)}</strong> in tutto
                {months != null && (
                  <>
                    : circa <strong>{months === 1 ? "1 mese" : `${months} mesi`}</strong> per arrivare
                    entro 2 punti dall'obiettivo
                  </>
                )}
                .{" "}
                <span className="placeholder">
                  Ai prezzi di oggi, versando nelle proporzioni indicate. Se i prezzi si muovono, il
                  conto cambia.
                </span>
              </p>
            </div>
          )}
        </>
      )}
    </section>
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
    <form onSubmit={handleSubmit}>
      <div className="form-grid">
        {instruments.map((i) => (
          <label key={i.id} className="field">
            <span className="field-label">{i.name} (%)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="fuori dal conto"
              value={values[i.id] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [i.id]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      <div className="row" style={{ marginTop: "var(--s4)" }}>
        <button type="submit" className="btn btn-primary" disabled={save.isPending}>
          {save.isPending ? "Salvo…" : "Salva"}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Annulla
        </button>
        <span className="placeholder">
          Totale {Number.isNaN(sum) ? "—" : percent(sum / 100, 2)} · vuoto = fuori dal conto
        </span>
      </div>
      {error && <p className="error-banner">{error}</p>}
    </form>
  );
}
