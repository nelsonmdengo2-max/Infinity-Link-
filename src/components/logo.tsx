export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="INFINITY LINK logo">
      <rect width="48" height="48" rx="12" fill="#0B1F3A" />
      <path
        d="M14 24c0-4.4 3.2-6.4 5.9-4.6 1.7 1.1 2.7 2.8 4.1 4.6 1.4 1.8 2.4 3.5 4.1 4.6 2.7 1.8 5.9-.2 5.9-4.6s-3.2-6.4-5.9-4.6c-1.7 1.1-2.7 2.8-4.1 4.6-1.4 1.8-2.4 3.5-4.1 4.6-2.7 1.8-5.9-.2-5.9-4.6Z"
        fill="none"
        stroke="#14B8A6"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="2.1" fill="#14B8A6" />
    </svg>
  );
}

export function LogoWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logo size={compact ? 30 : 36} />
      <span className="leading-tight">
        <span className="block text-sm font-bold tracking-wide text-navy">INFINITY LINK</span>
        {!compact && (
          <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-500">Shop - Install - Build</span>
        )}
      </span>
    </span>
  );
}
