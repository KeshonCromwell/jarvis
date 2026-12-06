import type {
  FitnessGoal,
  FitnessProfile,
  FitnessStage,
  MealEntry,
  NutritionTargets,
  WeightLog,
  WorkoutEntry,
  WorkoutExercise,
  WorkoutLog,
} from '../types/jarvis'
import { addDaysIso } from './taskDates'

export interface StagePresetDayTemplate {
  weekday: string
  day: string
  focus: string
  isRestDay: boolean
  muscleTargets: string[]
  volumeHint: string
}

export interface StageSplitPreset {
  id: string
  stage: FitnessStage
  label: string
  subtitle: string
  trainingDaysPerWeek: 3 | 4 | 5
  days: StagePresetDayTemplate[]
}

export const STAGE_METADATA: Record<
  FitnessStage,
  { label: string; badge: string; summary: string; defaultPresetId: string }
> = {
  beginner: {
    label: 'Beginner',
    badge: '3 Days / Week',
    summary: 'Realistic start: 3 focused lift days across a 7-day calendar with plenty of recovery.',
    defaultPresetId: 'beg-full-body',
  },
  intermediate: {
    label: 'Intermediate',
    badge: '4 Days / Week',
    summary: 'Step up to 4 training days (Upper / Lower) once 3 days/week feels routine.',
    defaultPresetId: 'int-upper-lower',
  },
  advanced: {
    label: 'Advanced',
    badge: '5–6 Days / Week',
    summary: 'High-volume weekly structure for experienced lifters.',
    defaultPresetId: 'adv-ppl-ul',
  },
}

