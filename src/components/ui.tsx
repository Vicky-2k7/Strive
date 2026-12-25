import type { ReactNode } from 'react';

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return <div onClick={onClick} className={`rounded-2xl border border-line/70 bg-graphite p-4 ${className}`}>{children}</div>;
}
export function Btn({
  children, onClick, variant = 'primary', className = '', disabled, type = 'button', ariaLabel,
}: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'subtle';
  className?: string; disabled?: boolean; type?: 'button' | 'submit'; ariaLabel?: string;
}) {
  const styles: Record<string, string> = {
    primary: 'bg-lime text-ink font-bold hover:bg-lime-dim active:bg-lime-dim',
    ghost: 'bg-transparent text-silver hover:text-bone',
    outline: 'border border-line bg-transparent text-bone hover:bg-charcoal active:bg-charcoal',
    subtle: 'bg-charcoal text-bone hover:bg-charcoal/80 active:bg-graphite',
    danger: 'border border-error/60 text-error bg-transparent hover:bg-error/10 active:bg-error/10',
  };
  return (
    <button type={type} aria-label={ariaLabel} disabled={disabled} onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-40 ${styles[variant]} ${className}`}>
      {children}
    </button>
  );
}
export function Chip({ children, active, onClick, className = '' }: { children: ReactNode; active?: boolean; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver hover:text-bone'} ${className}`}>
      {children}
    </button>
  );
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-steel">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-steel">{hint}</span>}
    </label>
  );
}
export const inputCls = 'w-full rounded-xl border border-line bg-carbon px-3 py-2.5 text-sm text-bone placeholder-steel focus:border-accent';
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h2 className="font-display text-lg font-bold uppercase tracking-wide text-bone">{children}</h2>
      {action}
    </div>
  );
}
export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime">STRIVE</p>
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-bone">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-silver">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title ?? 'Panel'}>
      <button className="absolute inset-0 bg-black/60" aria-label="Close panel" onClick={onClose} />
      <div className="rise relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-graphite px-4 pb-8 pt-3 shadow-2xl md:max-w-lg md:rounded-3xl md:border">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line md:hidden" />
        {title && <h2 className="mb-3 font-display text-xl font-bold uppercase tracking-wide text-bone">{title}</h2>}
        {children}
      </div>
    </div>
  );
}
export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'warn' | 'bad' }) {
  const c = tone === 'good' ? 'text-success' : tone === 'warn' ? 'text-warn' : tone === 'bad' ? 'text-error' : 'text-bone';
  return (
    <div className="rounded-xl border border-line/60 bg-carbon px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-steel">{label}</p>
      <p className={`tnum mt-0.5 text-xl font-bold ${c}`}>{value}</p>
      {sub && <p className="text-[11px] leading-snug text-steel">{sub}</p>}
    </div>
  );
}
export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-4 py-7 text-center">
      <p className="text-sm font-semibold text-silver">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-steel">{text}</p>
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}
export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' | 'success' }) {
  const c = tone === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : tone === 'error' ? 'border-error/40 bg-error/10 text-error' : tone === 'success' ? 'border-success/40 bg-success/10 text-success' : 'border-info/40 bg-info/10 text-silver';
  return <div className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${c}`}>{children}</div>;
}
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'pro' }) {
  const c = tone === 'good' ? 'bg-success/15 text-success' : tone === 'warn' ? 'bg-warn/15 text-warn' : tone === 'bad' ? 'bg-error/15 text-error' : tone === 'pro' ? 'bg-lime/15 text-lime' : 'bg-charcoal text-silver';
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${c}`}>{children}</span>;
}
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-lime' : 'bg-charcoal border border-line'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-ink transition-transform ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  );
}
export function Tabs<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {items.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} aria-pressed={value === t.id}
          className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${value === t.id ? 'bg-lime text-ink' : 'bg-carbon text-silver hover:text-bone border border-line/60'}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
