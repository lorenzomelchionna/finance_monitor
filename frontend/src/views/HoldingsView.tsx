import { useInstruments, usePositions, useResolveTickers, useUpdateInstrument } from "../api/hooks";
import { useOpenImport } from "../components/ImportContext";
import { InstrumentRow } from "../components/InstrumentRow";
import { EmptyState, Loading, Notice, PageHeader } from "../components/ui";
import { extractErrorMessage } from "../lib/apiError";
import { useInstrumentColor } from "../lib/useInstrumentColor";

export function HoldingsView() {
  const { data: instruments, isLoading, error } = useInstruments();
  const { data: positions, isError: positionsFailed } = usePositions();
  const update = useUpdateInstrument();
  const resolve = useResolveTickers();
  const colorOf = useInstrumentColor();
  const openImport = useOpenImport();

  const missingTicker = (instruments ?? []).filter((i) => !i.ticker);
  const positionOf = new Map((positions ?? []).map((p) => [p.instrument.id, p]));
  const found = Object.entries(resolve.data?.resolved ?? {});
  const unresolved = resolve.data?.unresolved ?? [];

  return (
    <>
      <PageHeader
        title="Strumenti"
        lead="Quote e costi arrivano dai movimenti importati. Qui imposti il ticker da cui prendere i prezzi e scegli cosa conta: uno strumento spento esce da tutte le pagine di analisi, ma le sue transazioni restano."
      />

      {isLoading && <Loading label="Carico gli strumenti" />}
      {error && <Notice tone="error">Gli strumenti non si sono caricati. Ricarica la pagina per riprovare.</Notice>}
      {positionsFailed && (
        <Notice tone="error">Quote e costi non si sono caricati. Ricarica la pagina per riprovare.</Notice>
      )}
      {update.isError && (
        <Notice tone="error">Modifica non salvata: {extractErrorMessage(update.error)}</Notice>
      )}

      {missingTicker.length > 0 && (
        <Notice>
          <p>
            {missingTicker.length === 1
              ? `${missingTicker[0].name} non ha un ticker: il suo prezzo non si aggiorna da solo.`
              : `${missingTicker.length} strumenti non hanno un ticker: i loro prezzi non si aggiornano da soli.`}
          </p>
          {unresolved.length > 0 && (
            <p>Non trovati in automatico, da scrivere a mano: {unresolved.join(", ")}.</p>
          )}
          <button type="button" className="btn" onClick={() => resolve.mutate()} disabled={resolve.isPending}>
            {resolve.isPending ? "Cerco…" : "Cerca il ticker dall'ISIN"}
          </button>
        </Notice>
      )}
      {resolve.isError && <Notice tone="error">Ricerca non riuscita. Riprova fra poco.</Notice>}
      {found.length > 0 && (
        <Notice tone="ok">Trovati: {found.map(([name, t]) => `${name} (${t})`).join(", ")}.</Notice>
      )}

      {instruments && instruments.length === 0 && (
        <EmptyState title="Ancora nessuno strumento">
          <p>Compaiono da soli quando importi i movimenti di Fineco.</p>
          <button type="button" className="btn btn-primary" onClick={openImport}>
            Importa movimenti
          </button>
        </EmptyState>
      )}

      {instruments && instruments.length > 0 && (
        <ul className="panel instruments">
          {instruments.map((i) => (
            <InstrumentRow
              key={i.id}
              instrument={i}
              color={colorOf(i.id)}
              position={positions ? (positionOf.get(i.id) ?? null) : undefined}
              onPatch={(patch) => update.mutate({ id: i.id, ...patch })}
            />
          ))}
        </ul>
      )}
    </>
  );
}