export const STAGE_SPLIT_PRESETS: StageSplitPreset[] = [
  {
    id: 'beg-full-body',
    stage: 'beginner',
    label: 'Full Body (Mon / Wed / Fri)',
    subtitle: 'Best beginner structure: hits every muscle evenly in 3 days',
    trainingDaysPerWeek: 3,
    days: [
      {
        weekday: 'Mon',
        day: 'Monday · Upper & Core',
        focus: 'Upper & Core',
        isRestDay: false,
        muscleTargets: ['Chest', 'Upper Back', 'Core'],
        volumeHint: 'Pick 1–2 exercises per muscle group · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Tue',
        day: 'Tuesday · Rest / Light Cardio',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Optional Walk / Bag'],
        volumeHint: 'Rest day — optionally add a 15–20 min walk or light punching bag.',
      },
      {
        weekday: 'Wed',
        day: 'Wednesday · Legs & Arms',
        focus: 'Legs & Arms',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings & Glutes', 'Shoulders', 'Biceps & Triceps'],
        volumeHint: 'Pick 1 exercise per muscle group · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Thu',
        day: 'Thursday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Let your body recover and hydrate.',
      },
      {
        weekday: 'Fri',
        day: 'Friday · Full Body',
        focus: 'Full Body',
        isRestDay: false,
        muscleTargets: ['Chest', 'Back', 'Legs', 'Core'],
        volumeHint: 'Pick 1 favorite exercise per muscle · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Sat',
        day: 'Saturday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Full rest day — recover before Sunday activity.',
      },
      {
        weekday: 'Sun',
        day: 'Sunday · Optional Cardio & Weigh-In',
        focus: 'Optional Cardio',
        isRestDay: true,
        muscleTargets: ['Optional Cardio', 'Weekly Weigh-In'],
        volumeHint: 'Optional cardio + log your Sunday end-of-week weight.',
      },
    ],
  },
  {
    id: 'beg-ppl',
    stage: 'beginner',
    label: 'Push / Pull / Legs (Mon / Wed / Fri)',
    subtitle: 'Simple 3-day body-part split — easy to look up moves per muscle',
    trainingDaysPerWeek: 3,
    days: [
      {
        weekday: 'Mon',
        day: 'Monday · Push Day',
        focus: 'Push',
        isRestDay: false,
        muscleTargets: ['Chest', 'Shoulders', 'Triceps'],
        volumeHint: 'Look up 1–2 pushing moves per muscle · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Tue',
        day: 'Tuesday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Optional Walk / Bag'],
        volumeHint: 'Rest or light movement.',
      },
      {
        weekday: 'Wed',
        day: 'Wednesday · Pull Day',
        focus: 'Pull',
        isRestDay: false,
        muscleTargets: ['Lats & Upper Back', 'Rear Shoulders', 'Biceps'],
        volumeHint: 'Look up 1–2 pulling moves per muscle · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Thu',
        day: 'Thursday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Recovery & stretching.',
      },
      {
        weekday: 'Fri',
        day: 'Friday · Legs & Core',
        focus: 'Legs & Core',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs & Core'],
        volumeHint: 'Pick 3–4 leg moves + 1 core move · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Sat',
        day: 'Saturday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Rest day.',
      },
      {
        weekday: 'Sun',
        day: 'Sunday · Optional Cardio & Weigh-In',
        focus: 'Optional Cardio',
        isRestDay: true,
        muscleTargets: ['Optional Cardio', 'Weekly Weigh-In'],
        volumeHint: 'Optional cardio + log your end-of-week weight.',
      },
    ],
  },
  {
    id: 'beg-lift-cardio',
    stage: 'beginner',
    label: '3 Lift + 2 Cardio Days (Balanced)',
    subtitle: '3 weight days + Tue & Sun cardio for fat loss & stamina',
    trainingDaysPerWeek: 3,
    days: [
      {
        weekday: 'Mon',
        day: 'Monday · Upper Body',
        focus: 'Upper',
        isRestDay: false,
        muscleTargets: ['Chest', 'Back', 'Shoulders', 'Arms'],
        volumeHint: 'Pick 1 move per muscle · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Tue',
        day: 'Tuesday · Cardio & Core',
        focus: 'Cardio',
        isRestDay: false,
        muscleTargets: ['Cardio (Bag / Walk)', 'Abs & Core'],
        volumeHint: '20–30 min steady movement + 1–2 core exercises.',
      },
      {
        weekday: 'Wed',
        day: 'Wednesday · Lower Body',
        focus: 'Legs',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings', 'Glutes', 'Calves'],
        volumeHint: 'Pick 3–4 leg exercises · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Thu',
        day: 'Thursday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Rest day.',
      },
      {
        weekday: 'Fri',
        day: 'Friday · Full Body',
        focus: 'Full Body',
        isRestDay: false,
        muscleTargets: ['Chest', 'Back', 'Legs'],
        volumeHint: 'Hit main compound moves · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Sat',
        day: 'Saturday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Rest & recover.',
      },
      {
        weekday: 'Sun',
        day: 'Sunday · Cardio & Weigh-In',
        focus: 'Cardio',
        isRestDay: false,
        muscleTargets: ['Cardio', 'Weekly Weigh-In'],
        volumeHint: 'Cardio conditioning + record your weekly weight.',
      },
    ],
  },
  {
    id: 'int-upper-lower',
    stage: 'intermediate',
    label: 'Upper / Lower (4 Days)',
    subtitle: 'Hit upper & lower body twice weekly (Mon, Tue, Thu, Fri)',
    trainingDaysPerWeek: 4,
    days: [
      {
        weekday: 'Mon',
        day: 'Monday · Upper Body A',
        focus: 'Upper A',
        isRestDay: false,
        muscleTargets: ['Chest', 'Upper Back', 'Shoulders', 'Biceps', 'Triceps'],
        volumeHint: '4–5 upper body moves · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Tue',
        day: 'Tuesday · Lower Body A',
        focus: 'Lower A',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'],
        volumeHint: '4 lower moves + 1 core move · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Wed',
        day: 'Wednesday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Mid-week rest & recovery.',
      },
      {
        weekday: 'Thu',
        day: 'Thursday · Upper Body B',
        focus: 'Upper B',
        isRestDay: false,
        muscleTargets: ['Chest', 'Lats', 'Rear Shoulders', 'Arms'],
        volumeHint: 'Alternate variations from Monday · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Fri',
        day: 'Friday · Lower Body B',
        focus: 'Lower B',
        isRestDay: false,
        muscleTargets: ['Glutes & Hamstrings', 'Quads', 'Calves', 'Core'],
        volumeHint: 'Alternate variations from Tuesday · 3 sets × 8–12 reps',
      },
      {
        weekday: 'Sat',
        day: 'Saturday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Rest day.',
      },
      {
        weekday: 'Sun',
        day: 'Sunday · Optional Cardio & Weigh-In',
        focus: 'Optional Cardio',
        isRestDay: true,
        muscleTargets: ['Optional Cardio', 'Weekly Weigh-In'],
        volumeHint: 'Optional conditioning + log your weekly weight.',
      },
    ],
  },
  {
    id: 'adv-ppl-ul',
    stage: 'advanced',
    label: 'Push / Pull / Legs + Upper / Lower (5 Days)',
    subtitle: '5 dedicated training days with focused muscle splits',
    trainingDaysPerWeek: 5,
    days: [
      {
        weekday: 'Mon',
        day: 'Monday · Push',
        focus: 'Push',
        isRestDay: false,
        muscleTargets: ['Chest', 'Shoulders', 'Triceps'],
        volumeHint: '4–5 pushing exercises · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Tue',
        day: 'Tuesday · Pull',
        focus: 'Pull',
        isRestDay: false,
        muscleTargets: ['Lats', 'Upper Back', 'Rear Delts', 'Biceps'],
        volumeHint: '4–5 pulling exercises · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Wed',
        day: 'Wednesday · Legs',
        focus: 'Legs',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'],
        volumeHint: '4–5 leg exercises + core · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Thu',
        day: 'Thursday · Rest Day',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Recovery'],
        volumeHint: 'Mid-week recovery day.',
      },
      {
        weekday: 'Fri',
        day: 'Friday · Upper Body',
        focus: 'Upper',
        isRestDay: false,
        muscleTargets: ['Chest', 'Back', 'Shoulders', 'Arms'],
        volumeHint: '4–5 balanced upper moves · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Sat',
        day: 'Saturday · Lower + Cardio',
        focus: 'Lower + Cardio',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings & Glutes', 'Cardio', 'Core'],
        volumeHint: '3–4 lower moves + cardio finisher.',
      },
      {
        weekday: 'Sun',
        day: 'Sunday · Rest & Weigh-In',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Weekly Weigh-In'],
        volumeHint: 'Rest day — log your end-of-week weight.',
      },
    ],
  },
  {
    id: 'adv-ppl-6',
    stage: 'advanced',
    label: 'Push / Pull / Legs 2× (6 Days)',
    subtitle: 'Full 6-day split hitting every muscle group twice per week',
    trainingDaysPerWeek: 5,
    days: [
      {
        weekday: 'Mon',
        day: 'Monday · Push A',
        focus: 'Push',
        isRestDay: false,
        muscleTargets: ['Chest', 'Shoulders', 'Triceps'],
        volumeHint: '4–5 pushing moves · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Tue',
        day: 'Tuesday · Pull A',
        focus: 'Pull',
        isRestDay: false,
        muscleTargets: ['Back', 'Rear Delts', 'Biceps'],
        volumeHint: '4–5 pulling moves · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Wed',
        day: 'Wednesday · Legs A',
        focus: 'Legs',
        isRestDay: false,
        muscleTargets: ['Quads', 'Hamstrings', 'Glutes', 'Calves'],
        volumeHint: '4–5 lower moves · 3–4 sets × 8–12 reps',
      },
      {
        weekday: 'Thu',
        day: 'Thursday · Push B',
        focus: 'Push',
        isRestDay: false,
        muscleTargets: ['Chest', 'Shoulders', 'Triceps', 'Core'],
        volumeHint: 'Variation push day + core.',
      },
      {
        weekday: 'Fri',
        day: 'Friday · Pull B',
        focus: 'Pull',
        isRestDay: false,
        muscleTargets: ['Lats', 'Upper Back', 'Biceps'],
        volumeHint: 'Variation pull day.',
      },
      {
        weekday: 'Sat',
        day: 'Saturday · Legs B + Cardio',
        focus: 'Legs + Cardio',
        isRestDay: false,
        muscleTargets: ['Legs', 'Cardio', 'Core'],
        volumeHint: 'Leg volume + conditioning.',
      },
      {
        weekday: 'Sun',
        day: 'Sunday · Rest & Weigh-In',
        focus: 'Rest',
        isRestDay: true,
        muscleTargets: ['Weekly Weigh-In'],
        volumeHint: 'Full rest & weekly weigh-in.',
      },
    ],
  },
]

