import { money, signedMoney } from "../lib/format";

/** What you paid in versus what the market did with it. On a loss the
 * red part is carved out of your money instead of added to it. */
export function SplitBar({ paid, value, currency }: { paid: number; value: number; currency: string }) {
  const gain = value - paid;
  const whole = Math.max(paid, value);
  if (whole <= 0) return null;
  const own = Math.min(paid, value);

  return (
    <div>
      <div className="split-bar" aria-hidden="true">
        <span style={{ flexGrow: own, background: "var(--paid)" }} />
        {gain !== 0 && (
          <span style={{ flexGrow: Math.abs(gain), background: gain > 0 ? "var(--pos)" : "var(--neg)" }} />
        )}
      </div>
      <dl className="split-legend">
        <div>
          <dt>Versati da te</dt>
          <dd>{money(paid, currency)}</dd>
        </div>
        <div>
          <dt>{gain >= 0 ? "Aggiunti dal mercato" : "Tolti dal mercato"}</dt>
          <dd className={gain > 0 ? "pos" : gain < 0 ? "neg" : ""}>{signedMoney(gain, currency)}</dd>
        </div>
      </dl>
    </div>
  );
}
