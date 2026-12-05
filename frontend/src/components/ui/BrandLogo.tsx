interface BrandLogoProps {
  /** Empty alt when rendered right next to the "Smart Recruitment ATS" product text. */
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-[8px]',
  md: 'h-10 w-10 rounded-[10px]',
  lg: 'h-14 w-14 rounded-[14px]',
};

export function BrandLogo({ alt = '', size = 'md' }: BrandLogoProps) {
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden border border-white/15 ${sizeClasses[size]}`}
      style={{ background: 'linear-gradient(145deg, #0B1442 0%, #1B2A63 100%)' }}
    >
      <img
        src="/brand/logo-v2.png"
        alt={alt}
        decoding="async"
        className="pointer-events-none absolute left-1/2 top-1/2 h-auto w-[132%] max-w-none -translate-x-1/2 -translate-y-[46.5%] select-none object-contain object-center"
      />
    </span>
  );
}
