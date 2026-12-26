import { Component, type ReactNode, useEffect, useState } from 'react';
import { init, isPro, hasFeature, signOut, toast, useApp, applyTheme, refreshBootstrap, flushQueue, saveSettings } from './lib/store';
import { Icon, type IconName } from './components/ui';
import AuthScreen from './screens/AuthScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import HomeScreen from './screens/HomeScreen';
import TrainScreen from './screens/TrainScreen';
import LiveWorkoutScreen from './screens/LiveWorkoutScreen';
import AnatomyScreen from './screens/AnatomyScreen';
import ExerciseLibraryScreen from './screens/ExerciseLibraryScreen';
import ExerciseDetailScreen from './screens/ExerciseDetailScreen';
import ProgressScreen from './screens/ProgressScreen';
import StrengthScreen from './screens/StrengthScreen';
import PhysiqueScreen from './screens/PhysiqueScreen';
import MuscleIntelScreen from './screens/MuscleIntelScreen';
import ReportsScreen from './screens/ReportsScreen';
import CoachScreen from './screens/CoachScreen';
import NutritionScreen from './screens/NutritionScreen';
import RecoveryScreen from './screens/RecoveryScreen';
import GymBroScreen from './screens/GymBroScreen';
import AcademyScreen from './screens/AcademyScreen';
import ProfileScreen from './screens/ProfileScreen';
import SubscriptionScreen from './screens/SubscriptionScreen';
import NotificationsPanel from './screens/NotificationsPanel';
import AdminScreen from './screens/AdminScreen';
import PublicSiteScreen from './screens/PublicSiteScreen';

export type Go = (path: string) => void;

const PUBLIC_ROOTS = ['welcome', 'privacy', 'terms', 'support', 'download'];

