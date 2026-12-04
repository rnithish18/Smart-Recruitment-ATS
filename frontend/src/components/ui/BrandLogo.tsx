interface BrandLogoProps {
  /** Empty alt when rendered right next to the "Smart Recruitment ATS" product text. */
  alt?: string;
}

export function BrandLogo({ alt = '' }: BrandLogoProps) {
  return (
    <span
      className="relative inline-block h-10 w-10 shrink-0 overflow-hidden rounded-[10px] border border-white/15"
      style={{ background: 'linear-gradient(145deg, #0B1442 0%, #1B2A63 100%)' }}
    >
      <img
        src="/brand/logo-v2.png"
        alt={alt}
        className="pointer-events-none absolute left-1/2 top-1/2 h-auto w-[132%] max-w-none -translate-x-1/2 -translate-y-[46.5%] select-none object-contain object-center"
      />
    </span>
  );
}
