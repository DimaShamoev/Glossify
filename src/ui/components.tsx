import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly variant?: 'default' | 'primary' | 'quiet';
};

export function Button({ variant = 'default', className = '', ...props }: ButtonProps) {
  return <button type="button" className={`button ${variant} ${className}`} {...props} />;
}

interface SwitchRowProps {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function SwitchRow({ label, hint, checked, disabled = false, onChange }: SwitchRowProps) {
  const hintId = useId();
  return (
    <label className="row">
      <span className="row-text">
        <span>{label}</span>
        {hint && (
          <span className="muted" id={hintId} aria-hidden="true">
            {hint}
          </span>
        )}
      </span>
      <input
        className="switch"
        type="checkbox"
        role="switch"
        aria-label={label}
        aria-describedby={hint ? hintId : undefined}
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
    </label>
  );
}

interface SelectProps<T extends string> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
}

export function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  return (
    <label className="field">
      <span className="muted">{label}</span>
      <select
        className="input"
        value={value}
        onChange={(event) => {
          const chosen = options.find((option) => option.value === event.target.value);
          if (chosen) onChange(chosen.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A row that opens another screen and shows that setting's current value. */
export function LinkRow(props: {
  readonly label: string;
  readonly children: ReactNode;
  readonly onClick: () => void;
}) {
  return (
    <button type="button" className="row" onClick={props.onClick}>
      <span>{props.label}</span>
      <span className="row-value">
        {props.children}
        <span aria-hidden="true">›</span>
      </span>
    </button>
  );
}

export function Progress({ value, label }: { readonly value: number; readonly label: string }) {
  return <progress className="progress" max={1} value={value} aria-label={label} />;
}

export function Keycap({ children }: { readonly children: string }) {
  return <kbd className="keycap">{children}</kbd>;
}

export function Unsupported() {
  return (
    <p className="error" role="alert">
      This browser does not support Chrome’s built-in Translator API. Glossify needs desktop Chrome
      138 or newer.
    </p>
  );
}
