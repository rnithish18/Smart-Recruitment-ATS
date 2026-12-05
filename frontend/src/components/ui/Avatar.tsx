import { useEffect, useState } from 'react';

const PERSON_PALETTES = [
  'bg-[#E7EFF9] text-[#1D5FA8]',
  'bg-[#E5F5EC] text-[#1F7A4D]',
  'bg-[#EEE9FD] text-[#5B3FD0]',
  'bg-[#FFF3D6] text-[#8A5A00]',
];

const COMPANY_PALETTES = [
  'bg-[#E7EFF9] text-[#2457D6]',
  'bg-[#EEE9FD] text-[#5B3FD0]',
  'bg-[#E5F5EC] text-[#1F7A4D]',
  'bg-[#FFF3D6] text-[#8A5A00]',
];

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function hashIndex(text: string, mod: number): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash % mod;
}

export function PersonAvatar({
  name,
  size = 'md',
  photoUrl,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  photoUrl?: string | null;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const palette = PERSON_PALETTES[hashIndex(name, PERSON_PALETTES.length)]!;
  const sizeClass =
    size === 'xl'
      ? 'h-20 w-20 text-[24px]'
      : size === 'lg'
        ? 'h-16 w-16 text-[20px]'
        : size === 'sm'
          ? 'h-8 w-8 text-[12px]'
          : 'h-10 w-10 text-[13px]';

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className={`shrink-0 rounded-full border border-[var(--color-border)] object-cover ${sizeClass}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${palette} ${sizeClass}`}
    >
      {getInitials(name)}
    </span>
  );
}

export function CompanyTile({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md';
}) {
  const palette = COMPANY_PALETTES[hashIndex(name, COMPANY_PALETTES.length)]!;
  const sizeClass = size === 'sm' ? 'h-9 w-9 text-[12px]' : 'h-11 w-11 text-[14px]';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] font-semibold ${palette} ${sizeClass}`}
    >
      {getInitials(name)}
    </span>
  );
}