export function buildWeekFromPreset(
  presetId: string,
  existingWorkouts: WorkoutEntry[] = []
): Omit<WorkoutEntry, 'id'>[] {
  const preset =
    STAGE_SPLIT_PRESETS.find((p) => p.id === presetId) ?? STAGE_SPLIT_PRESETS[0]

  return preset.days.map((tpl) => {
    const match = existingWorkouts.find(
      (w) => w.weekday?.toLowerCase() === tpl.weekday.toLowerCase()
    )
    return {
      day: tpl.day,
      weekday: tpl.weekday,
      focus: tpl.focus,
      isRestDay: tpl.isRestDay,
      muscleTargets: tpl.muscleTargets,
      volumeHint: tpl.volumeHint,
      notes: match?.notes ?? '',
      exercises: match?.exercises ?? [],
      lastCompletedIso: match?.lastCompletedIso,
    }
  })
}

export const COMMON_EQUIPMENT_SUGGESTIONS = [
  'Weight Bench (100 lb max)',
  'Punching Bag',
  'Pull-Up Bar',
  'Resistance Bands',
  'Treadmill',
  'Dumbbells',
  'Jump Rope',
  'Bodyweight Only',
]

export const GOAL_METADATA: Record<
  FitnessGoal,
  { label: string; shortTag: string; explanation: string }
> = {
  recomp: {
    label: 'Lose Fat & Build Lean Muscle (Recomp)',
    shortTag: 'Beginner Recomp',
    explanation:
      'Best starting point for beginners: high protein + slight calorie control drops body fat while you gain strength.',
  },
  'build-muscle': {
    label: 'Build Muscle & Strength',
    shortTag: 'Lean Muscle',
    explanation:
      'Slight calorie surplus (+250 kcal) + 0.9g/lb protein fuels recovery and steady muscle growth.',
  },
  'lose-fat': {
    label: 'Cut Body Fat & Keep Muscle',
    shortTag: 'Fat Loss',
    explanation:
      'Moderate deficit (-350 kcal) keeps protein high so fat comes off while preserving strength.',
  },
  endurance: {
    label: 'Athletic Stamina & Conditioning',
    shortTag: 'Stamina & Health',
    explanation:
      'Balanced carbs + moderate protein support consistent training energy, recovery, and daily vitality.',
  },
}

function hasAny(eqLower: string[], keywords: string[]): boolean {
  return eqLower.some((e) => keywords.some((kw) => e.includes(kw)))
}

