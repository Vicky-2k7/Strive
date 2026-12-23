import { useMemo } from 'react';
import { Btn, Card, Ring, SectionTitle, Stat } from '../components/ui';
import { EXERCISE_BY_ID } from '../data/metadata';
import { MOTIVATION } from '../data/metadata';
import { daysBetween, sameDay, weekStart } from '../lib/fitness';
import { setState, useApp } from '../lib/store';

function todayWorkoutInfo(program: ReturnType<typeof useApp>['program'], history: ReturnType<typeof useApp>['history']) {
  if (!program) return null;
  const today = new Date();
  // Week starts Monday: training days are placed first, rest days after, based on program.restDays
  const dayIdx = (today.getDay() + 6) % 7;
  const isRest = program.restDays.includes(dayIdx);
  if (isRest) return { rest: true as const };
  const trainingDays = program.days;
  // Count completed workouts this week to pick the next program day
  const ws = weekStart(today);
  const doneThisWeek = history.filter((h) => new Date(h.startedAt) >= ws && h.finishedAt).length;
  const day = trainingDays[doneThisWeek % trainingDays.length] ?? trainingDays[0];
  return { rest: false as const, day, doneThisWeek, trainingDays: trainingDays.length };
}

export default function HomeScreen({ goAnatomy, goTrain, openExercise }: { goAnatomy: () => void; goTrain: () => void; openExercise: (id: string) => void }) {
  const s = useApp();
  const p = s.profile;
  if (!p) return null;

  const today = new Date();
  const ws = weekStart(today);
  const weekHistory = s.history.filter((h) => new Date(h.startedAt) >= ws && h.finishedAt);
  const weekWorkouts = weekHistory.length;
  const weekVolume = weekHistory.reduce((t, h) => t + h.exercises.reduce((a, ex) => a + ex.sets.filter((x) => x.done).reduce((b, x) => b + x.weightKg * x.reps, 0), 0), 0);
  const weekMinutes = weekHistory.reduce((t, h) => t + (h.finishedAt ? Math.max(0, (new Date(h.finishedAt).getTime() - new Date(h.startedAt).getTime()) / 60000) : 0), 0);
  const info = useMemo(() => todayWorkoutInfo(s.program, s.history), [s.program, s.history]);
  const todayCheckin = s.checkins.find((c) => c.date === today.toISOString().slice(0, 10));
  const quote = MOTIVATION[p.motivationStyle][today.getDate() % MOTIVATION[p.motivationStyle].length];

  // Streak: consecutive planned training days with a completed workout, counting back from today. Rest days are skipped.
  const streak = computeStreak(s.history, s.program);

  return (
    <div className="mx-auto w-full max-w-lg space-y-4 px-4 pb-6 pt-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-steel">{today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-bone">Hello, {p.name || 'Athlete'}</h1>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-lime/50 bg-graphite font-display text-lg font-bold text-lime">
          {(p.name || 'A').slice(0, 1).toUpperCase()}
        </div>
      </div>

      <Card className="border-lime/30 bg-gradient-to-b from-graphite to-carbon">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Today</p>
            {s.activeSession ? (
              <>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase text-bone">Session in progress</h2>
                <p className="mt-1 text-xs text-silver">{s.activeSession.name}</p>
                <Btn className="mt-3" onClick={goTrain}>Continue session</Btn>
              </>
            ) : info?.rest ? (
              <>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase text-bone">Rest day</h2>
                <p className="mt-1 text-xs leading-relaxed text-silver">Recovery is part of the plan. Planned rest is not a missed workout. You can still do gentle movement or a short walk.</p>
                <Btn variant="outline" className="mt-3" onClick={goTrain}>Open training</Btn>
              </>
            ) : info ? (
              <>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase text-bone">{info.day.name}</h2>
                <p className="mt-1 text-xs text-silver">{info.day.focus} · {info.day.exercises.length} exercises</p>
                <Btn className="mt-3" onClick={goTrain}>Start workout</Btn>
              </>
            ) : (
              <p className="mt-2 text-xs text-silver">No program yet. Build one in Train.</p>
            )}
          </div>
          <img src="/strive-logo.webp" alt="STRIVE" className="h-20 w-20 rounded-lg object-cover opacity-90" />
        </div>
      </Card>

      <Card>
        <SectionTitle>This week</SectionTitle>
        <div className="flex items-center justify-around py-1">
          <Ring value={weekWorkouts} max={Math.max(p.daysPerWeek, 1)} label={`${weekWorkouts}/${p.daysPerWeek}`} sub="Workouts" />
          <Ring value={weekVolume / 1000} max={Math.max(15, Math.ceil(weekVolume / 1000))} label={`${(weekVolume / 1000).toFixed(1)}t`} sub="Volume" color="#659477" />
          <Ring value={weekMinutes} max={Math.max(p.daysPerWeek * p.sessionMinutes, 1)} label={`${Math.round(weekMinutes)}m`} sub="Time" color="#64839A" />
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <button onClick={goAnatomy} className="rounded-xl border border-line/70 bg-graphite p-4 text-left active:bg-charcoal">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Explore</p>
          <p className="mt-1 font-display text-xl font-bold uppercase text-bone">Anatomy</p>
          <p className="mt-1 text-[11px] leading-snug text-steel">Tap a muscle, learn its job and find exercises.</p>
        </button>
        <button onClick={goTrain} className="rounded-xl border border-line/70 bg-graphite p-4 text-left active:bg-charcoal">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-lime">Library</p>
          <p className="mt-1 font-display text-xl font-bold uppercase text-bone">Exercises</p>
          <p className="mt-1 text-[11px] leading-snug text-steel">{Object.keys(EXERCISE_BY_ID).length} exercise profiles with muscle mappings and training cues.</p>
        </button>
      </div>

      <Card>
        <SectionTitle>Daily check-in</SectionTitle>
        {todayCheckin ? (
          <p className="text-xs leading-relaxed text-silver">
            Checked in today · Energy {todayCheckin.energy}/5 · Motivation {todayCheckin.motivation}/5{todayCheckin.discomfort ? ' · Discomfort reported' : ''}
          </p>
        ) : (
          <CheckInForm />
        )}
      </Card>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Streak" value={`${streak} days`} />
        <Stat label="Total sessions" value={`${s.history.length}`} />
        <Stat label="Sessions this week" value={`${weekWorkouts}`} />
      </div>

      <p className="px-1 text-center text-xs italic leading-relaxed text-steel">“{quote}”</p>
    </div>
  );
}

function computeStreak(history: ReturnType<typeof useApp>['history'], program: ReturnType<typeof useApp>['program']) {
  if (!program) return 0;
  const doneDays = new Set(history.filter((h) => h.finishedAt).map((h) => new Date(h.startedAt).toISOString().slice(0, 10)));
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 60; i++) {
    const idx = (d.getDay() + 6) % 7;
    if (program.restDays.includes(idx)) { d.setDate(d.getDate() - 1); continue; }
    if (doneDays.has(d.toISOString().slice(0, 10))) streak++;
    else if (i > 0 || !sameDay(d, new Date())) break;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

function CheckInForm() {
  const [energy, setEnergy] = useLocalNum(3);
  const [motivation, setMotivation] = useLocalNum(3);
  const [training, setTraining] = useStateBool(true);
  const [time, setTime] = useStateBool(true);
  const [discomfort, setDiscomfort] = useStateBool(false);
  const [modify, setModify] = useStateBool(false);
  const [saved, setSaved] = useStateBool(false);
  if (saved) return <p className="text-xs text-lime">Check-in saved for today.</p>;
  const row = 'flex items-center justify-between gap-2 py-1.5 text-xs text-silver';
  const chip = (on: boolean) => `rounded-md px-2 py-1 text-[11px] font-semibold ${on ? 'bg-lime text-ink' : 'bg-charcoal text-silver'}`;
  return (
    <div className="space-y-1">
      <div className={row}><span>Training today?</span><span className="flex gap-1"><button className={chip(training)} onClick={() => setTraining(true)}>Yes</button><button className={chip(!training)} onClick={() => setTraining(false)}>No</button></span></div>
      <div className={row}><span>Energy</span><span className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={chip(energy === n)} onClick={() => setEnergy(n)}>{n}</button>)}</span></div>
      <div className={row}><span>Motivation</span><span className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={chip(motivation === n)} onClick={() => setMotivation(n)}>{n}</button>)}</span></div>
      <div className={row}><span>Enough time?</span><span className="flex gap-1"><button className={chip(time)} onClick={() => setTime(true)}>Yes</button><button className={chip(!time)} onClick={() => setTime(false)}>No</button></span></div>
      <div className={row}><span>Any discomfort?</span><span className="flex gap-1"><button className={chip(discomfort)} onClick={() => setDiscomfort(true)}>Yes</button><button className={chip(!discomfort)} onClick={() => setDiscomfort(false)}>No</button></span></div>
      <div className={row}><span>Need to modify the workout?</span><span className="flex gap-1"><button className={chip(modify)} onClick={() => setModify(true)}>Yes</button><button className={chip(!modify)} onClick={() => setModify(false)}>No</button></span></div>
      <Btn className="mt-2 w-full" onClick={() => {
        const date = new Date().toISOString().slice(0, 10);
        setState((st) => ({ checkins: [...st.checkins.filter((c) => c.date !== date), { date, trainingToday: training, energy, motivation, timeAvailable: time, discomfort, modifyWorkout: modify }] }));
        setSaved(true);
      }}>Save check-in</Btn>
    </div>
  );
}

import { useState } from 'react';
function useLocalNum(init: number): [number, (n: number) => void] { return useState(init); }
function useStateBool(init: boolean): [boolean, (b: boolean) => void] { return useState(init); }
