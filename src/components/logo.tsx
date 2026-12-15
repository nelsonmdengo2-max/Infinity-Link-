export function Logo({ height = 40, className = '' }: { height?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.jpg"
      alt="INFINITY LINK - Online Marketing and Professional Services"
      width={480}
      height={160}
      style={{ height, width: 'auto', mixBlendMode: 'multiply', objectFit: 'contain' }}
      className={className}
    />
  );
}

export function LogoWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center">
      <Logo height={compact ? 52 : 60} />
      <span className="sr-only">INFINITY LINK</span>
    </span>
  );
}
