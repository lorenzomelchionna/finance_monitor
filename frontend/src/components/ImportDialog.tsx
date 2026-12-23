import { useState } from "react";
import { useImportTransactions, type ImportResultOut } from "../api/hooks";
import { extractErrorMessage } from "../lib/apiError";
import { href } from "../lib/router";
import { Icon } from "./Icon";
import { Dialog, Notice } from "./ui";

/** The only place where the broker export comes in. Reachable from every
 * page, so the button isn't repeated inside each one. */
export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const importTx = useImportTransactions();
  const [result, setResult] = useState<ImportResultOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file || importTx.isPending) return;
    setError(null);
    setResult(null);
    try {
      setResult(await importTx.mutateAsync(file));
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  function close() {
    setResult(null);
    setError(null);
    onClose();
  }

  return (
    <Dialog open={open} onClose={close} title="Importa movimenti">
      <div className="stack">
        <p className="muted">
          Carica l'export "Movimenti Dossier Titoli" di Fineco, in formato .xlsx. Puoi ricaricare lo
          stesso periodo: le operazioni già presenti vengono saltate.
        </p>
        <label
          className={`dropzone ${dragging ? "dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files[0]);
          }}
        >
          <input
            type="file"
            accept=".xlsx"
            className="sr-only"
            disabled={importTx.isPending}
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Icon name="import" size={28} />
          <strong>{importTx.isPending ? "Importo i movimenti…" : "Scegli il file"}</strong>
          <span className="muted desktop-only">oppure trascinalo qui</span>
        </label>

        {error && <Notice tone="error">Import non riuscito: {error}</Notice>}
        {result && (
          <Notice tone={result.imported + result.duplicates === 0 ? "warn" : "ok"}>
            {result.imported + result.duplicates === 0
              ? "Nel file non ci sono acquisti o vendite riconosciuti. Controlla il periodo dell'export."
              : result.imported === 0
              ? "Nessuna operazione nuova: erano già tutte presenti."
              : `${result.imported === 1 ? "Importata 1 operazione" : `Importate ${result.imported} operazioni`}${
                  result.duplicates > 0 ? `, ${result.duplicates} erano già presenti` : ""
                }.`}
            {result.created_instruments.length > 0 && (
              <>
                {" "}
                Strumenti nuovi: {result.created_instruments.join(", ")}. Imposta il ticker in{" "}
                <a href={href("strumenti")} onClick={close}>
                  Strumenti
                </a>{" "}
                per avere i prezzi automatici.
              </>
            )}
          </Notice>
        )}
      </div>
    </Dialog>
  );
}
