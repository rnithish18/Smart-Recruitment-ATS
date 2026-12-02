export function ProgressBar({
  value,
  label,
}: {
  value: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-[12px] font-medium text-[var(--color-text-muted)]">
          <span>{label}</span>
          <span className="tabular-nums text-[var(--color-text)]">{clamped}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-sunken)]"
      >
        <div
          className="h-full rounded-full transition-all duration-150"
          style={{ width: `${clamped}%`, backgroundImage: 'var(--gradient-brand)' }}
        />
      </div>
    </div>
  );
}
