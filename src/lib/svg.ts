// Deterministic SVG placeholder image generator.
// All product/category/profile imagery in the app is generated locally as
// data:image/svg+xml;base64 URIs — no external image hosting is required.

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      case '"':
        return '&quot;';
      default:
        return c;
    }
  });
}

export function placeholderSvg(label: string, from: string, to: string, sub?: string): string {
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  const text = escapeXml(initials || 'IL');
  const subText = sub ? escapeXml(sub) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="640" height="480" fill="url(#g)"/>
  <circle cx="540" cy="80" r="140" fill="#ffffff" opacity="0.08"/>
  <circle cx="90" cy="420" r="170" fill="#ffffff" opacity="0.08"/>
  <text x="320" y="245" font-family="Arial, Helvetica, sans-serif" font-size="120" font-weight="700" fill="#ffffff" text-anchor="middle" opacity="0.95">${text}</text>
  ${subText ? `<text x="320" y="330" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="600" fill="#ffffff" text-anchor="middle" opacity="0.9">${subText}</text>` : ''}
</svg>`;
}

export function svgDataUri(label: string, from: string, to: string, sub?: string): string {
  const svg = placeholderSvg(label, from, to, sub);
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export function avatarDataUri(name: string, from = '#0B1F3A', to = '#14B8A6'): string {
  return svgDataUri(name, from, to);
}
