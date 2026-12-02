import { useId } from 'react';

export interface DateTimeFieldProps {
  label: string;
  mode?: 'date' | 'datetime-local';
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  id?: string;
}

export function DateTimeField({
  label,
  mode = 'datetime-local',
  value,
  onChange,
  error,
  hint,
  disabled,
  id,
}: DateTimeFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-[13px] font-medium text-[var(--color-text)]">
        {label}
      </label>
      <input
        id={fieldId}
        type={mode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        className={`min-h-[44px] sm:min-h-[36px] w-full rounded-[10px] border bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-text)] transition-colors duration-150 disabled:bg-[var(--color-sunken)] disabled:cursor-not-allowed ${
          error
            ? 'border-[var(--color-danger)]'
            : 'border-[var(--color-input-border)] hover:border-[var(--color-text)]'
        }`}
      />
      {hint && !error && (
        <p className="text-[12px] text-[var(--color-text-muted)]">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-[12px] text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
