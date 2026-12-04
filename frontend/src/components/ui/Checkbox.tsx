import { useId } from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}

export function Checkbox({
  label,
  checked,
  onCheckedChange,
  disabled,
  id,
}: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;

  return (
    <label
      htmlFor={checkboxId}
      className={`inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center gap-2.5 text-[14px] text-[var(--color-text)] ${
        disabled ? 'cursor-not-allowed opacity-50' : ''
      }`}
    >
      <CheckboxPrimitive.Root
        id={checkboxId}
        checked={checked}
        onCheckedChange={(val) => onCheckedChange(val === true)}
        disabled={disabled}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[var(--color-input-border)] bg-[var(--color-surface)] data-[state=checked]:border-[var(--color-primary-solid)] data-[state=checked]:bg-[var(--color-primary-solid)]"
      >
        <CheckboxPrimitive.Indicator className="text-white">
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span>{label}</span>
    </label>
  );
}
