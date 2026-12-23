import type { CalibrationOut } from "../api/hooks";
import { percent, shortDate, signedPercent } from "../lib/format";

interface Props {
  calibration: CalibrationOut;
  onApply: (values: { volatility: number; expectedReturn?: number }) => void;
}

/** Historical figures of today's mix, offered as simulation inputs.
 * Applying is explicit: the return estimate is far too uncertain to be
 * slipped into the form silently. */
export function CalibrationNote({ calibration: c, onApply }: Props) {
  const low = c.expected_annual_return - c.return_std_error * 2;
  const high = c.expected_annual_return + c.return_std_error * 2;

  return (
    <div className="calibration">
      <p>
        Dal {shortDate(c.start_date)} il tuo mix attuale avrebbe reso il{" "}
        <strong>{signedPercent(c.cagr)}</strong> annuo composto, con volatilità{" "}
        <strong>{percent(c.annual_volatility)}</strong> e un calo massimo del{" "}
        <strong>{percent(c.max_drawdown)}</strong>.
      </p>
      <p className="placeholder">
        La volatilità è una stima solida. Il rendimento no: con {c.years.toFixed(1).replace(".", ",")}{" "}
        anni di dati il valore vero può stare fra {signedPercent(low, 0)} e {signedPercent(high, 0)}.
        Il campo riceve {percent(c.expected_annual_return)}, cioè la media annua: è più alta del
        rendimento composto perché l'effetto della volatilità lo applica già la simulazione.
        {c.late_instruments.length > 0 &&
          ` ${c.late_instruments.join(", ")}: quotazione più recente, entra nel calcolo solo da quando ha prezzi.`}
      </p>
      {c.missing_instruments.length > 0 && (
        <p className="error-banner">
          Attenzione: il calcolo non comprende {c.missing_instruments.join(", ")} (senza storico
          prezzi o in valuta diversa). Le cifre descrivono solo il resto del portafoglio.
        </p>
      )}
      <div className="calibration-actions">
        <button type="button" className="btn" onClick={() => onApply({ volatility: c.annual_volatility })}>
          Usa la volatilità storica
        </button>
        <button
          type="button"
          className="btn"
          onClick={() =>
            onApply({ volatility: c.annual_volatility, expectedReturn: c.expected_annual_return })
          }
        >
          Usa volatilità e rendimento
        </button>
      </div>
    </div>
  );
}
