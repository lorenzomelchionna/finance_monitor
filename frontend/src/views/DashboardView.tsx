import { useMemo } from "react";
import { usePortfolioHistory, usePortfolioSummary, useRefreshPrices, type PortfolioSummaryOut } from "../api/hooks";
import { ContributionBars } from "../components/ContributionBars";
import { HistoryChart } from "../components/HistoryChart";
import { Icon } from "../components/Icon";
import { useOpenImport } from "../components/ImportContext";
import { PositionList } from "../components/PositionList";
import { SplitBar } from "../components/SplitBar";
import { TargetPanel } from "../components/TargetPanel";
import { EmptyState, Loading, Metric, Notice, PageHeader, Panel } from "../components/ui";
import { extractErrorMessage } from "../lib/apiError";
import { money, percent, signedPercent, toneOf } from "../lib/format";
import { href } from "../lib/router";
import { useCompact } from "../lib/useMediaQuery";

const TIP = {
  ret: "Guadagno diviso per quanto hai versato, commissioni incluse. È il totale su tutto il periodo, non un tasso annuo.",
  xirr: "Rendimento annuo (XIRR) che tiene conto di quando hai fatto ogni versamento. Con meno di un anno di storia tende a esagerare, in un senso o nell'altro.",
  contribution:
    "Quanti punti del rendimento totale vengono da ogni posizione: quota del capitale versato per rendimento della posizione. Sommati danno il rendimento qui sopra. Un ETF piccolo può rendere molto e contribuire poco.",
};

/** Loads on its own: the history comes from the price provider and must
 * never hold back the figures, which are already stored. */
function GrowthChart({ positions }: { positions: PortfolioSummaryOut["positions"] }) {
  const { data, isLoading } = usePortfolioHistory();
  const compact = useCompact();
  const height = compact ? 200 : 280;

  const [value, invested] = useMemo(
    () => [
      (data?.portfolio ?? []).map((p) => ({ date: p.date, value: p.value })),
      (data?.portfolio ?? []).map((p) => ({ date: p.date, value: p.invested })),
    ],
    [data],
  );

  if (isLoading) return <Loading label="Carico l'andamento" height={height} />;
  if (!data || value.length < 2) return null;

  // Held but without price history, or quoted in another currency: the
  // chart can't include them, and would silently disagree with the total.
  const leftOut = positions.filter(
    (p) => data.series.find((s) => s.instrument_id === p.instrument_id)?.currency !== data.base_currency,
  );
  return (
    <figure className="growth">
      <HistoryChart points={value} investedPoints={invested} currency={data.base_currency} height={height} whole />
      <figcaption>
        <ul className="legend">
          <li><span className="area-key" style={{ background: "var(--paid)" }} />Versato</li>
          <li><span className="line-key" style={{ background: "var(--accent)" }} />Valore</li>
        </ul>
        <a href={href("storico")}>Apri lo storico</a>
      </figcaption>
      {leftOut.length > 0 && (
        <p className="muted footnote">
          Il grafico non comprende {leftOut.map((p) => p.instrument_name).join(", ")}.
        </p>
      )}
    </figure>
  );
}

export function DashboardView() {
  const { data: summary, isLoading, error } = usePortfolioSummary();
  const refresh = useRefreshPrices();
  const openImport = useOpenImport();

  if (isLoading) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Loading label="Carico il portafoglio" />
      </>
    );
  }
  if (error || !summary) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Notice tone="error">Il portafoglio non si è caricato. Ricarica la pagina per riprovare.</Notice>
      </>
    );
  }
  if (summary.positions.length === 0) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <EmptyState title="Il portafoglio è vuoto">
          <p>Importa i movimenti di Fineco: posizioni, costi e rendimenti si calcolano da lì.</p>
          <button type="button" className="btn btn-primary" onClick={openImport}>
            Importa movimenti
          </button>
        </EmptyState>
      </>
    );
  }

  const base = summary.base_currency;
  const invested = summary.total_cost_base;
  const simpleReturn = invested > 0 ? summary.total_pnl_base / invested : null;
  const priced = summary.positions.filter((p) => p.value_base !== null);
  const unpriced = summary.positions.filter((p) => p.value_base === null);
  const refreshed = (refresh.data ?? []).filter((r) =>
    summary.positions.some((p) => p.instrument_id === r.instrument_id),
  );
  const stale = summary.positions.filter((p) =>
    refreshed.some((r) => r.instrument_id === p.instrument_id && r.status !== "ok"),
  );
  const missingPrice = unpriced.some((p) => p.exclusion_reason !== "missing_fx");
  const missingFx = unpriced.some((p) => p.exclusion_reason === "missing_fx");
  const currencies = Object.entries(summary.currency_exposure);

  return (
    <>
      <PageHeader title="Dashboard">
        <span className="muted" role="status">
          {refresh.isError
            ? `Prezzi non aggiornati: ${extractErrorMessage(refresh.error)}`
            : refresh.isSuccess
              ? stale.length === 0
                ? "Prezzi aggiornati"
                : stale.length === refreshed.length
                  ? "Nessun prezzo aggiornato"
                  : `Prezzi aggiornati, tranne ${stale.map((p) => p.instrument_name).join(", ")}`
              : ""}
        </span>
        <button type="button" className="btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          <Icon name="refresh" size={18} />
          {refresh.isPending ? "Aggiorno…" : "Aggiorna prezzi"}
        </button>
      </PageHeader>

      {unpriced.length > 0 && (
        <Notice>
          {unpriced.length === 1
            ? `${unpriced[0].instrument_name} è fuori dai totali, perché manca il prezzo o il cambio.`
            : `${unpriced.length} posizioni sono fuori dai totali, perché manca il prezzo o il cambio.`}{" "}
          {missingPrice && (
            <>
              Scrivi il prezzo nella lista qui sotto, oppure imposta il ticker in{" "}
              <a href={href("strumenti")}>Strumenti</a>.{" "}
            </>
          )}
          {missingFx && "Per il cambio, riprova più tardi con Aggiorna prezzi."}
        </Notice>
      )}

      <section className="hero" aria-label="Valore del portafoglio">
        <div className="hero-figures">
          <div>
            <p className="muted">Il tuo portafoglio vale</p>
            <p className="hero-value">{money(summary.total_value_base, base)}</p>
          </div>
          <SplitBar paid={invested} value={summary.total_value_base} currency={base} />
          <dl className="metrics">
            <Metric
              label="Rendimento"
              tip={TIP.ret}
              value={simpleReturn != null ? signedPercent(simpleReturn) : "–"}
              tone={toneOf(simpleReturn)}
            />
            <Metric
              label="Annualizzato"
              tip={TIP.xirr}
              value={summary.xirr != null ? signedPercent(summary.xirr) : "–"}
              tone={toneOf(summary.xirr)}
            />
          </dl>
        </div>
        <GrowthChart positions={summary.positions} />
      </section>

      <Panel
        title="Posizioni"
        aside={
          currencies.length > 1 && (
            <span className="muted">{currencies.map(([c, f]) => `${c} ${percent(f, 0)}`).join(", ")}</span>
          )
        }
      >
        <PositionList positions={summary.positions} total={summary.total_value_base} currency={base} />
      </Panel>

      <div className="columns">
        <TargetPanel positions={summary.positions} currency={base} />
        {simpleReturn != null && (
          <Panel
            title="Contributo al rendimento"
            tip={TIP.contribution}
            aside={<span className="muted">Totale {signedPercent(simpleReturn)}</span>}
          >
            <ContributionBars positions={priced} totalCost={invested} currency={base} />
          </Panel>
        )}
      </div>
    </>
  );
}
