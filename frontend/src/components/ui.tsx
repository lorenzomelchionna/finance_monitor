import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";
import { InfoTip } from "./InfoTip";

export function PageHeader({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {lead && <p className="muted">{lead}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function Panel({
  title,
  tip,
  aside,
  children,
  className = "",
}: {
  title: string;
  tip?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section className={`panel ${className}`} aria-labelledby={id}>
      <div className="panel-header">
        <div className="panel-title">
          <h2 id={id}>{title}</h2>
          {tip && <InfoTip label={title} text={tip} />}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Metric({
  label,
  tip,
  value,
  tone = "",
  note,
}: {
  label: string;
  tip?: string;
  value: ReactNode;
  tone?: string;
  note?: ReactNode;
}) {
  return (
    <div className="metric">
      <dt>
        {label}
        {tip && <InfoTip label={label} text={tip} />}
      </dt>
      <dd className={tone}>{value}</dd>
      {note && <dd className="metric-note">{note}</dd>}
    </div>
  );
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  hideLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hideLabel?: boolean;
}) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={hideLabel ? "sr-only" : ""}>{label}</span>
    </label>
  );
}

/** Text field for numbers, with its unit inside the box. */
export function NumberField({
  label,
  tip,
  value,
  onChange,
  suffix,
  placeholder,
  invalid,
  focusOnMount,
}: {
  label: string;
  tip?: string;
  invalid?: boolean;
  /** For a form that replaces the button that opened it. */
  focusOnMount?: boolean;
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
  placeholder?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusOnMount) input.current?.focus();
  }, [focusOnMount]);

  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {tip && <InfoTip label={label} text={tip} />}
      </div>
      <div className="input-box">
        <input
          id={id}
          ref={input}
          aria-invalid={invalid || undefined}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        {suffix && <span aria-hidden="true">{suffix}</span>}
      </div>
    </div>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "ok" | "error"; children: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={tone === "ok" ? "check" : "warning"} size={20} />
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Loading({ label, height = 320 }: { label: string; height?: number }) {
  return (
    <div className="skeleton" style={{ height }} role="status">
      <span>{label}</span>
    </div>
  );
}

/** Native modal: focus trap, Esc and inert background come for free.
 * Rises from the bottom on phones, centred elsewhere. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={id}
      onClose={onClose}
      // The dialog has no padding of its own, so a click that lands on it
      // rather than on its content is a click on the backdrop.
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="dialog-body">
        <div className="panel-header">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Chiudi">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export interface PickerItem {
  id: number;
  name: string;
  color: string;
}

/** Whole portfolio or one instrument; scrolls sideways on phones. */
export function InstrumentPicker({
  items,
  value,
  onChange,
  allLabel,
}: {
  items: PickerItem[];
  value: number | null;
  onChange: (id: number | null) => void;
  allLabel: string;
}) {
  const strip = useRef<HTMLDivElement>(null);

  // On a phone the chosen chip may sit past the edge, for example when
  // arriving from a link. Moves the strip only, never the page.
  useEffect(() => {
    const el = strip.current;
    const chip = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && chip) el.scrollLeft = chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2;
  }, [value, items.length]);

  return (
    <div className="chips" role="group" aria-label="Strumento" ref={strip}>
      <button type="button" className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>
        {allLabel}
      </button>
      {[...items].sort((a, b) => a.id - b.id).map((i) => (
        <button key={i.id} type="button" className="chip" aria-pressed={value === i.id} onClick={() => onChange(i.id)}>
          <span className="dot" style={{ background: i.color }} />
          {i.name}
        </button>
      ))}
    </div>
  );
}
