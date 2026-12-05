export type IllustrationKind = 'calendar' | 'clipboard' | 'search' | 'inbox' | 'bookmark';

export function EmptyIllustrationSvg({ kind }: { kind: IllustrationKind }) {
  if (kind === 'calendar') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect
          x="8"
          y="14"
          width="48"
          height="42"
          rx="10"
          fill="#E7EFF9"
          stroke="#2457D6"
          strokeWidth="2"
        />
        <path d="M8 25H56" stroke="#2457D6" strokeWidth="2" />
        <path d="M21 9V17M43 9V17" stroke="#5B3FD0" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="18" y="32" width="10" height="8" rx="2" fill="#2457D6" fillOpacity="0.25" />
        <rect x="34" y="32" width="12" height="8" rx="2" fill="#5B3FD0" fillOpacity="0.3" />
        <rect x="18" y="44" width="16" height="5" rx="2" fill="#2457D6" fillOpacity="0.2" />
      </svg>
    );
  }
  if (kind === 'search') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="16" fill="#E7EFF9" stroke="#2457D6" strokeWidth="2.2" />
        <path d="M40 40L53 53" stroke="#5B3FD0" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M22 28H34M28 22V34"
          stroke="#2457D6"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (kind === 'bookmark') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M17 11C17 9.89543 17.8954 9 19 9H45C46.1046 9 47 9.89543 47 11V53L32 43L17 53V11Z"
          fill="#E7EFF9"
          stroke="#2457D6"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M25 23L30 28L39 19"
          stroke="#5B3FD0"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'inbox') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect
          x="10"
          y="16"
          width="44"
          height="36"
          rx="9"
          fill="#E7EFF9"
          stroke="#2457D6"
          strokeWidth="2"
        />
        <path
          d="M10 34H22L26 40H38L42 34H54"
          stroke="#5B3FD0"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect
        x="12"
        y="12"
        width="40"
        height="44"
        rx="10"
        fill="#EEE9FD"
        stroke="#5B3FD0"
        strokeWidth="2"
      />
      <rect x="23" y="7" width="18" height="9" rx="4" fill="#2457D6" />
      <path
        d="M21 28H43M21 37H37M21 46H32"
        stroke="#2457D6"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GreetingIllustration() {
  return (
    <svg
      width="72"
      height="56"
      viewBox="0 0 72 56"
      fill="none"
      aria-hidden="true"
      className="hidden sm:block shrink-0"
    >
      <rect
        x="6"
        y="8"
        width="60"
        height="40"
        rx="10"
        fill="#FFFFFF"
        stroke="#2457D6"
        strokeWidth="1.8"
      />
      <circle cx="15" cy="16" r="2.2" fill="#2457D6" />
      <circle cx="22" cy="16" r="2.2" fill="#5B3FD0" />
      <circle cx="29" cy="16" r="2.2" fill="#1F7A4D" />
      <rect x="13" y="23" width="24" height="6" rx="3" fill="#E7EFF9" />
      <rect x="13" y="33" width="18" height="6" rx="3" fill="#EEE9FD" />
      <circle cx="51" cy="31" r="9" fill="#E5F5EC" stroke="#1F7A4D" strokeWidth="1.8" />
      <path
        d="M47 31L50 34L55.5 28.5"
        stroke="#1F7A4D"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LaptopChecklistIllustration() {
  return (
    <svg
      width="208"
      height="136"
      viewBox="0 0 208 136"
      fill="none"
      aria-hidden="true"
      className="hidden lg:block shrink-0"
    >
      <rect
        x="24"
        y="12"
        width="160"
        height="98"
        rx="12"
        fill="#0F1B3D"
        stroke="#E6EAF7"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      <rect x="34" y="22" width="140" height="78" rx="6" fill="#FFFFFF" />
      <rect x="44" y="31" width="52" height="8" rx="4" fill="#2457D6" />
      <rect x="44" y="45" width="76" height="5" rx="2.5" fill="#E1E6F2" />

      <circle cx="52" cy="61" r="6" fill="#E5F5EC" />
      <path
        d="M49 61L51.3 63.3L55.5 59"
        stroke="#1F7A4D"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="64" y="58.5" width="66" height="5" rx="2.5" fill="#111A33" fillOpacity="0.2" />

      <circle cx="52" cy="76" r="6" fill="#E7EFF9" />
      <path
        d="M49 76L51.3 78.3L55.5 74"
        stroke="#2457D6"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="64" y="73.5" width="54" height="5" rx="2.5" fill="#111A33" fillOpacity="0.16" />

      <circle cx="52" cy="91" r="6" fill="#EEE9FD" />
      <path
        d="M49 91L51.3 93.3L55.5 89"
        stroke="#5B3FD0"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="64" y="88.5" width="44" height="5" rx="2.5" fill="#111A33" fillOpacity="0.14" />

      <rect x="142" y="34" width="22" height="22" rx="6" fill="#E7EFF9" stroke="#2457D6" strokeWidth="1.5" />
      <path d="M148 48V42M153 48V39M158 48V44" stroke="#2457D6" strokeWidth="2" strokeLinecap="round" />

      <path
        d="M10 112H198L190 124H18L10 112Z"
        fill="#E6EAF7"
        stroke="#A9B4D6"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="86" y="115" width="36" height="4" rx="2" fill="#54607F" fillOpacity="0.45" />
    </svg>
  );
}

export function DashboardWelcomeIllustration() {
  return (
    <svg
      width="240"
      height="112"
      viewBox="0 0 240 112"
      fill="none"
      aria-hidden="true"
      className="hidden md:block shrink-0"
    >
      {/* City skyline backdrop */}
      <rect x="14" y="54" width="22" height="44" rx="3" fill="#DCE7FB" />
      <rect x="40" y="38" width="26" height="60" rx="3" fill="#E7EFF9" stroke="#C5D7F8" strokeWidth="1.2" />
      <rect x="46" y="46" width="5" height="6" rx="1" fill="#2457D6" fillOpacity="0.35" />
      <rect x="55" y="46" width="5" height="6" rx="1" fill="#2457D6" fillOpacity="0.35" />
      <rect x="46" y="57" width="5" height="6" rx="1" fill="#5B3FD0" fillOpacity="0.3" />
      <rect x="70" y="28" width="28" height="70" rx="4" fill="#EEE9FD" stroke="#D7CCF9" strokeWidth="1.2" />
      <rect x="77" y="37" width="5" height="6" rx="1" fill="#5B3FD0" fillOpacity="0.4" />
      <rect x="86" y="37" width="5" height="6" rx="1" fill="#2457D6" fillOpacity="0.35" />
      <rect x="164" y="44" width="24" height="54" rx="3" fill="#E7EFF9" />
      <rect x="192" y="58" width="20" height="40" rx="3" fill="#DCE7FB" />

      {/* Ground baseline */}
      <line x1="8" y1="98" x2="232" y2="98" stroke="#A9B4D6" strokeWidth="2" strokeLinecap="round" />

      {/* Workspace laptop centerpiece */}
      <rect x="92" y="50" width="76" height="44" rx="7" fill="#0F1B3D" stroke="#2457D6" strokeWidth="1.8" />
      <rect x="98" y="56" width="64" height="32" rx="3" fill="#FFFFFF" />
      <rect x="104" y="61" width="28" height="5" rx="2.5" fill="#2457D6" />
      <rect x="104" y="70" width="44" height="4" rx="2" fill="#E1E6F2" />
      <rect x="104" y="77" width="34" height="4" rx="2" fill="#EEE9FD" />
      <circle cx="152" cy="74" r="6" fill="#E5F5EC" stroke="#1F7A4D" strokeWidth="1.4" />
      <path d="M149.5 74L151.3 75.8L154.5 72.3" stroke="#1F7A4D" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M84 94H176L170 102H90L84 94Z" fill="#CBD5EE" stroke="#8F9EC2" strokeWidth="1.2" />

      {/* Launch rocket accent */}
      <g transform="translate(178 14) rotate(24)">
        <path
          d="M14 2C19 8 22 16 20 26H8C6 16 9 8 14 2Z"
          fill="#2457D6"
          stroke="#0F1B3D"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="14" r="3.2" fill="#FFFFFF" />
        <path d="M8 21L3 27L8 26Z" fill="#5B3FD0" />
        <path d="M20 21L25 27L20 26Z" fill="#5B3FD0" />
        <path d="M11 26L14 34L17 26Z" fill="#8A5A00" />
      </g>
    </svg>
  );
}
