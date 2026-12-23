import { useState, type FormEvent } from "react";
import { useSetManualPrice, type PortfolioSummaryOut } from "../api/hooks";
import { extractErrorMessage } from "../lib/apiError";
import { money, percent, quantity, signedMoney, signedPercent, toneOf } from "../lib/format";
import { parseLocaleNumber } from "../lib/number";
import { href } from "../lib/router";
import { useInstrumentColor } from "../lib/useInstrumentColor";
import { useCompact } from "../lib/useMediaQuery";
import { Icon } from "./Icon";
import { InfoTip } from "./InfoTip";

type Position = PortfolioSummaryOut["positions"][number];

const TIP = {
  weight: "Quanto pesa la posizione sul valore totale del portafoglio.",
  gain: "Valore di oggi meno costo. Non è incassato finché non vendi, e la percentuale non è annualizzata.",
  xirr: "Rendimento annualizzato (XIRR): tiene conto di quando hai fatto ogni acquisto. Con meno di un anno di storia tende a esagerare, in un senso o nell'altro.",
  cost: "Quanto hai speso per la posizione, commissioni incluse.",
};

function ManualPrice({ position }: { position: Position }) {
  const save = useSetManualPrice();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const price = parseLocaleNumber(text);
    if (!(price > 0)) {
      setError("Scrivi un prezzo maggiore di zero.");
      return;
    }
    setError(null);
    save.mutate(
      { instrumentId: position.instrument_id, price, currency: position.price_currency },
      { onError: (err) => setError(extractErrorMessage(err)) },
    );
  }

  return (
    <form className="manual-price" onSubmit={submit}>
      <span>
        {position.exclusion_reason === "missing_fx" ? "Manca il cambio." : "Manca il prezzo."}
      </span>
      {position.exclusion_reason !== "missing_fx" && (
        <>
          <div className="input-box">
            <input
              type="text"
              inputMode="decimal"
              aria-label={`Prezzo di ${position.instrument_name}`}
              placeholder="Prezzo"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <span aria-hidden="true">{position.price_currency}</span>
          </div>
          <button type="submit" className="btn" disabled={save.isPending}>
            Salva
          </button>
        </>
      )}
      {error && <span className="neg" role="alert">{error}</span>}
    </form>
  );
}

/** Every holding, biggest first: a table where there is room, tappable
 * rows that open on the details where there isn't. */
export function PositionList({ positions, total, currency }: { positions: Position[]; total: number; currency: string }) {
  const compact = useCompact();
  const colorOf = useInstrumentColor();

  const rows = [...positions]
    .sort((a, b) => (b.value_base ?? -1) - (a.value_base ?? -1))
    .map((p) => ({
      ...p,
      color: colorOf(p.instrument_id),
      weight: p.value_base != null && total > 0 ? p.value_base / total : null,
      ret: p.pnl_base != null && p.cost_base ? p.pnl_base / p.cost_base : null,
    }));

  const allocation = (
    <div className="allocation" aria-hidden="true">
      {rows
        .filter((r) => r.weight)
        .map((r) => (
          <span key={r.instrument_id} style={{ flexGrow: r.weight ?? 0, background: r.color }} />
        ))}
    </div>
  );

  if (compact) {
    return (
      <>
        {allocation}
        <ul className="rows">
          {rows.map((p) => (
            <li key={p.instrument_id}>
              <details className="position" open={p.value_base === null}>
                <summary>
                  <span className="dot" style={{ background: p.color }} />
                  <span className="position-name">{p.instrument_name}</span>
                  <span className="position-value">{p.value_base != null ? money(p.value_base, currency) : "–"}</span>
                  <Icon name="chevron" size={18} />
                  <span className="position-weight">{p.weight != null ? percent(p.weight) : "Fuori dai totali"}
                    {p.price_status === "manual" && <span className="tag">prezzo manuale</span>}
                  </span>
                  <span className={`position-gain ${toneOf(p.pnl_base)}`}>
                    {p.ret != null ? signedPercent(p.ret) : ""}
                  </span>
                </summary>
                {p.value_base === null && <ManualPrice position={p} />}
                <dl className="details-grid">
                  <div>
                    <dt>Guadagno</dt>
                    <dd className={toneOf(p.pnl_base)}>{p.pnl_base != null ? signedMoney(p.pnl_base, currency) : "–"}</dd>
                  </div>
                  <div>
                    <dt>Costo</dt>
                    <dd>{p.cost_base != null ? money(p.cost_base, currency) : "–"}</dd>
                  </div>
                  <div>
                    <dt>Annualizzato <InfoTip label="Annualizzato" text={TIP.xirr} /></dt>
                    <dd className={toneOf(p.xirr)}>{p.xirr != null ? signedPercent(p.xirr) : "–"}</dd>
                  </div>
                  <div>
                    <dt>Quote</dt>
                    <dd>{quantity(p.quantity)}</dd>
                  </div>
                </dl>
                <a className="btn" href={href("storico", p.instrument_id)}>
                  Apri lo storico
                </a>
              </details>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      {allocation}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Strumento</th>
              <th scope="col" className="num">Peso <InfoTip label="Peso" text={TIP.weight} /></th>
              <th scope="col" className="num">Quote</th>
              <th scope="col" className="num">Costo <InfoTip label="Costo" text={TIP.cost} /></th>
              <th scope="col" className="num">Valore</th>
              <th scope="col" className="num">Guadagno <InfoTip label="Guadagno" text={TIP.gain} /></th>
              <th scope="col" className="num">Annualizzato <InfoTip label="Annualizzato" text={TIP.xirr} /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.instrument_id}>
                <th scope="row">
                  <a className="row-link" href={href("storico", p.instrument_id)} title="Apri lo storico">
                    <span className="dot" style={{ background: p.color }} />
                    {p.instrument_name}
                  </a>
                  {p.price_status === "manual" && <span className="tag">prezzo manuale</span>}
                </th>
                {p.value_base === null ? (
                  <td colSpan={6}>
                    <ManualPrice position={p} />
                  </td>
                ) : (
                  <>
                    <td className="num">{p.weight != null ? percent(p.weight) : "–"}</td>
                    <td className="num">{quantity(p.quantity)}</td>
                    <td className="num">{p.cost_base != null ? money(p.cost_base, currency) : "–"}</td>
                    <td className="num strong">{money(p.value_base, currency)}</td>
                    <td className={`num ${toneOf(p.pnl_base)}`}>
                      {p.pnl_base != null ? signedMoney(p.pnl_base, currency) : "–"}
                      {p.ret != null && <small>{signedPercent(p.ret)}</small>}
                    </td>
                    <td className={`num ${toneOf(p.xirr)}`}>{p.xirr != null ? signedPercent(p.xirr) : "–"}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
