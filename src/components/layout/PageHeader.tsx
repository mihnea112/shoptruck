/** White title row shared by the public pages. */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: React.ReactNode }) {
  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="flex w-full flex-wrap items-baseline gap-x-3 px-4 py-4 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-700">{subtitle}</p>}
      </div>
    </div>
  );
}
