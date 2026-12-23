import { useState } from "react";
import type { InstrumentOut, PositionOut } from "../api/hooks";
import { money, quantity } from "../lib/format";
import { Switch } from "./ui";

interface Props {
  instrument: InstrumentOut;
  color: string;
  /** Derived position; null when excluded or fully sold, undefined while
   * unknown (loading, or the request failed). */
  position: PositionOut | null | undefined;
  onPatch: (patch: { name?: string; ticker?: string; included?: boolean }) => void;
}

/** Text field that saves on blur or Enter. Follows the saved value when it
 * changes elsewhere (ticker lookup), but never under the user's hands. */
function SavedField({
  saved,
  onSave,
  required,
  ...input
}: {
  saved: string;
  onSave: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  autoCapitalize?: string;
  spellCheck?: boolean;
}) {
  const [text, setText] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (!editing) setText(saved);
  }

  return (
    <input
      {...input}
      type="text"
      className="input"
      value={text}
      onFocus={() => setEditing(true)}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onBlur={() => {
        setEditing(false);
        const trimmed = text.trim();
        if (required && !trimmed) setText(saved);
        else if (trimmed !== saved) onSave(trimmed);
      }}
    />
  );
}

/** One instrument: whether it counts, its editable name and ticker, and
 * the figures derived from its transactions (read-only). */
export function InstrumentRow({ instrument, color, position, onPatch }: Props) {
  return (
    <li className={`instrument ${instrument.included ? "" : "excluded"}`}>
      <Switch
        checked={instrument.included}
        onChange={(included) => onPatch({ included })}
        label={`Conta ${instrument.name} nel portafoglio`}
        hideLabel
      />
      <label className="instrument-name">
        <span className="field-label">
          <span className="dot" style={{ background: color }} /> Nome
        </span>
        <SavedField required saved={instrument.name} onSave={(name) => onPatch({ name })} />
      </label>
      <label className="instrument-ticker">
        <span className="field-label">Ticker</span>
        <SavedField
          placeholder="es. VWCE.MI"
          autoCapitalize="characters"
          spellCheck={false}
          saved={instrument.ticker ?? ""}
          onSave={(ticker) => onPatch({ ticker })}
        />
      </label>
      <p className="instrument-facts muted">
        {!instrument.included
          ? "Escluso dal portafoglio"
          : position
            ? `${quantity(position.quantity)} ${position.quantity === 1 ? "quota" : "quote"} a ${money(position.avg_cost)} di media, ${money(position.invested)} in tutto, commissioni incluse`
            : position === undefined
              ? "–"
              : "Nessuna quota in portafoglio"}
        {instrument.isin && <span className="isin">ISIN {instrument.isin}</span>}
      </p>
    </li>
  );
}
