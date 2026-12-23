import { useId, useRef, useState, type CSSProperties } from "react";
import { Icon } from "./Icon";

const WIDTH = 288;
const GAP = 8;

/** Explanation behind an "i" button. Uses the native popover, so it
 * works by tap and keyboard as well as by mouse, closes on Esc or on an
 * outside click, and is never clipped by its container. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [style, setStyle] = useState<CSSProperties>({});

  function place() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(WIDTH, window.innerWidth - 2 * GAP);
    const left = Math.max(GAP, Math.min(rect.left - 16, window.innerWidth - width - GAP));
    const below = rect.bottom < window.innerHeight * 0.6;
    setStyle({
      width,
      left,
      ...(below ? { top: rect.bottom + GAP } : { bottom: window.innerHeight - rect.top + GAP }),
    });
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="infotip"
        popoverTarget={id}
        aria-label={`Cosa significa: ${label}`}
        onClick={place}
      >
        <Icon name="info" size={16} />
      </button>
      <span id={id} popover="auto" className="infotip-bubble" style={style}>
        {text}
      </span>
    </>
  );
}
