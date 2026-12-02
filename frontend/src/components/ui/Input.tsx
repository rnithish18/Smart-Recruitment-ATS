import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, id, className = '', ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-[13px] font-medium text-[var(--color-text)]">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`min-h-[44px] sm:min-h-[36px] w-full rounded-[10px] border bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition-colors duration-150 disabled:bg-[var(--color-sunken)] disabled:cursor-not-allowed ${
            error
              ? 'border-[var(--color-danger)]'
              : 'border-[var(--color-input-border)] hover:border-[var(--color-text)]'
          } ${className}`}
          {...props}
        />
        {hint && !error && (
          <p id={hintId} className="text-[12px] text-[var(--color-text-muted)]">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-[12px] text-[var(--color-danger)]">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';
