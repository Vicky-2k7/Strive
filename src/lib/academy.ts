// STRIVE Fitness Academy: structured learning content linked to exercises and muscles.
export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  summary: string;
  body: string[];
  relatedMuscles?: string[];
  relatedExercises?: string[];
}
export interface LessonModule {
  id: string;
  title: string;
  blurb: string;
  lessons: Lesson[];
}

export const ACADEMY_MODULES: LessonModule[] = [
  {
    id: 'basics', title: 'Training basics', blurb: 'Reps, sets, rest and how to start safely.',
    lessons: [
      { id: 'reps-sets', title: 'Reps, sets and rest', minutes: 3, summary: 'What a repetition, a set and a rest pause are.', body: ['A repetition (rep) is one complete movement. One push-up is one rep.', 'A set is a group of reps done without a long rest. Ten reps is one set.', 'Rest is the pause between sets. It lets your muscles and breathing recover for the next set. Longer rests (2–3 minutes) suit heavy compound lifts. Shorter rests (60–90 seconds) suit isolation work.', 'Beginners should start with 2–3 sets per exercise and focus on controlled form.'], relatedExercises: ['barbell_bench_press', 'goblet_squat'] },
      { id: 'first-month', title: 'Your first month in the gym', minutes: 4, summary: 'A simple start that builds the habit without burnout.', body: ['Start with 2–4 sessions per week. More is not better if you cannot recover or keep the habit.', 'Learn the main movement patterns: squat, hinge, push, pull and carry.', 'Use weights that let you finish every set with 2–3 reps still in reserve. Write down what you lift.', 'Expect fast progress in the first weeks, then slower gains. That is normal.'], relatedExercises: ['goblet_squat', 'romanian_deadlift', 'lat_pulldown'] },
      { id: 'gym-terms', title: 'Gym words made simple', minutes: 3, summary: 'A short dictionary of common gym terms.', body: ['Warm-up: light activity and practice sets before hard work.', 'Working set: a set that counts toward your training.', 'Form: how you perform the movement. Good form keeps the right muscles working and lowers risk.', 'RPE (rating of perceived exertion): how hard a set felt on a 1–10 scale. 10 is the hardest set you could do.', 'PR (personal record): your best result so far for an exercise. Example: the heaviest weight you lifted for 5 reps.'] },
    ],
  },
  {
    id: 'technique', title: 'Exercise technique', blurb: 'How to move well and avoid common errors.',
    lessons: [
      { id: 'breathing', title: 'Breathing during a set', minutes: 2, summary: 'When to breathe in and out during resistance training.', body: ['Breathe out during the hardest part of the movement, usually when you push or stand up.', 'Breathe in as you lower the weight under control.', 'Do not hold your breath for many reps. Holding your breath for a single heavy rep is a skill; most people should breathe steadily.', 'If you feel dizzy, stop the set and rest.'], relatedExercises: ['barbell_bench_press', 'goblet_squat'] },
      { id: 'range', title: 'Full range of motion', minutes: 2, summary: 'Why a full, controlled range builds more than partial reps.', body: ['Use the largest pain-free range you can control. For a squat that means hips at least level with knees if your joints allow it.', 'Stop short of positions that cause sharp pain.', 'Lighter weight with full range usually builds more muscle than heavy weight with a short range.'], relatedMuscles: ['quadriceps', 'gluteus_maximus'] },
      { id: 'common-mistakes', title: 'Common training mistakes', minutes: 3, summary: 'Errors new lifters make and simple fixes.', body: ['Adding weight every session. Fix: add weight only when you hit the top of your rep range with good form.', 'Training only the muscles you can see in the mirror. Fix: follow a balanced plan and check the heatmap.', 'Skipping warm-up sets on heavy lifts. Fix: do 1–2 lighter sets of the first exercise.', 'Chasing soreness. Fix: soreness is not a measure of a good workout. Track strength and consistency instead.'], relatedMuscles: ['pectoralis_major', 'latissimus_dorsi'] },
    ],
  },
  {
    id: 'anatomy', title: 'Muscle anatomy', blurb: 'Understand what each main muscle does.',
    lessons: [
      { id: 'push-pull', title: 'Push and pull muscles', minutes: 3, summary: 'How the main muscles divide into pushing and pulling groups.', body: ['Push muscles: chest, front and side shoulders, triceps. They move the arms away from the body.', 'Pull muscles: back (lats, rhomboids, trapezius), rear shoulders, biceps. They move the arms toward or behind the body.', 'A balanced plan trains push and pull with similar effort. If you train chest often and skip back, posture and shoulder health can suffer.', 'Open the Anatomy tab and select a muscle to see its exercises and your own training history.'], relatedMuscles: ['pectoralis_major', 'latissimus_dorsi', 'deltoid_anterior'] },
      { id: 'legs-core', title: 'Legs, glutes and core', minutes: 3, summary: 'The biggest muscles and the trunk that supports them.', body: ['Quadriceps straighten the knee. Hamstrings bend it and extend the hip. Glutes extend and rotate the hip.', 'Calves point the foot and absorb load when you walk and run.', 'The core (abs, obliques, deep trunk muscles) keeps the spine stable during lifts. Train it like any other muscle, 2–3 times per week.'], relatedMuscles: ['quadriceps', 'hamstrings', 'gluteus_maximus', 'rectus_abdominis'] },
    ],
  },
  {
    id: 'progression', title: 'Progressive overload', blurb: 'How to keep getting stronger safely.',
    lessons: [
      { id: 'overload', title: 'Progressive overload explained', minutes: 3, summary: 'Small, steady increases in demand drive progress.', body: ['Progressive overload means slowly asking more of your body over weeks.', 'Ways to overload: add reps, add weight, add a set, slow the lowering phase, or shorten rest slightly.', 'Change one thing at a time. Example: if you lift 40 kg for 8 reps on the bench press, aim for 9 reps next session at the same weight.', 'A 2–5% increase in weight is enough when you reach the top of your rep range.'], relatedExercises: ['barbell_bench_press', 'romanian_deadlift'] },
      { id: 'plateaus', title: 'What to do when progress stops', minutes: 3, summary: 'Normal plateaus and practical ways through them.', body: ['Progress is rarely a straight line. A few weeks without a new record is common.', 'Check the basics first: sleep, food, stress and consistency.', 'Try a different rep range, add one rep at the same weight, or take a lighter week (deload) at about 60% of your usual loads.', 'The coach flags an exercise when your estimated 1-rep max has not improved for 3 or more sessions.'], relatedExercises: ['barbell_bench_press'] },
    ],
  },
  {
    id: 'volume', title: 'Volume and frequency', blurb: 'How much and how often to train each muscle.',
    lessons: [
      { id: 'volume', title: 'Training volume', minutes: 3, summary: 'Sets per muscle per week and why they matter.', body: ['Volume is the amount of work you do: mainly hard sets per muscle per week.', 'Most people build muscle well with about 8–16 hard sets per muscle per week, spread over 2 sessions.', 'Beginners need less. Start near 5–8 sets per muscle per week and add slowly.', 'STRIVE counts a primary-muscle set as 1.0 and a secondary-muscle set as 0.5 effective sets.'], relatedMuscles: ['pectoralis_major', 'quadriceps'] },
      { id: 'frequency', title: 'Training frequency', minutes: 2, summary: 'Training a muscle more than once per week.', body: ['Training each muscle about twice per week is a practical way to spread volume and keep sets high quality.', 'A muscle trained once a week can still grow, but each set is harder to recover from.', 'Use the heatmap to see which muscles you train often and which you neglect.'], relatedMuscles: ['latissimus_dorsi', 'deltoid_lateral'] },
    ],
  },
  {
    id: 'nutrition', title: 'Nutrition fundamentals', blurb: 'Food basics for training and budget.',
    lessons: [
      { id: 'macros', title: 'Calories, protein, carbs and fat', minutes: 4, summary: 'What each macronutrient does.', body: ['Calories measure energy. Eat a little more than you burn to gain weight, a little less to lose weight.', 'Protein builds and keeps muscle. Aim for about 1.6 g per kg of body weight per day. Examples: dal, eggs, paneer, curd, soya, chicken, fish.', 'Carbohydrates fuel training. Rice, roti, oats, potatoes and fruit are cheap sources.', 'Fat supports hormones and carries vitamins. Keep some ghee, oil, nuts or seeds in your day.', 'These are general estimates, not medical advice.'] },
      { id: 'budget', title: 'Eating well on a small budget', minutes: 3, summary: 'Cheap protein and calories for students and hostel residents.', body: ['Cheap protein sources in India: eggs, soya chunks, dal, chana, curd, milk, peanuts and paneer.', 'Use the mess meals you already pay for. Add cheap extras such as boiled eggs, curd, milk or roasted chana to fill protein gaps.', 'Prices in STRIVE are estimates. Check your local shop or delivery app for real prices.', 'Supplements are optional. Food covers your needs for most people. Do not use supplements that promise impossible results.'], relatedMuscles: [] },
    ],
  },
  {
    id: 'recovery', title: 'Recovery and safety', blurb: 'Sleep, soreness and when to get help.',
    lessons: [
      { id: 'sleep', title: 'Sleep and recovery', minutes: 3, summary: 'Why sleep matters more than any supplement.', body: ['Most adults need 7–9 hours of sleep. Sleep is when the body repairs muscle and restores energy.', 'A short walk, less screen time before bed and a regular wake time help.', 'STRIVE recovery scores are estimates from what you report and your training. They are not medical measurements.'], relatedMuscles: [] },
      { id: 'pain', title: 'Soreness or pain: what to do', minutes: 3, summary: 'How to tell normal soreness from warning signs.', body: ['Normal soreness: dull, in the muscle, both sides, starts hours after training, eases within 2–3 days.', 'Warning signs: sharp pain, pain in a joint, swelling, numbness, or pain that gets worse. Stop the exercise.', 'Do not train through concerning pain. Seek assessment from a doctor or physiotherapist.', 'STRIVE flags exercises that may aggravate your reported limitations, but it does not diagnose injuries.'], relatedMuscles: [] },
      { id: 'injury-prevention', title: 'Lowering injury risk', minutes: 3, summary: 'Simple habits that keep you training.', body: ['Warm up for 5 minutes and do lighter sets on your first exercise.', 'Increase weight or volume gradually, not in big jumps.', 'Use good form and stop a set when form breaks down.', 'Give sore muscles a rest day. Planned rest is part of the plan, not a missed workout.'], relatedExercises: ['goblet_squat', 'barbell_bench_press'] },
    ],
  },
];

export const ALL_LESSONS: Lesson[] = ACADEMY_MODULES.flatMap((m) => m.lessons);
export function lessonsForMuscle(muscleId: string): Lesson[] {
  return ALL_LESSONS.filter((l) => l.relatedMuscles?.includes(muscleId));
}
export function lessonsForExercise(exerciseId: string): Lesson[] {
  return ALL_LESSONS.filter((l) => l.relatedExercises?.includes(exerciseId));
}
