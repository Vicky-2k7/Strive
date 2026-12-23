import type { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line/70 bg-graphite p-4 ${className}`}>{children}</div>;
}

export function Btn({
  children, onClick, variant = 'primary', className = '', disabled, type = 'button', ariaLabel,
}: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'subtle';
  className?: string; disabled?: boolean; type?: 'button' | 'submit'; ariaLabel?: string;
}) {
  const styles: Record<string, string> = {
    primary: 'bg-lime text-ink font-bold active:bg-lime-dim',
    ghost: 'bg-transparent text-silver hover:text-bone',
    outline: 'border border-line bg-transparent text-bone active:bg-charcoal',
    subtle: 'bg-charcoal text-bone active:bg-graphite',
    danger: 'border border-error/60 text-error bg-transparent active:bg-error/10',
  };
  return (
    <button type={type} aria-label={ariaLabel} disabled={disabled} onClick={onClick}
      className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-40 ${styles[variant]} ${className}`}>
      {children}
    </button>
  );
}

export function Chip({ children, active, onClick, className = '' }: { children: ReactNode; active?: boolean; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'} ${className}`}>
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-steel">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-steel">{hint}</span>}
    </label>
  );
}

export const inputCls = 'w-full rounded-lg border border-line bg-carbon px-3 py-2.5 text-sm text-bone placeholder-steel focus:border-lime';

export function Ring({ value, max, label, sub, color = '#C8F04B', size = 72 }: { value: number; max: number; label: string; sub?: string; color?: string; size?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#222529" strokeWidth={6} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="tnum text-sm font-bold text-bone">{label}</span>
        </div>
      </div>
      {sub && <span className="text-[10px] text-steel">{sub}</span>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 className="font-display text-lg font-700 uppercase tracking-wide text-bone" style={{ fontWeight: 700 }}>{children}</h2>
      {action}
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title ?? 'Panel'}>
      <button className="absolute inset-0 bg-black/60" aria-label="Close panel" onClick={onClose} />
      <div className="relative max-h-[86vh] w-full overflow-y-auto rounded-t-2xl border-t border-line bg-graphite px-4 pb-8 pt-3 shadow-2xl md:max-w-lg">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        {title && <h2 className="mb-3 font-display text-xl font-bold uppercase tracking-wide text-bone">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-line/60 bg-carbon px-3 py-2.5">
      <p className="text-[10px] uppercase tracking-wide text-steel">{label}</p>
      <p className="tnum mt-0.5 text-lg font-bold text-bone">{value}</p>
      {sub && <p className="text-[10px] leading-snug text-steel">{sub}</p>}
    </div>
  );
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center">
      <p className="text-sm font-semibold text-silver">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-steel">{text}</p>
    </div>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' }) {
  const c = tone === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : tone === 'error' ? 'border-error/40 bg-error/10 text-error' : 'border-info/40 bg-info/10 text-silver';
  return <div className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${c}`}>{children}</div>;
}
