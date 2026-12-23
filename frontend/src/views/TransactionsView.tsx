import { useMemo } from "react";
import { useInstruments, useTransactions, type TransactionOut } from "../api/hooks";
import { Icon } from "../components/Icon";
import { useOpenImport } from "../components/ImportContext";
import { EmptyState, InstrumentPicker, Loading, Metric, Notice, PageHeader } from "../components/ui";
import { money, monthName, quantity, shortDate } from "../lib/format";
import { replaceEtf } from "../lib/router";
import { useInstrumentColor } from "../lib/useInstrumentColor";
import { useCompact } from "../lib/useMediaQuery";

const net = (rows: TransactionOut[]) =>
  rows.reduce((s, t) => s + (t.sign === "A" ? t.gross_amount : -t.gross_amount), 0);

export function TransactionsView({ etf }: { etf: number | null }) {
  const { data: transactions, isLoading, error } = useTransactions();
  const { data: instruments } = useInstruments();
  const colorOf = useInstrumentColor();
  const compact = useCompact();
  const openImport = useOpenImport();

  // The user's own names, not the broker's ("VAN FTSE ALL USD-AC").
  const nameOf = useMemo(() => {
    const names = new Map<number, string>();
    for (const t of transactions ?? []) names.set(t.instrument_id, t.name);
    for (const i of instruments ?? []) if (names.has(i.id)) names.set(i.id, i.name);
    return names;
  }, [transactions, instruments]);

  const filter = etf !== null && nameOf.has(etf) ? etf : null;
  const rows = useMemo(
    () => (transactions ?? []).filter((t) => filter === null || t.instrument_id === filter),
    [transactions, filter],
  );

  const months = useMemo(() => {
    const groups = new Map<string, TransactionOut[]>();
    for (const t of [...rows].sort((a, b) => b.trade_date.localeCompare(a.trade_date))) {
      const key = t.trade_date.slice(0, 7);
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
    return [...groups.entries()];
  }, [rows]);

  const importButton = (label: string) => (
    <button type="button" className="btn btn-primary" onClick={openImport}>
      <Icon name="import" size={18} /> {label}
    </button>
  );

  return (
    <>
      <PageHeader title="Transazioni">
        {/* The sidebar already has this button. */}
        {rows.length > 0 && <div className="without-sidebar">{importButton("Importa")}</div>}
      </PageHeader>
      {isLoading && <Loading label="Carico le transazioni" />}
      {error && <Notice tone="error">Le transazioni non si sono caricate. Ricarica la pagina per riprovare.</Notice>}

      {transactions && transactions.length === 0 && (
        <EmptyState title="Ancora nessuna transazione">
          <p>Carica l'export "Movimenti Dossier Titoli" di Fineco.</p>
          {importButton("Importa movimenti")}
        </EmptyState>
      )}

      {rows.length > 0 && (
        <>
          <InstrumentPicker
            allLabel="Tutte"
            items={[...nameOf.entries()].map(([id, name]) => ({ id, name, color: colorOf(id) }))}
            value={filter}
            onChange={(id) => replaceEtf("transazioni", id)}
          />
          <dl className="metrics page-metrics">
            <Metric label="Investito" tip="Acquisti meno vendite, senza commissioni." value={money(net(rows))} />
            <Metric label="Commissioni" value={money(rows.reduce((s, t) => s + t.commissions, 0))} />
            <Metric label="Operazioni" value={rows.length} />
          </dl>

          <div className="panel ledger">
            {months.map(([key, txns]) => (
              <section key={key} aria-label={monthName(`${key}-01`)}>
                <h2 className="month">
                  <span>{monthName(`${key}-01`)}</span>
                  <span className="muted">{money(net(txns))}</span>
                </h2>
                <ul className="rows">
                  {txns.map((t) => (
                    <li key={t.id} className="txn">
                      <span className="dot" style={{ background: colorOf(t.instrument_id) }} />
                      <span className="txn-name">
                        {nameOf.get(t.instrument_id)}
                        {t.sign === "V" && <span className="tag">Vendita</span>}
                      </span>
                      <span className="txn-date muted">{shortDate(t.trade_date)}</span>
                      <span className="txn-qty muted">
                        {quantity(t.quantity)} {t.quantity === 1 ? "quota" : "quote"} a {money(t.price, t.currency)}
                      </span>
                      <span className="txn-fee muted">
                        {t.commissions > 0 ? `${money(t.commissions)} di commissioni` : compact ? "" : "Senza commissioni"}
                      </span>
                      <span className="txn-total">
                        {t.sign === "V" ? "−" : ""}
                        {money(t.gross_amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