function ex(
  idSuffix: string,
  name: string,
  sets: number,
  reps: string,
  equipmentTag: string,
  cue: string,
  weightLbs?: number,
  maxWeightLbs?: number
): WorkoutExercise {
  return {
    id: `ex-${idSuffix}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    sets,
    reps,
    weightLbs,
    maxWeightLbs,
    equipmentTag,
    cue,
  }
}

/**
 * Build a dead-simple Mon–Sun 7-day plan tailored to the user's exact equipment
 * (Weight Bench 100 lb max, Punching Bag, Pull-Up Bar, Resistance Bands, optional Treadmill).
 */
export function buildSimpleWeeklyPlan(equipment: string[]): Omit<WorkoutEntry, 'id'>[] {
  const lower = equipment.map((e) => e.toLowerCase())
  const hasBench = hasAny(lower, ['bench'])
  const hasBag = hasAny(lower, ['punching bag', 'bag', 'heavy bag'])
  const hasPullup = hasAny(lower, ['pull-up', 'pullup', 'pull up', 'bar'])
  const hasBands = hasAny(lower, ['band'])
  const hasTreadmill = hasAny(lower, ['treadmill'])
  const hasDb = hasAny(lower, ['dumbbell', 'dumbbells', 'db'])

  const chestMain = hasBench
    ? ex(
        'bench',
        'Bench Press',
        3,
        '8–10',
        'Weight Bench (100 lb max)',
        'Lower smoothly to mid-chest, keep shoulders down, press up cleanly.',
        65,
        100
      )
    : hasDb
      ? ex('dbpress', 'Dumbbell Floor Press', 3, '10', 'Dumbbells', 'Smooth press, elbows angled ~45° from ribs.', 25)
      : ex('pushup', 'Incline or Floor Push-Ups', 3, '8–10', 'Bodyweight', 'Keep body in a straight plank line.')

  const chestClose = hasBench
    ? ex(
        'incline',
        'Bench Incline / Push-Ups',
        3,
        '8–12',
        'Weight Bench',
        'Feet on floor, hands on bench edge if needed for clean form.'
      )
    : ex('pushup2', 'Push-Ups', 3, '8–12', 'Bodyweight', 'Stop 2 reps before form breaks.')

  const pullMain = hasPullup
    ? ex(
        'pullup',
        'Pull-Up Bar: Dead Hang / Assisted Pull-Ups',
        3,
        '4–6',
        'Pull-Up Bar',
        'Hang 20 sec or pull smoothly; lower down slowly (3 sec down).'
      )
    : hasBands
      ? ex('bandpd', 'Band Lat Pulldowns', 3, '12', 'Resistance Bands', 'Loop band overhead and pull elbows toward ribs.')
      : ex('sup', 'Floor Back Extensions', 3, '12', 'Bodyweight', 'Lift chest gently and squeeze upper back.')

  const pullNeg = hasPullup
    ? ex(
        'pullneg',
        'Slow Negative Pull-Ups',
        3,
        '4–6',
        'Pull-Up Bar',
        'Step/jump to top, then lower yourself down as slow as you can.'
      )
    : ex('row2', 'Resistance Band Rows', 3, '12', 'Resistance Bands', 'Squeeze shoulder blades together.')

  const bandRow = hasBands
    ? ex(
        'bandrow',
        'Resistance Band Rows',
        3,
        '12',
        'Resistance Bands',
        'Pull handles toward your waist and squeeze your back.'
      )
    : ex('trow', 'Bench-Supported Rows / Scapular Squeeze', 3, '12', 'Bodyweight', 'Squeeze upper back tight each rep.')

  const squatMove = hasDb
    ? ex('squat', 'Dumbbell Goblet Squats', 3, '10', 'Dumbbells', 'Hold weight at chest, squat down under control.', 25)
    : ex(
        'squat',
        hasBench ? 'Bench Touch Squats' : 'Bodyweight Squats',
        3,
        '12',
        hasBench ? 'Weight Bench' : 'Bodyweight',
        'Sit hips back lightly to tap the bench, then stand straight up.'
      )

  const splitSquat = ex(
    'split',
    hasBench ? 'Split Squats (Hand or Foot on Bench)' : 'Reverse Lunges',
    3,
    '8 / leg',
    hasBench ? 'Weight Bench' : 'Bodyweight',
    'Step smoothly, drop back knee softly, push up through front heel.'
  )

  const shoulderMove = hasBands
    ? ex(
        'bandpress',
        'Band Shoulder Press',
        3,
        '10–12',
        'Resistance Bands',
        'Stand on band and press overhead without arching lower back.'
      )
    : ex('pike', 'Wall or Incline Shoulder Press-Ups', 3, '8–10', 'Bodyweight', 'Control the lowering phase.')

  const curlsMove = hasBands
    ? ex('curls', 'Resistance Band Bicep Curls', 3, '12', 'Resistance Bands', 'Keep elbows pinned at your sides.')
    : ex('curlsbw', 'Chin-Up Hold or Isometric Curl', 3, '20 sec', 'Pull-Up Bar', 'Palms facing you.')

  const tricepsMove = hasBench
    ? ex('dips', 'Bench Tricep Dips (or Band Pushdowns)', 3, '10', 'Weight Bench + Bands', 'Keep back close to the bench, bend elbows to 90°.')
    : hasBands
      ? ex('triband', 'Band Tricep Pushdowns', 3, '12', 'Resistance Bands', 'Pin elbows to ribs, press down to full stretch.')
      : ex('triclose', 'Close-Grip Push-Ups', 3, '8–10', 'Bodyweight', 'Hands slightly narrower than shoulders.')

  const facePull = hasBands
    ? ex('facepull', 'Band Face Pulls', 3, '15', 'Resistance Bands', 'Pull band toward forehead to improve shoulder health & posture.')
    : ex('posture', 'Wall Angels / Y-Raises', 3, '12', 'Bodyweight', 'Open chest and squeeze rear shoulders.')

  const cardioPrimary = hasBag
    ? ex(
        'bag1',
        'Punching Bag Rounds (2–3 min work / 1 min rest)',
        4,
        '2–3 min',
        'Punching Bag',
        'Keep hands up, throw smooth jab-cross combos at steady pace.'
      )
    : hasTreadmill
      ? ex('tm1', 'Incline Treadmill Walk', 1, '20 min', 'Treadmill', '3.0–3.5 mph at mild incline — steady breathing.')
      : ex('walk1', 'Brisk Outdoor Walk', 1, '20 min', 'Cardio', 'Fast walk pace where you breathe harder but can still speak.')

  const cardioSat = hasBag
    ? ex(
        'bag2',
        'Punching Bag Conditioning',
        5,
        '2 min',
        'Punching Bag',
        '2 min boxing + 1 min rest — steady movement beats going all-out too fast.'
      )
    : hasTreadmill
      ? ex('tm2', 'Treadmill Steady Walk / Light Jog', 1, '25 min', 'Treadmill', 'Build stamina without beating up knees.')
      : ex('walk2', 'Brisk Cardio Walk + Stairs', 1, '25 min', 'Cardio', 'Keep moving steadily for 25 minutes.')

  const thursdayCardio = hasTreadmill
    ? ex('tmthu', 'Easy Treadmill Walk', 1, '20–30 min', 'Treadmill', 'Relaxed fat-burn walk at comfortable pace.')
    : ex('walkthu', 'Brisk 20–30 Min Walk', 1, '20–30 min', 'Active Recovery', 'Loosens soreness and adds easy calorie burn.')

  return [
    {
      day: 'Monday — Chest, Back & Core',
      weekday: 'Mon',
      focus: 'Weights',
      notes: 'Focus on smooth reps and clean form. Rest ~60–90 seconds between sets.',
      exercises: [
        chestMain,
        pullMain,
        bandRow,
        ex('plank', 'Forearm Plank', 3, '30 sec', 'Bodyweight', 'Brace abs tight; stop if lower back sags.'),
      ],
    },
    {
      day: 'Tuesday — Punching Bag Cardio',
      weekday: 'Tue',
      focus: 'Cardio',
      notes: 'Great calorie burn & stress relief. Breathe steady through the rounds.',
      exercises: [
        cardioPrimary,
        ex('stretch1', 'Cooldown Walk & Shoulder Stretch', 1, '10 min', 'Recovery', 'Catch your breath and stretch chest/shoulders.'),
      ],
    },
    {
      day: 'Wednesday — Legs, Shoulders & Arms',
      weekday: 'Wed',
      focus: 'Weights',
      notes: 'Keep movements controlled. Never rush leg or shoulder reps.',
      exercises: [squatMove, shoulderMove, curlsMove, tricepsMove],
    },
    {
      day: 'Thursday — Easy Walk & Mobility',
      weekday: 'Thu',
      focus: 'Recovery',
      notes: 'Active recovery keeps momentum going without wearing you out.',
      exercises: [
        thursdayCardio,
        ex('mob', 'Full-Body Stretch', 1, '10 min', 'Recovery', 'Hips, hamstrings, chest, and upper back.'),
      ],
    },
    {
      day: 'Friday — Full Body Strength',
      weekday: 'Fri',
      focus: 'Weights',
      notes: 'Hit the whole body once more before the weekend.',
      exercises: [chestClose, pullNeg, splitSquat, facePull],
    },
    {
      day: 'Saturday — Bag Work & Core',
      weekday: 'Sat',
      focus: 'Cardio',
      notes: 'Fun conditioning finish for the week.',
      exercises: [
        cardioSat,
        ex('core2', 'Dead Bugs or Crunches', 3, '12', 'Bodyweight', 'Slow and controlled abs work.'),
      ],
    },
    {
      day: 'Sunday — Rest & Weigh-In',
      weekday: 'Sun',
      focus: 'Rest',
      notes: 'Let muscles grow back stronger. Log your morning weight and prep for Monday.',
      exercises: [
        ex('restsun', 'Full Rest + Optional Light Walk', 1, 'Rest Day', 'Recovery', 'Hydrate well and get good sleep.'),
      ],
    },
  ]
}

function bumpRepString(reps: string): string {
  const rangeMatch = reps.match(/^(\d+)\s*[–-]\s*(\d+)(.*)$/)
  if (rangeMatch) {
    const low = Number(rangeMatch[1]) + 1
    const high = Number(rangeMatch[2]) + 1
    return `${low}–${high}${rangeMatch[3]}`
  }
  const secMatch = reps.match(/^(\d+)\s*sec$/i)
  if (secMatch) {
    const nextSec = Math.min(60, Number(secMatch[1]) + 5)
    return `${nextSec} sec`
  }
  const minRangeMatch = reps.match(/^(\d+)\s*[–-]\s*(\d+)\s*min$/i)
  if (minRangeMatch) {
    const low = Math.min(45, Number(minRangeMatch[1]) + 5)
    const high = Math.min(50, Number(minRangeMatch[2]) + 5)
    return `${low}–${high} min`
  }
  const minMatch = reps.match(/^(\d+)\s*min$/i)
  if (minMatch) {
    const nextMin = Math.min(45, Number(minMatch[1]) + 5)
    return `${nextMin} min`
  }
  const singleMatch = reps.match(/^(\d+)(\s*\/\s*\w+)?$/)
  if (singleMatch) {
    const nextNum = Number(singleMatch[1]) + 1
    return `${nextNum}${singleMatch[2] ?? ''}`
  }
  return reps
}

/**
 * Auto-upgrade next week's workout targets safely (respecting equipment limits like 100 lb max bench).
 */
export function upgradeWeeklyWorkouts(
  workouts: WorkoutEntry[],
  currentWeek: number
): { updatedWorkouts: WorkoutEntry[]; nextWeek: number; changesSummary: string[] } {
  const changesSummary: string[] = []

  const updatedWorkouts = workouts.map((w) => {
    const nextExercises = (w.exercises ?? []).map((exItem) => {
      const cleanedItem: WorkoutExercise = {
        ...exItem,
        completedWeekStartIso: undefined,
      }

      if (cleanedItem.reps.toLowerCase().includes('rest')) {
        return cleanedItem
      }

      // 1. Weighted exercise: bump weight +5 lbs up to maxWeightLbs, otherwise bump reps
      if (cleanedItem.weightLbs && cleanedItem.weightLbs > 0) {
        const cap =
          cleanedItem.maxWeightLbs ??
          (cleanedItem.equipmentTag?.toLowerCase().includes('bench') ? 100 : undefined)
        if (cap === undefined || cleanedItem.weightLbs < cap) {
          const nextWeight =
            cap !== undefined
              ? Math.min(cap, cleanedItem.weightLbs + 5)
              : cleanedItem.weightLbs + 5
          if (changesSummary.length < 4) {
            changesSummary.push(
              `${cleanedItem.name}: ${cleanedItem.weightLbs} → ${nextWeight} lbs`
            )
          }
          return { ...cleanedItem, weightLbs: nextWeight }
        }
        const nextReps = bumpRepString(cleanedItem.reps)
        if (nextReps !== cleanedItem.reps && changesSummary.length < 4) {
          changesSummary.push(
            `${cleanedItem.name}: ${cap} lb max reached → ${nextReps} reps`
          )
        }
        return { ...cleanedItem, reps: nextReps }
      }

      // 2. Multi-round cardio (e.g. Punching Bag rounds): +1 round up to 6 rounds
      if (
        cleanedItem.sets >= 3 &&
        cleanedItem.reps.toLowerCase().includes('min') &&
        cleanedItem.sets < 6
      ) {
        const nextSets = cleanedItem.sets + 1
        if (changesSummary.length < 4) {
          changesSummary.push(
            `${cleanedItem.name}: ${cleanedItem.sets} → ${nextSets} rounds`
          )
        }
        return { ...cleanedItem, sets: nextSets }
      }

      // 3. Bodyweight / Band / Walk progression: bump reps or duration slightly
      const nextReps = bumpRepString(cleanedItem.reps)
      if (nextReps !== cleanedItem.reps && changesSummary.length < 4) {
        changesSummary.push(`${cleanedItem.name}: ${cleanedItem.reps} → ${nextReps}`)
      }
      return { ...cleanedItem, reps: nextReps }
    })

    return {
      ...w,
      exercises: nextExercises,
    }
  })

  return {
    updatedWorkouts,
    nextWeek: currentWeek + 1,
    changesSummary,
  }
}

export function buildStarterSplitForEquipment(
  equipment: string[],
  daysPerWeek: 3 | 4 | 5
): Omit<WorkoutEntry, 'id'>[] {
  const lower = equipment.map((e) => e.toLowerCase())
  const hasDb = hasAny(lower, ['dumbbell', 'dumbells', 'db'])
  const hasBands = hasAny(lower, ['band'])
  const hasPullup = hasAny(lower, ['pull-up', 'pullup', 'pull up', 'bar'])
  const hasBench = hasAny(lower, ['bench'])
  const hasKb = hasAny(lower, ['kettlebell', 'kb'])
  const hasBarbell = hasAny(lower, ['barbell'])

  const squatMove = hasBarbell
    ? ex('sq', 'Barbell Back Squat', 3, '6–10', 'Barbell', 'Brace core, sit hips between knees, stand drive through mid-foot.')
    : hasDb
      ? ex('sq', 'Dumbbell Goblet Squat', 3, '8–12', 'Dumbbells', 'Hold one dumbbell vertically at chest, control 2 sec down, drive up.')
      : hasKb
        ? ex('sq', 'Kettlebell Goblet Squat', 3, '8–12', 'Kettlebell', 'Hold kettlebell by horns at chest, keep chest tall.')
        : ex('sq', 'Bodyweight Box/Air Squat', 3, '12–15', 'Bodyweight', 'Controlled depth, knees track over toes, pause briefly at bottom.')

  const pushMove = hasDb
    ? ex(
        'push',
        hasBench ? 'Dumbbell Bench Press' : 'Dumbbell Floor Press',
        3,
        '8–12',
        hasBench ? 'Dumbbells + Bench' : 'Dumbbells',
        'Elbows at ~45° from ribs (not flared 90°), smooth press to top.'
      )
    : ex('push', 'Incline or Standard Push-Ups', 3, '6–12', 'Bodyweight', 'Hands on bench/counter to start easier; straight body line from head to heels.')

  const pullMove = hasDb
    ? ex('pull', 'One-Arm Dumbbell Row', 3, '8–12 / side', 'Dumbbells', 'Pull elbow toward your hip pocket, squeeze upper back without twisting.')
    : hasPullup
      ? ex('pull', 'Negative or Band-Assisted Pull-Ups', 3, '4–8', 'Pull-Up Bar', 'Start with 3–5 sec slow lowering if full reps are too tough.')
      : hasBands
        ? ex('pull', 'Seated Resistance Band Row', 3, '12–15', 'Resistance Bands', 'Anchor band at foot/post, pull handles to waist and squeeze shoulder blades.')
        : ex('pull', 'Doorframe / Towel Row or Superman Hold', 3, '10–12', 'Bodyweight', 'Focus on squeezing shoulder blades together and down.')

  const hingeMove = hasDb
    ? ex('hinge', 'Dumbbell Romanian Deadlift (RDL)', 3, '8–12', 'Dumbbells', 'Soft knees, push hips straight back keeping weights close to thighs.')
    : hasKb
      ? ex('hinge', 'Kettlebell Hip Hinge / Deadlift', 3, '10–12', 'Kettlebell', 'Flat back, push hips back until gentle hamstring stretch, stand tall.')
      : ex('hinge', 'Single-Leg or Standard Glute Bridge', 3, '12–15', 'Bodyweight', 'Drive through heels, squeeze glutes for 1 full second at top.')

  const shoulderMove = hasDb
    ? ex('ohp', 'Dumbbell Shoulder Press', 3, '8–12', 'Dumbbells', 'Brace abs so lower back doesn’t arch; press smoothly overhead.')
    : hasBands
      ? ex('ohp', 'Band Overhead Press', 3, '10–14', 'Resistance Bands', 'Stand on band, press steadily above head without shrugging.')
      : ex('ohp', 'Pike Push-Up or Wall Shoulder Tap', 3, '8–12', 'Bodyweight', 'Keep core braced and shoulders away from ears.')

  const lungeMove = hasDb
    ? ex('lng', 'Dumbbell Reverse Lunge', 3, '8–10 / leg', 'Dumbbells', 'Step back softly, push back up through front heel.')
    : ex('lng', 'Split Squat (Bodyweight)', 3, '10 / leg', 'Bodyweight', 'Hold a wall/chair lightly for balance if needed.')

  const coreMove = hasBands
    ? ex('core', 'Dead Bug + Band Pallof Hold', 3, '10 / side', 'Bodyweight + Bands', 'Keep lower back glued gently to floor during reps.')
    : ex('core', 'Forearm Plank + Dead Bug', 3, '30–40 sec', 'Bodyweight', 'Squeeze glutes & ribs down; stop before lower back sags.')

  if (daysPerWeek === 3) {
    return [
      {
        day: 'Full Body A · Strength Foundation',
        weekday: 'Mon',
        focus: `${squatMove.name}, ${pushMove.name}, ${pullMove.name}`,
        exercises: [squatMove, pushMove, pullMove, coreMove],
      },
      {
        day: 'Full Body B · Posterior & Shoulders',
        weekday: 'Wed',
        focus: `${hingeMove.name}, ${shoulderMove.name}, ${lungeMove.name}`,
        exercises: [hingeMove, shoulderMove, lungeMove, pullMove],
      },
      {
        day: 'Full Body C · Balanced Volume',
        weekday: 'Fri',
        focus: `${squatMove.name}, ${pushMove.name}, ${hingeMove.name}`,
        exercises: [squatMove, pushMove, hingeMove, coreMove],
      },
    ]
  }

  if (daysPerWeek === 4) {
    return [
      {
        day: 'Upper Body A · Push & Pull',
        weekday: 'Mon',
        focus: `${pushMove.name}, ${pullMove.name}, ${shoulderMove.name}`,
        exercises: [pushMove, pullMove, shoulderMove],
      },
      {
        day: 'Lower Body A · Squat & Core',
        weekday: 'Tue',
        focus: `${squatMove.name}, ${hingeMove.name}, ${coreMove.name}`,
        exercises: [squatMove, hingeMove, coreMove],
      },
      {
        day: 'Upper Body B · Volume & Posture',
        weekday: 'Thu',
        focus: `${shoulderMove.name}, ${pullMove.name}, ${pushMove.name}`,
        exercises: [shoulderMove, pullMove, pushMove],
      },
      {
        day: 'Lower Body B · Hinge & Single-Leg',
        weekday: 'Fri',
        focus: `${hingeMove.name}, ${lungeMove.name}, ${coreMove.name}`,
        exercises: [hingeMove, lungeMove, coreMove],
      },
    ]
  }

  return [
    {
      day: 'Push · Chest & Shoulders',
      weekday: 'Mon',
      focus: `${pushMove.name}, ${shoulderMove.name}`,
      exercises: [pushMove, shoulderMove, coreMove],
    },
    {
      day: 'Pull · Back & Posture',
      weekday: 'Tue',
      focus: `${pullMove.name}, Posture & Arms`,
      exercises: [pullMove, coreMove],
    },
    {
      day: 'Legs · Squat & Hinge',
      weekday: 'Wed',
      focus: `${squatMove.name}, ${hingeMove.name}`,
      exercises: [squatMove, hingeMove, lungeMove],
    },
    {
      day: 'Upper Hybrid · Balanced',
      weekday: 'Fri',
      focus: `${pushMove.name}, ${pullMove.name}, ${shoulderMove.name}`,
      exercises: [pushMove, pullMove, shoulderMove],
    },
    {
      day: 'Lower + Conditioning',
      weekday: 'Sat',
      focus: `${lungeMove.name}, ${coreMove.name}, brisk walk`,
      exercises: [lungeMove, hingeMove, coreMove],
    },
  ]
}

export function getProgressionAdvice(
  workout: WorkoutEntry,
  logs: WorkoutLog[]
): { headline: string; detail: string; tone: 'positive' | 'accent' | 'warning' } {
  const recent = logs.find((l) => l.workoutId === workout.id)
  if (!recent) {
    return {
      headline: 'Start Light & Learn Form',
      detail: 'Pick weights you can control smoothly for 2–3 reps in reserve, then log this session.',
      tone: 'accent',
    }
  }
  if (recent.rpe === 'easy') {
    return {
      headline: 'Ready to Level Up (+Weight or +Reps)',
      detail: 'Last session felt easy — increase dumbbell/weight by +2.5–5 lbs OR add +1–2 reps per set.',
      tone: 'positive',
    }
  }
  if (recent.rpe === 'solid') {
    return {
      headline: 'Progressive Overload Zone',
      detail: 'Hold your current weights and push for 1 extra clean rep per set compared to last time.',
      tone: 'accent',
    }
  }
  return {
    headline: 'Consolidate Form First',
    detail: 'Last workout was tough — stay at the same load/reps today until recovery and form feel solid.',
    tone: 'warning',
  }
}

export function calculateRecommendedNutrition(
  profile: FitnessProfile
): NutritionTargets & { maintenanceKcal: number; trainingDayKcal: number; restDayKcal: number } {
  const weight = profile.bodyweightLbs && profile.bodyweightLbs > 60 ? profile.bodyweightLbs : 170
  const activityMult = 13.2 + profile.trainingDaysPerWeek * 0.45
  const maintenanceKcal = Math.round((weight * activityMult) / 10) * 10

  const deltaByGoal: Record<FitnessGoal, number> = {
    'lose-fat': -350,
    recomp: -100,
    'build-muscle': 250,
    endurance: 150,
  }

  const calories = Math.max(1350, Math.round((maintenanceKcal + deltaByGoal[profile.goal]) / 10) * 10)
  const protein = Math.round(weight * (profile.goal === 'lose-fat' ? 0.95 : 0.85))
  const fats = Math.round(weight * 0.34)
  const carbs = Math.max(70, Math.round((calories - protein * 4 - fats * 9) / 4))

  return {
    calories,
    protein,
    carbs,
    fats,
    maintenanceKcal,
    trainingDayKcal: calories + 120,
    restDayKcal: Math.max(1300, calories - 120),
  }
}

const WEEKDAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export type DayWorkoutStatus = 'done' | 'missed' | 'scheduled' | 'rest'

export interface DateFitnessSnapshot {
  dateIso: string
  weekday: string
  scheduledWorkout: WorkoutEntry | null
  logsOnDate: WorkoutLog[]
  weightOnDate: WeightLog | null
  status: DayWorkoutStatus
}

export function getWeekdayForIso(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number)
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1)
  return WEEKDAY_KEYS[dt.getDay()] ?? 'Mon'
}

export function getDateFitnessSnapshot(
  dateIso: string,
  todayIso: string,
  workouts: WorkoutEntry[],
  workoutLogs: WorkoutLog[],
  weightLogs: WeightLog[],
  planStartIso?: string
): DateFitnessSnapshot {
  const weekday = getWeekdayForIso(dateIso)
  const scheduledWorkout =
    workouts.find((w) => w.weekday?.toLowerCase() === weekday.toLowerCase()) ?? null
  const logsOnDate = workoutLogs.filter((l) => l.dateIso === dateIso)
  const weightOnDate = weightLogs.find((wl) => wl.dateIso === dateIso) ?? null

  let status: DayWorkoutStatus = 'rest'
  if (logsOnDate.length > 0) {
    status = 'done'
  } else if (scheduledWorkout && !scheduledWorkout.isRestDay) {
    if (dateIso < todayIso && (!planStartIso || dateIso >= planStartIso)) {
      status = 'missed'
    } else {
      status = 'scheduled'
    }
  }

  return {
    dateIso,
    weekday,
    scheduledWorkout,
    logsOnDate,
    weightOnDate,
    status,
  }
}

export interface FitnessStreakStats {
  currentStreak: number
  bestStreak: number
  completedThisWeek: number
  scheduledThisWeek: number
  missedThisWeek: number
}

/**
 * Consecutive scheduled training days completed without skipping.
 * Completing Mon -> Wed -> Fri carries the streak across weeks; skipping a scheduled training day resets to 0.
 */
export function computeFitnessStreak(
  todayIso: string,
  weekStartIso: string,
  workouts: WorkoutEntry[],
  workoutLogs: WorkoutLog[],
  planStartIso?: string
): FitnessStreakStats {
  const trainingDays = workouts.filter((w) => !w.isRestDay)
  const trainingWeekdaySet = new Set(
    trainingDays.map((w) => (w.weekday ?? '').toLowerCase())
  )
  const loggedDateSet = new Set(workoutLogs.map((l) => l.dateIso))

  const allLogDates = workoutLogs.map((l) => l.dateIso).sort()
  const earliestLog = allLogDates[0]
  const effectiveStart =
    planStartIso && earliestLog
      ? planStartIso < earliestLog
        ? planStartIso
        : earliestLog
      : planStartIso ?? earliestLog ?? todayIso

  let currentStreak = 0
  if (loggedDateSet.size > 0 && trainingWeekdaySet.size > 0) {
    for (let offset = 0; offset < 365; offset += 1) {
      const dIso = addDaysIso(todayIso, -offset)
      if (dIso < effectiveStart) break

      const wd = getWeekdayForIso(dIso).toLowerCase()
      const hasLog = loggedDateSet.has(dIso)
      const isTrainingDay = trainingWeekdaySet.has(wd)

      if (hasLog) {
        currentStreak += 1
        continue
      }

      if (isTrainingDay) {
        if (dIso === todayIso) continue
        break
      }
    }
  }

  let bestStreak = currentStreak
  if (loggedDateSet.size > 0) {
    let running = 0
    for (let offset = 0; offset < 365; offset += 1) {
      const dIso = addDaysIso(effectiveStart, offset)
      if (dIso > todayIso) break
      const wd = getWeekdayForIso(dIso).toLowerCase()
      const hasLog = loggedDateSet.has(dIso)
      const isTrainingDay = trainingWeekdaySet.has(wd)

      if (hasLog) {
        running += 1
        if (running > bestStreak) bestStreak = running
      } else if (isTrainingDay && dIso < todayIso) {
        running = 0
      }
    }
  }

  let completedThisWeek = 0
  let missedThisWeek = 0
  for (let i = 0; i < 7; i += 1) {
    const dIso = addDaysIso(weekStartIso, i)
    const snap = getDateFitnessSnapshot(
      dIso,
      todayIso,
      workouts,
      workoutLogs,
      [],
      effectiveStart
    )
    if (snap.status === 'done') completedThisWeek += 1
    if (snap.status === 'missed') missedThisWeek += 1
  }

  return {
    currentStreak,
    bestStreak,
    completedThisWeek,
    scheduledThisWeek: trainingDays.length,
    missedThisWeek,
  }
}

export function extractGroceryChecklist(planMeals: MealEntry[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const meal of planMeals) {
    if (!meal.ingredients) continue
    const parts = meal.ingredients
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    for (const part of parts) {
      const key = part.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        out.push(part)
      }
    }
  }
  return out
}
