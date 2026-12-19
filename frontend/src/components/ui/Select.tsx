import React, { useId } from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    {
      label,
      value,
      onValueChange,
      options,
      placeholder = 'Select an option',
      error,
      disabled,
      id,
    },
    ref,
  ) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const errorId = `${selectId}-error`;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={selectId} className="text-[13px] font-medium text-[var(--color-text)]">
          {label}
        </label>
        <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
          <SelectPrimitive.Trigger
            ref={ref}
            id={selectId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={`inline-flex min-h-[44px] sm:min-h-[36px] w-full items-center justify-between gap-2 rounded-[10px] border bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-text)] transition-colors duration-150 disabled:bg-[var(--color-sunken)] disabled:cursor-not-allowed ${
              error
                ? 'border-[var(--color-danger)]'
                : 'border-[var(--color-input-border)] hover:border-[var(--color-text)]'
            }`}
          >
            <SelectPrimitive.Value placeholder={placeholder} />
            <SelectPrimitive.Icon>
              <ChevronDown className="h-4 w-4 text-[var(--color-text-muted)]" />
            </SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={4}
              className="z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5"
              style={{ boxShadow: 'var(--shadow-overlay)' }}
            >
              <SelectPrimitive.Viewport>
                {options.map((opt) => (
                  <SelectPrimitive.Item
                    key={opt.value}
                    value={opt.value}
                    className="relative flex min-h-[36px] cursor-pointer select-none items-center rounded-[10px] py-1.5 pl-8 pr-3 text-[14px] text-[var(--color-text)] outline-none data-[highlighted]:bg-[var(--color-sunken)]"
                  >
                    <SelectPrimitive.ItemIndicator className="absolute left-2 inline-flex items-center">
                      <Check className="h-4 w-4 text-[var(--color-accent)]" />
                    </SelectPrimitive.ItemIndicator>
                    <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
        {error && (
          <p id={errorId} role="alert" className="text-[12px] text-[var(--color-danger)]">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Select.displayName = 'Select';
