import { DashSidebar, type SidebarItem } from '@/components/dashboard/sidebar';

export function DashShell({
  items,
  basePath,
  title,
  subtitle,
  children,
}: {
  items: SidebarItem[];
  basePath: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="lg:grid lg:gap-8 lg:grid-cols-[240px_1fr]">
        <DashSidebar items={items} basePath={basePath} title={title} subtitle={subtitle} />
        <div className="min-w-0 mt-4 lg:mt-0">{children}</div>
      </div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'navy' | 'green' | 'red';
}) {
  const tones: Record<string, string> = {
    default: 'border-slate-200 bg-white',
    accent: 'border-accent/30 bg-accent/10',
    navy: 'border-slate-800 bg-navy text-white',
    green: 'border-emerald-200 bg-emerald-50',
    red: 'border-rose-200 bg-rose-50',
  };
  const valueTones: Record<string, string> = {
    default: 'text-navy',
    accent: 'text-accent-dark',
    navy: 'text-white',
    green: 'text-emerald-700',
    red: 'text-rose-700',
  };
  return (
    <div className={`rounded-xl border p-5 shadow-sm ${tones[tone]}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${tone === 'navy' ? 'text-slate-300' : 'text-slate-500'}`}>{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${valueTones[tone]}`}>{value}</p>
      {hint && <p className={`mt-1 text-xs ${tone === 'navy' ? 'text-slate-300' : 'text-slate-500'}`}>{hint}</p>}
    </div>
  );
}

export type TimelineEntry = { status: string; note?: string | null; createdAt: Date | string };

export function StatusTimeline({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-slate-500">No history yet.</p>;
  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
      {entries.map((entry, i) => (
        <li key={i} className="relative">
          <span
            className={`absolute -left-[26.5px] top-1 h-3 w-3 rounded-full border-2 border-white ${
              i === 0 ? 'bg-accent' : 'bg-slate-300'
            }`}
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-slate-800">{entry.status.replaceAll('_', ' ')}</p>
          {entry.note && <p className="mt-0.5 text-xs text-slate-500">{entry.note}</p>}
          <p className="mt-0.5 text-xs text-slate-400">
            {new Date(entry.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-1.5 sm:flex-row sm:items-baseline sm:gap-3">
      <dt className="w-44 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="min-w-0 text-sm text-slate-800">{children}</dd>
    </div>
  );
}
