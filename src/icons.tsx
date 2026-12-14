type IconProps = { className?: string };

export function IconDesk({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="9" width="18" height="2.2" rx="1" fill="currentColor" />
      <rect x="3" y="14.2" width="11" height="2.2" rx="1" fill="currentColor" />
    </svg>
  );
}

export function IconInbox({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M4 13h4.2a2.2 2.2 0 0 0 2.1 1.6h3.4A2.2 2.2 0 0 0 15.8 13H20v5.2A1.8 1.8 0 0 1 18.2 20H5.8A1.8 1.8 0 0 1 4 18.2V13Z"
        fill="currentColor"
      />
      <path d="M4 13 6.2 5.6A1.8 1.8 0 0 1 7.9 4.4h8.2a1.8 1.8 0 0 1 1.7 1.2L20 13" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function IconToday({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconActivity({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="4" y="6" width="16" height="2" rx="1" fill="currentColor" />
      <rect x="4" y="11" width="12" height="2" rx="1" fill="currentColor" />
      <rect x="4" y="16" width="8" height="2" rx="1" fill="currentColor" />
    </svg>
  );
}
