import { useEffect, useState } from 'react';
import ActiveWorkoutScreen from './screens/ActiveWorkoutScreen';
import AnatomyScreen from './screens/AnatomyScreen';
import AuthScreen from './screens/AuthScreen';
import ExerciseDetailScreen from './screens/ExerciseDetailScreen';
import HomeScreen from './screens/HomeScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import ProfileScreen from './screens/ProfileScreen';
import ProgressScreen from './screens/ProgressScreen';
import TrainScreen from './screens/TrainScreen';
import { setState, useApp } from './lib/store';

type Tab = 'home' | 'anatomy' | 'train' | 'progress' | 'profile';

const NAV: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' }, { id: 'anatomy', label: 'Anatomy' }, { id: 'train', label: 'Train' }, { id: 'progress', label: 'Progress' }, { id: 'profile', label: 'Profile' },
];

function Icon({ id, active }: { id: Tab; active: boolean }) {
  const c = active ? '#C8F04B' : '#777D84';
  const common = { fill: 'none', stroke: c, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      {id === 'home' && <g {...common}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></g>}
      {id === 'anatomy' && <g {...common}><circle cx="12" cy="5" r="2.2" /><path d="M9 9h6l2 4-2 1v6h-2v-4h-2v4H9v-6l-2-1z" /></g>}
      {id === 'train' && <g {...common}><path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" /></g>}
      {id === 'progress' && <g {...common}><path d="M4 19V5M4 19h16" /><path d="M7 15l4-5 3 3 5-7" /></g>}
      {id === 'profile' && <g {...common}><circle cx="12" cy="8" r="3.2" /><path d="M5 20c1-4 4-6 7-6s6 2 7 6" /></g>}
    </svg>
  );
}

export default function App() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>('home');
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 700);
    return () => clearTimeout(t);
  }, []);

  if (splash) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center bg-ink px-6">
        <img src="/strive-logo.webp" alt="STRIVE — No More Excuses." className="w-72 max-w-full rounded-2xl" />
        <p className="mt-5 font-display text-sm font-semibold uppercase tracking-[0.35em] text-steel">No More Excuses.</p>
        <div className="mt-6 h-1 w-32 overflow-hidden rounded-full bg-graphite"><div className="h-full w-1/2 animate-pulse rounded-full bg-lime" /></div>
      </div>
    );
  }

  if (!s.user) return <div className="min-h-full bg-ink"><AuthScreen /></div>;

  if (!s.onboardDone) {
    return (
      <div className="min-h-full bg-ink">
        <OnboardingScreen onDone={() => setTab('anatomy')} />
      </div>
    );
  }

  const openExercise = (id: string) => setExerciseId(id);
  const inWorkout = tab === 'train' && !!s.activeSession && !exerciseId;

  return (
    <div className="min-h-full bg-ink pb-24">
      {exerciseId ? (
        <ExerciseDetailScreen id={exerciseId} onBack={() => setExerciseId(null)} />
      ) : inWorkout ? (
        <ActiveWorkoutScreen onExit={() => setTab('train')} />
      ) : (
        <>
          {tab === 'home' && <HomeScreen goAnatomy={() => setTab('anatomy')} goTrain={() => setTab('train')} openExercise={openExercise} />}
          {tab === 'anatomy' && <AnatomyScreen openExercise={openExercise} />}
          {tab === 'train' && <TrainScreen openExercise={openExercise} />}
          {tab === 'progress' && <ProgressScreen />}
          {tab === 'profile' && <ProfileScreen onPersonalize={() => { setState({ onboardDone: false, onboardStep: 0 }); }} />}
        </>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-ink/95 backdrop-blur safe-bottom" aria-label="Main navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map((n) => {
            const active = tab === n.id;
            return (
              <button key={n.id} aria-current={active ? 'page' : undefined} onClick={() => { setTab(n.id); setExerciseId(null); }}
                className="flex flex-col items-center gap-0.5 py-2.5">
                <Icon id={n.id} active={active} />
                <span className={`text-[10px] font-semibold ${active ? 'text-lime' : 'text-steel'}`}>{n.label}</span>
                {n.id === 'train' && s.activeSession && <span className="absolute mt-[-30px] ml-6 h-1.5 w-1.5 rounded-full bg-lime" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
