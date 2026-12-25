import { useState } from 'react';
import type { Go } from '../App';
import { Btn, Card, Chip, Icon, PageHeader, SectionTitle } from '../components/ui';
import { ACADEMY_MODULES, type Lesson } from '../lib/academy';
import { EXERCISE_BY_ID } from '../data/metadata';
import { muscleName } from '../lib/analytics';

export default function AcademyScreen({ go }: { go: Go }) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [moduleId, setModuleId] = useState(ACADEMY_MODULES[0].id);
  const activeModule = ACADEMY_MODULES.find((m) => m.id === moduleId) ?? ACADEMY_MODULES[0];
  const totalLessons = ACADEMY_MODULES.reduce((t, m) => t + m.lessons.length, 0);
  const totalMinutes = ACADEMY_MODULES.reduce((t, m) => t + m.lessons.reduce((a, l) => a + l.minutes, 0), 0);

  if (lesson) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title={lesson.title} sub={`${lesson.minutes} min read · ${lesson.summary}`} action={<Btn variant="outline" onClick={() => setLesson(null)}>Back to lessons</Btn>} />
        <Card>
          <div className="space-y-3">{lesson.body.map((p, i) => <p key={i} className="text-sm leading-relaxed text-silver">{p}</p>)}</div>
        </Card>
        {lesson.relatedExercises && lesson.relatedExercises.length > 0 && (
          <Card>
            <SectionTitle>Related exercises</SectionTitle>
            <div className="flex flex-wrap gap-2">{lesson.relatedExercises.map((id) => (
              <Btn key={id} variant="subtle" className="px-3 py-2 text-xs" onClick={() => go(`exercise/${id}`)}>{EXERCISE_BY_ID[id]?.name ?? id}</Btn>
            ))}</div>
          </Card>
        )}
        {lesson.relatedMuscles && lesson.relatedMuscles.length > 0 && (
          <Card>
            <SectionTitle>Related muscles</SectionTitle>
            <div className="flex flex-wrap gap-2">{lesson.relatedMuscles.map((id) => (
              <Chip key={id} onClick={() => go('anatomy')}>{muscleName(id)}</Chip>
            ))}</div>
            <p className="mt-2 text-[11px] text-steel">Open the Anatomy tab to see these muscles on the 3D model with your own training heatmap.</p>
          </Card>
        )}
        <Btn variant="outline" onClick={() => go('coach')}>Get advice for my plan</Btn>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Fitness Academy" sub={`${totalLessons} short lessons, about ${totalMinutes} minutes in total. Simple, practical information for training safely and eating well on a budget.`} />
      <div className="flex flex-wrap gap-1.5">
        {ACADEMY_MODULES.map((m) => (
          <Chip key={m.id} active={m.id === moduleId} onClick={() => setModuleId(m.id)}>{m.title}</Chip>
        ))}
      </div>
      <Card>
        <SectionTitle>{activeModule.title}</SectionTitle>
        <p className="mb-3 text-sm text-silver">{activeModule.blurb}</p>
        <div className="space-y-2">{activeModule.lessons.map((l) => (
          <button key={l.id} onClick={() => setLesson(l)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-carbon px-3 py-2.5 text-left transition-colors hover:bg-charcoal">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-bone">{l.title}</p>
              <p className="mt-0.5 text-xs text-steel">{l.summary}</p>
              <p className="mt-0.5 text-[10px] text-steel">{l.minutes} min read</p>
            </div>
            <Icon name="right" size={15} className="shrink-0 text-steel" />
          </button>
        ))}</div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><p className="text-xs font-semibold">New to training?</p><p className="mt-1 text-[11px] leading-relaxed text-steel">Read “Your first month in the gym” and “Reps, sets and rest”.</p></Card>
        <Card><p className="text-xs font-semibold">Pain or soreness?</p><p className="mt-1 text-[11px] leading-relaxed text-steel">Read “Soreness or pain: what to do”. Stop any exercise that hurts sharply.</p></Card>
        <Card><p className="text-xs font-semibold">Eating on a budget?</p><p className="mt-1 text-[11px] leading-relaxed text-steel">Read “Eating well on a small budget”, then open Nutrition.</p></Card>
      </div>
    </div>
  );
}
