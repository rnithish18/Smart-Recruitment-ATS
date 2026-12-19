import React, { useId } from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  (
    {
      label,
      checked,
      onCheckedChange,
      disabled,
      id,
      'aria-label': ariaLabel,
      'aria-invalid': ariaInvalid,
      'aria-describedby': ariaDescribedBy,
    },
    ref,
  ) => {
    const generatedId = useId();
    const checkboxId = id ?? generatedId;

    const box = (
      <CheckboxPrimitive.Root
        ref={ref}
        id={checkboxId}
        checked={checked}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onCheckedChange={(val) => onCheckedChange(val === true)}
        disabled={disabled}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border bg-[var(--color-surface)] data-[state=checked]:border-[var(--color-primary-solid)] data-[state=checked]:bg-[var(--color-primary-solid)] ${
          ariaInvalid ? 'border-[var(--color-danger)]' : 'border-[var(--color-input-border)]'
        }`}
      >
        <CheckboxPrimitive.Indicator className="text-white">
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
    );

    if (!label) {
      return (
        <div
          className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center ${
            disabled ? 'cursor-not-allowed opacity-50' : ''
          }`}
        >
          {box}
        </div>
      );
    }

    return (
      <label
        htmlFor={checkboxId}
        className={`inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center gap-2.5 text-[14px] text-[var(--color-text)] ${
          disabled ? 'cursor-not-allowed opacity-50' : ''
        }`}
      >
        {box}
        <span>{label}</span>
      </label>
    );
  },
);
Checkbox.displayName = 'Checkbox';
