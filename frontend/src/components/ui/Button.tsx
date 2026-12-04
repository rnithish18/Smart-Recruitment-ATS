import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'text-white border border-transparent hover:opacity-95',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-sunken)]',
  quiet:
    'bg-transparent text-[var(--color-text-muted)] border border-transparent hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)]',
  danger:
    'bg-[var(--color-danger-solid)] text-white border border-transparent hover:opacity-90',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3.5 text-[13px]',
  md: 'min-h-[44px] sm:min-h-[38px] px-4 text-[14px]',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      loadingText = 'Saving...',
      disabled,
      className = '',
      style,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;
    const mergedStyle =
      variant === 'primary'
        ? { backgroundImage: 'var(--gradient-brand)', ...style }
        : style;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        style={mergedStyle}
        className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {loading ? loadingText : children}
      </button>
    );
  },
);
Button.displayName = 'Button';
