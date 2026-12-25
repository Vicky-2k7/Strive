import { Btn, Empty, Icon } from '../components/ui';
import { markNotificationsRead, useApp } from '../lib/store';

export default function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const s = useApp();
  const list = s.notifications;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Notifications">
      <button className="absolute inset-0 bg-black/60" aria-label="Close notifications" onClick={onClose} />
      <div className="rise relative flex h-full w-full max-w-md flex-col border-l border-line bg-carbon">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide">Notifications</h2>
          <div className="flex items-center gap-1">
            <Btn variant="ghost" className="px-2 py-1.5 text-xs" onClick={() => void markNotificationsRead()}>Mark all read</Btn>
            <button aria-label="Close notifications" onClick={onClose} className="rounded-lg p-2 text-steel hover:text-bone"><Icon name="x" size={18} /></button>
          </div>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {list.length === 0 && <Empty title="No notifications yet" text="Personal records, friend requests and challenge updates will appear here." />}
          {list.map((n) => (
            <div key={n.id} className={`rounded-xl border p-3 ${n.readAt ? 'border-line/60 bg-graphite' : 'border-lime/40 bg-lime/5'}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-bone">{n.title}</p>
                {!n.readAt && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-lime" />}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-silver">{n.body}</p>
              <p className="mt-1 text-[10px] text-steel">{new Date(n.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
