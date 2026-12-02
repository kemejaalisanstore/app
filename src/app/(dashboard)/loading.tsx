export default function DashboardLoading() {
  return (
    <div
      className="space-y-8"
      aria-busy="true"
      aria-label="Memuat ringkasan operasional"
    >
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-slate-200/80 animate-pulse" />
          <div className="h-4 w-80 max-w-full rounded-md bg-slate-200/60 animate-pulse" />
        </div>
        <div className="flex gap-2.5">
          <div className="h-11 w-32 rounded-lg bg-slate-200/80 animate-pulse" />
          <div className="h-11 w-32 rounded-lg bg-slate-200/60 animate-pulse" />
        </div>
      </div>

      {/* KPI Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-28 rounded bg-slate-200/70 animate-pulse" />
              <div className="h-9 w-9 rounded-lg bg-slate-100 animate-pulse" />
            </div>
            <div className="space-y-2">
              <div className="h-7 w-36 rounded bg-slate-200/80 animate-pulse" />
              <div className="h-3.5 w-24 rounded bg-slate-100 animate-pulse" />
            </div>
          </div>
        ))}
      </div>

      {/* Panels Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[0, 1].map((panel) => (
          <div
            key={panel}
            className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="space-y-1.5">
                <div className="h-4 w-32 rounded bg-slate-200/80 animate-pulse" />
                <div className="h-3.5 w-48 rounded bg-slate-100 animate-pulse" />
              </div>
              <div className="h-8 w-20 rounded-md bg-slate-100 animate-pulse" />
            </div>
            <div className="p-5 space-y-3">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-14 rounded-lg bg-slate-100/80 animate-pulse"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