export function Ring({ value, max, label, sub, color = '#C6F24E', size = 80 }: { value: number; max: number; label: string; sub?: string; color?: string; size?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = size / 2 - 6; const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--charcoal))" strokeWidth={6} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center"><span className="tnum text-sm font-bold text-bone">{label}</span></div>
      </div>
      {sub && <span className="text-[10px] text-steel">{sub}</span>}
    </div>
  );
}
export function ProgressBar({ value, max, color = '#C6F24E', className = '' }: { value: number; max: number; color?: string; className?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return <div className={`h-2 w-full overflow-hidden rounded-full bg-charcoal ${className}`}><div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} /></div>;
}

// ---------------------------------------------------------------------------
// Charts (responsive SVG, theme aware through CSS variables)
// ---------------------------------------------------------------------------
export interface ChartPoint { label: string; value: number | null; hint?: string }
export function LineChart({ points, height = 150, color = '#8BC34A', unit = '', yMin, yMax, ariaLabel }: { points: ChartPoint[]; height?: number; color?: string; unit?: string; yMin?: number; yMax?: number; ariaLabel?: string }) {
  const W = 320; const H = height; const padL = 34; const padR = 8; const padT = 10; const padB = 20;
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null && Number.isFinite(v));
  if (points.length === 0 || vals.length === 0) return <div className="flex h-[120px] items-center justify-center rounded-xl border border-dashed border-line text-xs text-steel">No data yet</div>;
  const lo = yMin ?? Math.min(...vals); const hi = yMax ?? Math.max(...vals);
  const span = hi - lo || 1;
  const x = (i: number) => padL + (points.length === 1 ? (W - padL - padR) / 2 : (i / (points.length - 1)) * (W - padL - padR));
  const y = (v: number) => padT + (1 - (v - lo) / span) * (H - padT - padB);
  let d = ''; let pen = false; const dots: { cx: number; cy: number; label: string }[] = [];
  points.forEach((p, i) => {
    if (p.value === null) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `; pen = true;
    dots.push({ cx: x(i), cy: y(p.value), label: p.label });
  });
  const ticks = [lo, lo + span / 2, hi];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel ?? 'Line chart'} style={{ maxHeight: H + 20 }}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="rgb(var(--line))" strokeWidth="0.6" strokeDasharray="3 3" />
          <text x={padL - 4} y={y(t) + 3} textAnchor="end" fontSize="8" fill="rgb(var(--steel))">{Math.round(t * 10) / 10}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {dots.map((dt, i) => <circle key={i} cx={dt.cx} cy={dt.cy} r={points.length > 20 ? 1.5 : 2.4} fill={color}><title>{`${dt.label}: ${unit}`}</title></circle>)}
      {points.map((p, i) => ((i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)) ? (
        <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'} fontSize="8" fill="rgb(var(--steel))">{p.label}</text>
      ) : null))}
    </svg>
  );
}
export function BarChart({ items, height = 140, unit = '', ariaLabel }: { items: { label: string; value: number; color?: string }[]; height?: number; unit?: string; ariaLabel?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className="text-xs text-steel">No data yet.</p>;
  return (
    <div className="flex items-end gap-1.5" style={{ height }} role="img" aria-label={ariaLabel ?? 'Bar chart'}>
      {items.map((it, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${it.label}: ${it.value} ${unit}`}>
          {items.length <= 10 && it.value > 0 && <span className="tnum text-[9px] text-steel">{Math.round(it.value)}</span>}
          <div className="w-full max-w-[42px] rounded-t-md" style={{ height: `${Math.max(it.value > 0 ? 4 : 1, (it.value / max) * (height - 36))}px`, background: it.color ?? '#8BC34A', opacity: it.value === 0 ? 0.25 : 1 }} />
          <span className="w-full truncate text-center text-[9px] text-steel">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------
export type IconName = 'home' | 'train' | 'anatomy' | 'progress' | 'social' | 'nutrition' | 'recovery' | 'academy' | 'coach' | 'reports' | 'strength' | 'profile' | 'bell' | 'sun' | 'moon' | 'plus' | 'check' | 'x' | 'search' | 'share' | 'play' | 'clock' | 'flame' | 'trophy' | 'lock' | 'right' | 'menu' | 'logout' | 'scale' | 'camera' | 'trash' | 'info';
export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {name === 'home' && <g {...p}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></g>}
      {name === 'train' && <g {...p}><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></g>}
      {name === 'anatomy' && <g {...p}><circle cx="12" cy="5" r="2.2" /><path d="M9 9h6l2 4-2 1v6h-2v-4h-2v4H9v-6l-2-1z" /></g>}
      {name === 'progress' && <g {...p}><path d="M4 19V5M4 19h16" /><path d="M7 15l4-5 3 3 5-7" /></g>}
      {name === 'social' && <g {...p}><circle cx="9" cy="8" r="3" /><path d="M3 20c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.5c2.4.2 4.2 1.8 4.8 4.5" /></g>}
      {name === 'nutrition' && <g {...p}><path d="M12 8c-3-3-8-2-8 3 0 4 4 9 7 9 1 0 1.5-.5 2-.5s1 .5 2 .5c3 0 7-5 7-9 0-5-5-6-8-3" /><path d="M12 8c0-2 1-4 3-5" /></g>}
      {name === 'recovery' && <g {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></g>}
      {name === 'academy' && <g {...p}><path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z" /><path d="M12 6v13.5" /></g>}
      {name === 'coach' && <g {...p}><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></g>}
      {name === 'reports' && <g {...p}><path d="M6 3h9l3 3v15H6z" /><path d="M9 11h6M9 15h6M9 7h3" /></g>}
      {name === 'strength' && <g {...p}><path d="M4 17l5-6 4 3 7-8" /><path d="M15 6h5v5" /></g>}
      {name === 'profile' && <g {...p}><circle cx="12" cy="8" r="3.2" /><path d="M5 20c1-4 4-6 7-6s6 2 7 6" /></g>}
      {name === 'bell' && <g {...p}><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></g>}
      {name === 'sun' && <g {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></g>}
      {name === 'moon' && <g {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></g>}
      {name === 'plus' && <g {...p}><path d="M12 5v14M5 12h14" /></g>}
      {name === 'check' && <g {...p}><path d="M5 12.5l4.5 4.5L19 7" /></g>}
      {name === 'x' && <g {...p}><path d="M6 6l12 12M18 6L6 18" /></g>}
      {name === 'search' && <g {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></g>}
      {name === 'share' && <g {...p}><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8" /></g>}
      {name === 'play' && <g {...p}><path d="M8 5l11 7-11 7z" /></g>}
      {name === 'clock' && <g {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></g>}
      {name === 'flame' && <g {...p}><path d="M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-2 1-3.5 2.5-4.5.3 2 1.3 3 2.5 3.5C11 10 10.5 6 12 3z" /></g>}
      {name === 'trophy' && <g {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z" /></g>}
      {name === 'lock' && <g {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></g>}
      {name === 'right' && <g {...p}><path d="M9 5l7 7-7 7" /></g>}
      {name === 'menu' && <g {...p}><path d="M4 7h16M4 12h16M4 17h16" /></g>}
      {name === 'logout' && <g {...p}><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></g>}
      {name === 'scale' && <g {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 10a6 6 0 0 1 8 0M12 10l2-2" /></g>}
      {name === 'camera' && <g {...p}><path d="M4 8h3l2-2h6l2 2h3v12H4z" /><circle cx="12" cy="14" r="3.2" /></g>}
      {name === 'trash' && <g {...p}><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" /></g>}
      {name === 'info' && <g {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></g>}
    </svg>
  );
}
