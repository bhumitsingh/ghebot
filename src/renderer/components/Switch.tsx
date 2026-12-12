interface SwitchProps {
  checked: boolean;
  onChange(checked: boolean): void;
  'aria-label': string;
  disabled?: boolean;
}

/** An on/off switch. Used in place of checkboxes for settings. */
export function Switch({ checked, onChange, 'aria-label': label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-thumb" />
    </button>
  );
}