function useHash(): [string, Go] {
  const read = () => (window.location.hash || '#/home').replace(/^#\/?/, '') || 'home';
  const [path, setPath] = useState(read);
  useEffect(() => {
    const on = () => { setPath(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go: Go = (p) => {
    const next = `#/${p.replace(/^#?\/?/, '')}`;
    if (window.location.hash === next) setPath(read()); else window.location.hash = next;
  };
  return [path, go];
}

const BOTTOM: { path: string; label: string; icon: IconName; match: string[] }[] = [
  { path: 'home', label: 'Home', icon: 'home', match: ['home'] },
  { path: 'anatomy', label: 'Anatomy', icon: 'anatomy', match: ['anatomy'] },
  { path: 'train', label: 'Workout', icon: 'train', match: ['train', 'workout', 'exercises', 'exercise'] },
  { path: 'progress', label: 'Progress', icon: 'progress', match: ['progress', 'strength', 'physique', 'reports', 'muscle-intel', 'recovery', 'nutrition'] },
  { path: 'profile', label: 'Profile', icon: 'profile', match: ['profile'] },
];

const SIDE: { section: string; items: { path: string; label: string; icon: IconName; pro?: boolean; feature?: string }[] }[] = [
  { section: 'Daily', items: [
    { path: 'home', label: 'Dashboard', icon: 'home' },
    { path: 'coach', label: 'Adaptive Coach', icon: 'coach', pro: true, feature: 'adaptive_coach' },
    { path: 'notifications', label: 'Notifications', icon: 'bell' },
  ] },
  { section: 'Understand', items: [
    { path: 'anatomy', label: '3D Anatomy & Heatmap', icon: 'anatomy' },
    { path: 'exercises', label: 'Exercise Library', icon: 'academy' },
    { path: 'academy', label: 'Fitness Academy', icon: 'academy' },
  ] },
  { section: 'Train', items: [
    { path: 'train', label: 'Workout Planner', icon: 'train' },
    { path: 'workout', label: 'Live Workout', icon: 'play' },
    { path: 'reports', label: 'Weekly & Monthly', icon: 'reports', pro: true, feature: 'advanced_reports' },
    { path: 'muscle-intel', label: 'Muscle Intelligence', icon: 'strength', pro: true, feature: 'muscle_intel' },
  ] },
  { section: 'Track', items: [
    { path: 'progress', label: 'Progress Hub', icon: 'progress' },
    { path: 'strength', label: 'Strength & Lifts', icon: 'strength' },
    { path: 'physique', label: 'Body & Physique', icon: 'scale' },
    { path: 'nutrition', label: 'Nutrition & Budget', icon: 'nutrition', pro: true, feature: 'meal_planner' },
    { path: 'recovery', label: 'Recovery Centre', icon: 'recovery', pro: true, feature: 'recovery_trends' },
  ] },
  { section: 'Compete', items: [
    { path: 'gymbro', label: 'Gym Bro', icon: 'social' },
    { path: 'challenges', label: 'Challenges', icon: 'trophy' },
  ] },
  { section: 'Account', items: [
    { path: 'profile', label: 'Profile & Settings', icon: 'profile' },
    { path: 'subscription', label: 'STRIVE Pro', icon: 'lock' },
  ] },
];

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="p-6">
          <h1 className="font-display text-2xl font-bold uppercase text-bone">This screen hit an error</h1>
          <p className="mt-2 text-sm text-silver">{this.state.error.message}</p>
          <button className="mt-4 rounded-xl bg-lime px-4 py-2 text-sm font-bold text-ink" onClick={() => { this.setState({ error: null }); window.location.reload(); }}>Reload STRIVE</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const s = useApp();
  const [path, go] = useHash();
  const [sideOpen, setSideOpen] = useState(false);
  const [splash, setSplash] = useState(true);

  useEffect(() => { void init(); }, []);
  useEffect(() => { const t = setTimeout(() => setSplash(false), 500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (s.settings?.theme) applyTheme(s.settings.theme);
  }, [s.settings?.theme]);
  useEffect(() => {
    // Restore any cached theme before data loads.
    try { const raw = localStorage.getItem('strive-cache-v2'); if (raw) { const t = JSON.parse(raw)?.settings?.theme; if (t) applyTheme(t); } } catch { /* ignore */ }
  }, []);

  const publicRoot = path.split('/')[0];
  if (PUBLIC_ROOTS.includes(publicRoot)) {
    return <PublicSiteScreen page={publicRoot as 'welcome' | 'privacy' | 'terms' | 'support' | 'download'} />;
  }

  if (splash || s.phase === 'loading') {
    return (
      <div className="flex min-h-full flex-col items-center justify-center bg-ink px-6">
        <img src="/strive-logo.webp" alt="STRIVE — No More Excuses." className="w-64 max-w-full rounded-2xl" />
        <p className="mt-4 font-display text-xs font-semibold uppercase tracking-[0.35em] text-steel">No More Excuses.</p>
        <div className="mt-5 h-1 w-32 overflow-hidden rounded-full bg-graphite"><div className="h-full w-1/2 animate-pulse rounded-full bg-lime" /></div>
      </div>
    );
  }
  if (s.phase === 'auth' || !s.user) return <div className="min-h-full bg-ink"><AuthScreen /></div>;
  if (!s.profile?.onboarded && path !== 'onboarding') {
    return <div className="min-h-full bg-ink"><OnboardingScreen go={go} /></div>;
  }

  const root = publicRoot;
  const exerciseId = root === 'exercise' ? decodeURIComponent(path.split('/')[1] ?? '') : null;
  const challengeId = root === 'challenge' ? decodeURIComponent(path.split('/')[1] ?? '') : null;
  const unread = s.notifications.filter((n) => !n.readAt).length;

  let content: ReactNode;
  if (root === 'onboarding') content = <OnboardingScreen go={go} />;
  else if (root === 'workout') content = <LiveWorkoutScreen go={go} />;
  else if (exerciseId) content = <ExerciseDetailScreen id={exerciseId} go={go} />;
  else if (root === 'home') content = <HomeScreen go={go} />;
  else if (root === 'train') content = <TrainScreen go={go} />;
  else if (root === 'anatomy') content = <AnatomyScreen go={go} />;
  else if (root === 'exercises') content = <ExerciseLibraryScreen go={go} />;
  else if (root === 'progress') content = <ProgressScreen go={go} />;
  else if (root === 'strength') content = <StrengthScreen go={go} />;
  else if (root === 'physique') content = <PhysiqueScreen go={go} />;
  else if (root === 'muscle-intel') content = <MuscleIntelScreen go={go} />;
  else if (root === 'reports') content = <ReportsScreen go={go} />;
  else if (root === 'coach') content = <CoachScreen go={go} />;
  else if (root === 'nutrition') content = <NutritionScreen go={go} />;
  else if (root === 'recovery') content = <RecoveryScreen go={go} />;
  else if (root === 'gymbro' || root === 'challenges' || challengeId) content = <GymBroScreen go={go} challengeId={challengeId} initialTab={root === 'challenges' ? 'challenges' : 'friends'} />;
  else if (root === 'academy') content = <AcademyScreen go={go} />;
  else if (root === 'profile') content = <ProfileScreen go={go} />;
  else if (root === 'subscription') content = <SubscriptionScreen go={go} />;
  else if (root === 'admin') content = <AdminScreen go={go} />;
  else content = <HomeScreen go={go} />;

  return (
    <div className="min-h-full bg-ink text-bone">
      {/* Desktop sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line/70 bg-carbon lg:flex`}>
        <button onClick={() => go('home')} className="flex items-center gap-2 px-5 py-5 text-left">
          <img src="/strive-logo.webp" alt="" className="h-9 w-9 rounded-lg object-cover" />
          <div>
            <p className="font-display text-2xl font-extrabold leading-none tracking-wide text-bone">STRIVE</p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-lime">No More Excuses.</p>
          </div>
        </button>
        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
          {SIDE.map((grp) => (
            <div key={grp.section} className="mb-3">
              <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-steel">{grp.section}</p>
              {grp.items.map((it) => {
                const active = root === it.path || (it.path === 'gymbro' && (root === 'challenges' || !!challengeId)) || (it.path === 'exercises' && !!exerciseId);
                return (
                  <button key={it.path} onClick={() => go(it.path)} aria-current={active ? 'page' : undefined}
                    className={`mb-0.5 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${active ? 'bg-lime/15 text-lime' : 'text-silver hover:bg-charcoal hover:text-bone'}`}>
                    <Icon name={it.icon} size={17} />
                    <span className="flex-1">{it.label}</span>
                    {it.pro && !hasFeature(it.feature ?? '') && <span className="text-[9px] font-bold text-steel">PRO</span>}
                  </button>
                );
              })}
            </div>
          ))}
          {s.user.isOwner && (
            <div className="mb-3">
              <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-steel">Owner</p>
              <button onClick={() => go('admin')} aria-current={root === 'admin' ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${root === 'admin' ? 'bg-lime/15 text-lime' : 'text-silver hover:bg-charcoal hover:text-bone'}`}>
                <Icon name="lock" size={17} /><span className="flex-1">Owner Admin</span>
              </button>
            </div>
          )}
        </nav>
        <div className="border-t border-line/70 p-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-lime text-xs font-bold text-ink">{(s.user.name || s.user.username).slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-bone">{s.user.name || s.user.username}</p>
              <p className="truncate text-[10px] text-steel">@{s.user.username}{isPro() ? ' · Pro' : ''}</p>
            </div>
            <button aria-label="Sign out" title="Sign out" onClick={() => void signOut()} className="rounded-lg p-1.5 text-steel hover:bg-charcoal hover:text-bone"><Icon name="logout" size={16} /></button>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {sideOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/60" aria-label="Close menu" onClick={() => setSideOpen(false)} />
          <div className="rise absolute inset-y-0 left-0 w-72 overflow-y-auto border-r border-line bg-carbon p-4">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-2xl font-extrabold tracking-wide">STRIVE</p>
              <button aria-label="Close menu" onClick={() => setSideOpen(false)} className="rounded-lg p-1.5 text-steel"><Icon name="x" size={18} /></button>
            </div>
            {SIDE.map((grp) => (
              <div key={grp.section} className="mb-3">
                <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-steel">{grp.section}</p>
                {grp.items.map((it) => (
                  <button key={it.path} onClick={() => { go(it.path); setSideOpen(false); }}
                    className={`mb-0.5 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-sm ${root === it.path ? 'bg-lime/15 text-lime' : 'text-silver'}`}>
                    <Icon name={it.icon} size={18} /><span className="flex-1">{it.label}</span>{it.pro && !hasFeature(it.feature ?? '') && <span className="text-[9px] font-bold text-steel">PRO</span>}
                  </button>
                ))}
              </div>
            ))}
            {s.user.isOwner && (
              <button onClick={() => { go('admin'); setSideOpen(false); }} className={`mb-0.5 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-sm ${root === 'admin' ? 'bg-lime/15 text-lime' : 'text-silver'}`}>
                <Icon name="lock" size={18} /><span className="flex-1">Owner Admin</span>
              </button>
            )}
            <button onClick={() => void signOut()} className="mt-2 flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-sm text-silver"><Icon name="logout" size={18} /> Sign out</button>
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line/60 bg-ink/90 px-3 py-2.5 backdrop-blur safe-top lg:px-8">
          <button className="rounded-lg p-1.5 text-silver lg:hidden" aria-label="Open menu" onClick={() => setSideOpen(true)}><Icon name="menu" size={20} /></button>
          <button onClick={() => go('home')} className="flex items-center gap-1.5 lg:hidden" aria-label="STRIVE home">
            <span className="font-display text-xl font-extrabold tracking-wide">STRIVE</span>
          </button>
          <div className="hidden flex-1 lg:block" />
          <div className="flex flex-1 items-center justify-end gap-1.5 lg:flex-none">
            {s.offlineCount > 0 && (
              <button onClick={() => { void flushQueue().then((ok) => { if (!ok) toast('Still offline. Workouts are safe on this device.'); }); }}
                className="rounded-full border border-warn/50 bg-warn/10 px-2.5 py-1 text-[10px] font-bold text-warn" title="Unsynced workouts">
                {s.syncing ? 'Syncing…' : `${s.offlineCount} to sync`}
              </button>
            )}
            {s.entitlement.mode === 'freemium' && !isPro() && (
              <button onClick={() => go('subscription')} className="hidden rounded-full border border-lime/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-lime sm:block">Go Pro</button>
            )}
            <button aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => go('notifications')} className="relative rounded-lg p-2 text-silver hover:bg-charcoal hover:text-bone">
              <Icon name="bell" size={19} />
              {unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-lime" />}
            </button>
            <button aria-label="Toggle light or dark theme" onClick={() => { void saveSettings({ ...s.settings, theme: s.settings.theme === 'dark' ? 'light' : 'dark' }).catch(() => toast('Could not save the theme.')); }}
              className="rounded-lg p-2 text-silver hover:bg-charcoal hover:text-bone">
              <Icon name={s.settings.theme === 'dark' ? 'sun' : 'moon'} size={19} />
            </button>
            <button aria-label="Open profile" onClick={() => go('profile')} className="flex h-8 w-8 items-center justify-center rounded-full bg-lime text-xs font-bold text-ink lg:hidden">{(s.user.name || s.user.username).slice(0, 1).toUpperCase()}</button>
            <button onClick={() => { void refreshBootstrap().then(() => toast('Updated.')).catch(() => toast('Could not refresh. Check your connection.')); }} className="hidden rounded-lg p-2 text-steel hover:bg-charcoal hover:text-bone lg:block" aria-label="Refresh data" title="Refresh data"><Icon name="progress" size={19} /></button>
          </div>
        </header>

        <main className={`mx-auto w-full max-w-6xl px-4 pb-28 pt-5 lg:px-8 lg:pb-12 ${root === 'workout' ? 'max-w-3xl' : ''}`}>
          <Boundary key={root}>{content}</Boundary>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-carbon/95 backdrop-blur safe-bottom" aria-label="Primary navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {BOTTOM.map((n) => {
            const active = n.match.includes(root);
            return (
              <button key={n.path} aria-current={active ? 'page' : undefined} onClick={() => go(n.path)} className="flex flex-col items-center gap-0.5 py-2.5">
                <span className={active ? 'text-lime' : 'text-steel'}><Icon name={n.icon} size={21} /></span>
                <span className={`text-[10px] font-semibold ${active ? 'text-lime' : 'text-steel'}`}>{n.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {root === 'notifications' && <NotificationsPanel onClose={() => go('home')} />}
      {s.toast && (
        <div className="fixed bottom-24 left-1/2 z-[60] w-[min(92%,420px)] -translate-x-1/2 rounded-xl border border-line bg-charcoal px-4 py-2.5 text-center text-xs font-medium text-bone shadow-2xl lg:bottom-8" role="status">
          {s.toast}
        </div>
      )}
    </div>
  );
}
