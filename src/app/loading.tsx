export default function Loading() {
  return (
    <div className="container-il py-8 animate-pulse" role="status" aria-label="Loading page">
      <div className="mb-6 h-7 w-56 rounded-lg bg-slate-200" />
      <div className="mb-5 h-4 max-w-md rounded bg-slate-100" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 h-4 w-2/5 rounded bg-slate-200" />
            <div className="mb-3 h-8 w-3/5 rounded bg-slate-100" />
            <div className="h-3 w-4/5 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
