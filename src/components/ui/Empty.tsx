export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-4 py-8 text-center">
      <p className="font-hand text-2xl leading-tight font-bold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-xs text-sm opacity-85">{children}</p>}
    </div>
  );
}
