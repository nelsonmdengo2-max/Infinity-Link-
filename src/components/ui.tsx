import Link from "next/link";
import { formatMoney, statusLabel } from "@/lib/constants";
import type { MoneyInput } from "@/lib/money";

// ---------- status badge ----------
const STATUS_STYLES: Record<string, string> = {
  // neutral/pending
  PENDING: "bg-amber-100 text-amber-800",
  PENDING_APPROVAL: "bg-amber-100 text-amber-800",
  PENDING_REVIEW: "bg-amber-100 text-amber-800",
  PENDING_PAYMENT: "bg-amber-100 text-amber-800",
  PAYMENT_PENDING: "bg-amber-100 text-amber-800",
  AWAITING_ASSIGNMENT: "bg-amber-100 text-amber-800",
  REQUESTED: "bg-amber-100 text-amber-800",
  REQUEST_RECEIVED: "bg-amber-100 text-amber-800",
  QUOTATION_SENT: "bg-amber-100 text-amber-800",
  SENT: "bg-amber-100 text-amber-800",
  UNDER_REVIEW: "bg-amber-100 text-amber-800",
  OPEN: "bg-amber-100 text-amber-800",
  // blue/in-flight
  PROCESSING: "bg-brand-100 text-brand-700",
  CONFIRMED: "bg-brand-100 text-brand-700",
  SCHEDULED: "bg-brand-100 text-brand-700",
  ASSIGNED: "bg-brand-100 text-brand-700",
  PICKED_UP: "bg-brand-100 text-brand-700",
  IN_TRANSIT: "bg-brand-100 text-brand-700",
  OUT_FOR_DELIVERY: "bg-brand-100 text-brand-700",
  APPROVED: "bg-brand-100 text-brand-700",
  ACCEPTED: "bg-brand-100 text-brand-700",
  PAID: "bg-brand-100 text-brand-700",
  IN_PROGRESS: "bg-brand-100 text-brand-700",
  SHIPPED: "bg-brand-100 text-brand-700",
  // green/done
  PUBLISHED: "bg-teal-100 text-teal-600",
  COMPLETED: "bg-teal-100 text-teal-600",
  CUSTOMER_CONFIRMED: "bg-teal-100 text-teal-600",
  DELIVERED: "bg-teal-100 text-teal-600",
  SETTLED: "bg-teal-100 text-teal-600",
  EARNED: "bg-teal-100 text-teal-600",
  ACTIVE: "bg-teal-100 text-teal-600",
  PAID_OUT: "bg-teal-100 text-teal-600",
  SUCCESS: "bg-teal-100 text-teal-600",
  // red/problem
  REJECTED: "bg-red-100 text-red-700",
  SUSPENDED: "bg-red-100 text-red-700",
  CANCELLED: "bg-red-100 text-red-700",
  FAILED: "bg-red-100 text-red-700",
  DISPUTED: "bg-red-100 text-red-700",
  DISPUTE: "bg-red-100 text-red-700",
  // grey
  DRAFT: "bg-slate-100 text-slate-600",
  ARCHIVED: "bg-slate-100 text-slate-600",
  OUT_OF_STOCK: "bg-slate-100 text-slate-600",
  CLOSED: "bg-slate-100 text-slate-600",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] ?? "bg-slate-100 text-slate-600";
  return <span className={`chip-il ${cls}`}>{statusLabel(status)}</span>;
}

// ---------- cards ----------
export function Stat({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: string; accent?: boolean }) {
  return (
    <div className={`card-il p-4 ${accent ? "bg-navy-900 text-white border-navy-900" : ""}`}>
      <div className={`text-xs font-medium uppercase tracking-wide ${accent ? "text-teal-400" : "text-slate-500"}`}>{label}</div>
      <div className="mt-1 text-xl font-bold truncate">{value}</div>
      {sub && <div className={`mt-0.5 text-xs ${accent ? "text-white/70" : "text-slate-500"}`}>{sub}</div>}
    </div>
  );
}

export function SectionTitle({ title, subtitle, href, linkLabel }: { title: string; subtitle?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-3">
      <div>
        <h2 className="text-lg md:text-xl font-bold text-navy-900">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="text-sm font-semibold text-brand-600 hover:text-brand-700 whitespace-nowrap">
          {linkLabel ?? "View all"} →
        </Link>
      )}
    </div>
  );
}

export function Stars({ value, size = "text-sm" }: { value: number; size?: string }) {
  const full = Math.round(value);
  return (
    <span className={`inline-flex items-center gap-0.5 ${size} text-amber-500`} aria-label={`${value.toFixed(1)} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i}>{i <= full ? "★" : "☆"}</span>)}
    </span>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="card-il p-10 text-center">
      <div className="text-4xl mb-2" aria-hidden>📦</div>
      <div className="font-semibold text-navy-900">{title}</div>
      {hint && <div className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">{hint}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Money({ amount, className }: { amount: MoneyInput; className?: string }) {
  return <span className={className}>{formatMoney(amount)}</span>;
}

// ---------- dashboard sidebar ----------
export function DashNav({ items, active, base }: { items: { href: string; label: string; badge?: number }[]; active: string; base: string }) {
  return (
    <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 lg:sticky lg:top-4">
      {items.map((it) => {
        const isActive = active === it.href;
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap ${
              isActive ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-brand-50 hover:text-navy-900"
            }`}
          >
            <span>{it.label}</span>
            {it.badge ? <span className="rounded-full bg-teal-500 px-1.5 text-[11px] font-bold text-navy-950">{it.badge}</span> : null}
          </Link>
        );
      })}
      <span className="hidden lg:block mt-2 border-t border-slate-200 pt-2 text-[11px] text-slate-400 px-3">{base}</span>
    </nav>
  );
}

export function DashShell({ nav, active, base, title, children }: { nav: React.ReactNode; active: string; base: string; title: string; children: React.ReactNode }) {
  return (
    <div className="container-il py-7 md:py-9">
      <div className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="relative isolate overflow-hidden bg-gradient-to-br from-[#0B1F3A] via-[#12365A] to-[#0F766E] px-6 py-7 text-white md:px-8">
          <div aria-hidden="true" className="absolute -right-12 -top-24 h-64 w-64 rounded-full border-[32px] border-white/5" />
          <div aria-hidden="true" className="absolute right-28 -bottom-24 h-44 w-44 rounded-full bg-teal-300/10 blur-2xl" />
          <div className="relative">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-teal-200">{base} workspace · INFINITY LINK</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Manage your activity, track progress and access your marketplace tools from one place.</p>
          </div>
        </div>
        <div className="bg-slate-50/90 px-3 py-3 md:px-5">{nav}</div>
      </div>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
