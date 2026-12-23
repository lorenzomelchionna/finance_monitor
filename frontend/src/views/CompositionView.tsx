import { useState } from "react";
import { useComposition, useRefreshComposition } from "../api/hooks";
import { Icon } from "../components/Icon";
import { EmptyState, InstrumentPicker, Loading, Notice, PageHeader, Panel } from "../components/ui";
import { percent } from "../lib/format";
import { compositionLabel, OTHER } from "../lib/labels";
import { replaceEtf } from "../lib/router";
import { useInstrumentColor } from "../lib/useInstrumentColor";

const DIMENSIONS = [
  { key: "geography", title: "Paesi", empty: "Nessun dato geografico." },
  { key: "sector", title: "Settori", empty: "Nessun dato settoriale: gli ETF obbligazionari non ne hanno." },
] as const;

const TOP = 10;

interface Slice {
  key: string;
  weight: number;
}

/** Ranked bars in a single colour: length already says how much, so more
 * hues would only suggest a meaning that isn't there. */
function Ranking({ slices, color }: { slices: Slice[]; color: string }) {
  const [expanded, setExpanded] = useState(false);
  // "Other" is a remainder, not a country: always last, whatever its size.
  const ranked = [
    ...slices.filter((s) => s.key !== OTHER).sort((a, b) => b.weight - a.weight),
    ...slices.filter((s) => s.key === OTHER),
  ];
  const max = Math.max(...ranked.map((s) => s.weight));
  const collapsible = ranked.length > TOP + 2;
  const shown = collapsible && !expanded ? ranked.slice(0, TOP) : ranked;
  const hidden = ranked.slice(TOP).reduce((s, x) => s + x.weight, 0);

  return (
    <>
      <ul className="ranking">
        {shown.map((s) => (
          <li key={s.key}>
            <span>{compositionLabel(s.key)}</span>
            <span className="bar-track bare" aria-hidden="true">
              <span
                className="bar-fill"
                style={{
                  width: `${(s.weight / max) * 100}%`,
                  background: s.key === OTHER ? "var(--paid)" : color,
                }}
              />
            </span>
            <span className="num">{percent(s.weight)}</span>
          </li>
        ))}
      </ul>
      {collapsible && (
        <button type="button" className="btn btn-quiet" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          {expanded ? "Mostra solo i primi 10" : `Mostra gli altri ${ranked.length - TOP} (${percent(hidden)})`}
        </button>
      )}
    </>
  );
}

export function CompositionView({ etf }: { etf: number | null }) {
  const { data, isLoading, error } = useComposition();
  const refresh = useRefreshComposition();
  const colorOf = useInstrumentColor();

  const selected = data?.instruments.find((i) => i.instrument_id === etf) ?? null;
  const color = selected ? colorOf(selected.instrument_id) : "var(--accent)";

  return (
    <>
      <PageHeader title="Composizione" lead="Dove sono investiti davvero i tuoi soldi, guardando dentro gli ETF.">
        <button type="button" className="btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          <Icon name="refresh" size={18} />
          {refresh.isPending ? "Aggiorno…" : "Aggiorna dati"}
        </button>
      </PageHeader>

      {refresh.isError && <Notice tone="error">L'aggiornamento non è riuscito. Riprova fra poco.</Notice>}
      {refresh.data && refresh.data.failed.length > 0 && (
        <Notice>Non aggiornati: {refresh.data.failed.join(", ")}. Riprova fra poco.</Notice>
      )}
      {isLoading && <Loading label="Carico la composizione" />}
      {error && <Notice tone="error">La composizione non si è caricata. Ricarica la pagina per riprovare.</Notice>}

      {data && data.instruments.length === 0 && (
        <EmptyState title="Ancora nessun dato">
          <p>Scarica da JustETF paesi e settori dei tuoi ETF.</p>
          <button type="button" className="btn btn-primary" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            Aggiorna dati
          </button>
        </EmptyState>
      )}

      {data && data.instruments.length > 0 && (
        <>
          <InstrumentPicker
            allLabel="Portafoglio"
            items={data.instruments.map((i) => ({
              id: i.instrument_id,
              name: i.name,
              color: colorOf(i.instrument_id),
            }))}
            value={selected?.instrument_id ?? null}
            onChange={(id) => replaceEtf("composizione", id)}
          />
          <div className="columns">
            {DIMENSIONS.map(({ key, title, empty }) => {
              const slices = (selected ? selected.dimensions[key] : data.dimensions[key]) ?? [];
              const missing = data.missing[key] ?? [];
              const coverage = data.coverage[key] ?? 0;
              return (
                <Panel
                  key={key}
                  title={title}
                  aside={!selected && coverage < 0.995 && <span className="muted">sul {percent(coverage, 0)} del valore</span>}
                >
                  {slices.length === 0 ? (
                    <p className="muted">{empty}</p>
                  ) : (
                    <Ranking key={selected?.instrument_id ?? "all"} slices={slices} color={color} />
                  )}
                  {!selected && missing.length > 0 && (
                    <p className="muted footnote">Non conta {missing.join(", ")}, senza dati per questa voce.</p>
                  )}
                </Panel>
              );
            })}
          </div>
          <p className="muted footnote">
            Dati di JustETF, fonte pubblica non ufficiale. Per cifre esatte fa fede il factsheet dell'ETF.
          </p>
        </>
      )}
    </>
  );
}
