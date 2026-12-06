import { useState } from 'react'
import {
  Check,
  Dumbbell,
  Flame,
  Plus,
  RefreshCw,
  Scale,
  Target,
  Trash2,
  X,
} from 'lucide-react'
import ActionMenu from '../components/ActionMenu'
import NumberInput from '../components/NumberInput'
import { useJarvis } from '../store/useJarvis'
import type { FitnessStage, WorkoutEntry } from '../types/jarvis'
import {
  buildWeekFromPreset,
  computeFitnessStreak,
  getDateFitnessSnapshot,
  STAGE_METADATA,
  STAGE_SPLIT_PRESETS,
} from '../utils/fitnessEngine'
import { addDaysIso, getTodayIso, getWeekStartIso } from '../utils/taskDates'

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const STAGES: FitnessStage[] = ['beginner', 'intermediate', 'advanced']

function formatCalDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(y || 2026, (m || 1) - 1, d || 1))
}

function getDayNumFromIso(iso: string): number {
  return Number(iso.split('-')[2] || 1)
}

function createExerciseId(): string {
  return `ex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
}

export default function FitnessPage() {
  const {
    state,
    addEquipment,
    removeEquipment,
    updateFitnessProfile,
    addWeightLog,
    deleteWeightLog,
    updateWorkout,
    setWorkoutsSplit,
    addWorkoutLog,
    deleteWorkoutLog,
  } = useJarvis()

  const todayIso = getTodayIso()
  const currentWeekStart = getWeekStartIso(todayIso)
  const currentWeekEnd = addDaysIso(currentWeekStart, 6)
  const todayShort = SHORT_WEEKDAYS[new Date().getDay()]

  const [selectedWeekday, setSelectedWeekday] = useState<string>(todayShort)

  // Custom exercise builder state
  const [exName, setExName] = useState('')
  const [exMuscle, setExMuscle] = useState('')
  const [exSets, setExSets] = useState('3')
  const [exReps, setExReps] = useState('8–12')
  const [exWeight, setExWeight] = useState('')
  const [exCue, setExCue] = useState('')

  // Weekly weight log state
  const [weightInput, setWeightInput] = useState('')
  const [weightDate, setWeightDate] = useState(todayIso)
  const [selectedWeightId, setSelectedWeightId] = useState<string>('')

  // Gear draft state
  const [gearDraft, setGearDraft] = useState('')

  const profile = state.fitnessProfile
  const stage: FitnessStage = profile.experience ?? 'beginner'
  const stagePresets = STAGE_SPLIT_PRESETS.filter((p) => p.stage === stage)
  const activePresetId =
    stagePresets.find((p) => p.id === profile.splitPreset)?.id ??
    STAGE_METADATA[stage].defaultPresetId

  // Build ordered Mon..Sun calendar days for the active real calendar week
  const weekOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const weekDays = weekOrder.map((wd, idx) => {
    const dateIso = addDaysIso(currentWeekStart, idx)
    const workout =
      state.workouts.find((w) => w.weekday?.toLowerCase() === wd.toLowerCase()) ??
      state.workouts[idx] ??
      null
    const snap = getDateFitnessSnapshot(
      dateIso,
      todayIso,
      state.workouts,
      state.workoutLogs,
      state.weightLogs,
      profile.planStartIso
    )
    return {
      weekday: wd,
      dateIso,
      dayNum: getDayNumFromIso(dateIso),
      dateLabel: formatCalDate(dateIso),
      isToday: dateIso === todayIso,
      workout,
      snapshot: snap,
    }
  })

  const selectedWeekSlot =
    weekDays.find((d) => d.weekday.toLowerCase() === selectedWeekday.toLowerCase()) ??
    weekDays.find((d) => d.isToday) ??
    weekDays[0]

  const activeWorkout = selectedWeekSlot?.workout ?? null
  const activeDateIso = selectedWeekSlot?.dateIso ?? todayIso
  const activeSnapshot = selectedWeekSlot?.snapshot ?? null

  const streak = computeFitnessStreak(
    todayIso,
    currentWeekStart,
    state.workouts,
    state.workoutLogs,
    profile.planStartIso
  )

  const sortedWeights = [...state.weightLogs].sort((a, b) =>
    b.dateIso.localeCompare(a.dateIso)
  )
  const currentWeight = sortedWeights[0]?.weightLbs ?? profile.bodyweightLbs
  const startingWeight =
    sortedWeights.length >= 2
      ? sortedWeights[sortedWeights.length - 1].weightLbs
      : profile.bodyweightLbs
  const totalDelta =
    sortedWeights.length >= 2 &&
    startingWeight !== undefined &&
    currentWeight !== undefined
      ? Number((currentWeight - startingWeight).toFixed(1))
      : null

  const hasTreadmill = state.equipment.some((e) => e.toLowerCase().includes('treadmill'))

  function applyPreset(nextStage: FitnessStage, nextPresetId: string) {
    const presetMeta =
      STAGE_SPLIT_PRESETS.find((p) => p.id === nextPresetId) ?? STAGE_SPLIT_PRESETS[0]
    const nextWeekDays = buildWeekFromPreset(nextPresetId, state.workouts)

    setWorkoutsSplit(nextWeekDays)
    updateFitnessProfile({
      experience: nextStage,
      splitPreset: nextPresetId,
      trainingDaysPerWeek: presetMeta.trainingDaysPerWeek,
    })
  }

  function handleSelectStage(nextStage: FitnessStage) {
    const defaultPreset = STAGE_METADATA[nextStage].defaultPresetId
    applyPreset(nextStage, defaultPreset)
  }

  function handleToggleRestDay(workout: WorkoutEntry) {
    const nextRest = !workout.isRestDay
    updateWorkout(workout.id, {
      isRestDay: nextRest,
      focus: nextRest ? 'Rest' : workout.focus === 'Rest' ? 'Custom Training' : workout.focus,
    })
  }

  function handleAddExercise(e: React.FormEvent) {
    e.preventDefault()
    if (!activeWorkout || !exName.trim()) return

    const muscleChoice =
      exMuscle.trim() || activeWorkout.muscleTargets?.[0] || activeWorkout.focus
    const parsedWeight = Number(exWeight)

    const nextExercises = [
      ...(activeWorkout.exercises ?? []),
      {
        id: createExerciseId(),
        name: exName.trim(),
        muscleGroup: muscleChoice,
        sets: Math.max(1, Number(exSets) || 3),
        reps: exReps.trim() || '8–12',
        weightLbs: parsedWeight > 0 ? parsedWeight : undefined,
        cue: exCue.trim() || undefined,
      },
    ]

    updateWorkout(activeWorkout.id, {
      exercises: nextExercises,
      isRestDay: false,
    })

    setExName('')
    setExWeight('')
    setExCue('')
  }

  function handleToggleExerciseDone(workout: WorkoutEntry, exId: string) {
    const nextExercises = (workout.exercises ?? []).map((ex) =>
      ex.id === exId
        ? {
            ...ex,
            completedWeekStartIso:
              ex.completedWeekStartIso === currentWeekStart ? undefined : currentWeekStart,
          }
        : ex
    )
    updateWorkout(workout.id, { exercises: nextExercises })
  }

  function handleChangeExerciseWeight(workout: WorkoutEntry, exId: string, val: string) {
    const num = Number(val)
    const nextExercises = (workout.exercises ?? []).map((ex) =>
      ex.id === exId ? { ...ex, weightLbs: val && num > 0 ? num : undefined } : ex
    )
    updateWorkout(workout.id, { exercises: nextExercises })
  }

  function handleDeleteExercise(workout: WorkoutEntry, exId: string) {
    updateWorkout(workout.id, {
      exercises: (workout.exercises ?? []).filter((ex) => ex.id !== exId),
    })
  }

  function handleToggleDayDone(workout: WorkoutEntry, targetDateIso: string) {
    const logsOnDate = state.workoutLogs.filter((l) => l.dateIso === targetDateIso)
    if (logsOnDate.length > 0) {
      for (const l of logsOnDate) {
        deleteWorkoutLog(l.id)
      }
      updateWorkout(workout.id, {
        lastCompletedIso: undefined,
        exercises: (workout.exercises ?? []).map((ex) => ({
          ...ex,
          completedWeekStartIso: undefined,
        })),
      })
      return
    }

    const doneExercises = (workout.exercises ?? []).map((ex) => ({
      ...ex,
      completedWeekStartIso: currentWeekStart,
    }))
    updateWorkout(workout.id, { exercises: doneExercises })
    addWorkoutLog({
      dateIso: targetDateIso,
      workoutId: workout.id,
      workoutLabel: workout.day,
      exercisesDone:
        doneExercises.length > 0
          ? doneExercises.map((ex) => ({
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              weightLbs: ex.weightLbs,
            }))
          : [{ name: workout.focus, sets: 1, reps: 'Completed' }],
      rpe: 'solid',
    })
  }

  function handleLogWeeklyWeight(e: React.FormEvent) {
    e.preventDefault()
    const num = Number(weightInput)
    if (!num || num < 60) return
    addWeightLog(num, weightDate || todayIso)
    setWeightInput('')
  }

  function handleAddGear(e: React.FormEvent) {
    e.preventDefault()
    if (!gearDraft.trim()) return
    addEquipment(gearDraft.trim())
    setGearDraft('')
  }

  const activeMuscleChoices = activeWorkout?.muscleTargets?.length
    ? [...activeWorkout.muscleTargets, 'Cardio', 'Other']
    : ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio']

  const isSelectedDone = activeSnapshot?.status === 'done'
  const isSelectedMissed = activeSnapshot?.status === 'missed'

  return (
    <section className="health-workspace">
      {/* Header + Streak Tracker */}
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">
            HEALTH &amp; FITNESS · {formatCalDate(currentWeekStart).toUpperCase()} –{' '}
            {formatCalDate(currentWeekEnd).toUpperCase()} · {STAGE_METADATA[stage].label.toUpperCase()}
          </div>
          <h1>Health &amp; Fitness</h1>
        </div>

        <div
          className={`fit-streak-badge ${streak.currentStreak > 0 ? 'hot' : ''}`}
          title="Consecutive scheduled training days completed without skipping"
        >
          <Flame
            size={18}
            style={{
              color: streak.currentStreak > 0 ? '#fbbf24' : 'var(--text-muted)',
            }}
          />
          <div>
            <div style={{ fontSize: '15px', fontWeight: 650, color: 'var(--text-primary)' }} className="tabular">
              {streak.currentStreak} Workout Streak
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Best: {streak.bestStreak} · {streak.completedThisWeek}/{streak.scheduledThisWeek} this week
              {streak.missedThisWeek > 0 ? ` · ${streak.missedThisWeek} missed` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Stage Level + Muscle-Group Split Preset Selector */}
      <div className="os-panel fit-stage-bar">
        <div className="fit-stage-row">
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
            EXPERIENCE STAGE
          </div>

          <div className="fit-stage-pills" role="group" aria-label="Training stage level">
            {STAGES.map((s) => {
              const meta = STAGE_METADATA[s]
              const isSelected = stage === s
              return (
                <button
                  key={s}
                  type="button"
                  className={`fit-stage-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => handleSelectStage(s)}
                >
                  <span>{meta.label}</span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      opacity: 0.72,
                    }}
                  >
                    {meta.badge}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            paddingTop: '10px',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '10px',
              color: 'var(--text-muted)',
              letterSpacing: '0.08em',
            }}
          >
            MUSCLE-GROUP PRESET ({STAGE_METADATA[stage].label.toUpperCase()})
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {stagePresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`pill-tab ${activePresetId === preset.id ? 'active' : ''}`}
                onClick={() => applyPreset(stage, preset.id)}
                title={preset.subtitle}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Full 7-Day Real-Date Weekly Calendar Layout */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '8px',
            padding: '0 2px',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '10.5px',
              letterSpacing: '0.08em',
              color: 'var(--text-muted)',
            }}
          >
            THIS WEEK ({formatCalDate(currentWeekStart).toUpperCase()} –{' '}
            {formatCalDate(currentWeekEnd).toUpperCase()}) · AUTO-CYCLES MONDAY
          </span>
          <span className="tabular" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {streak.completedThisWeek} / {streak.scheduledThisWeek} scheduled days done
          </span>
        </div>

        <div className="fit-calendar-grid">
          {weekDays.map((slot) => {
            const w = slot.workout
            if (!w) return null
            const isSelected = activeWorkout?.weekday === slot.weekday
            const status = slot.snapshot.status
            const isDone = status === 'done'
            const isMissed = status === 'missed'
            const weightEntry = slot.snapshot.weightOnDate
            const exCount = (w.exercises ?? []).length

            return (
              <button
                key={slot.dateIso}
                type="button"
                className={`fit-cal-card ${w.isRestDay && !isDone ? 'rest' : ''} ${
                  isSelected ? 'active' : ''
                } ${isDone ? 'done' : ''} ${isMissed ? 'missed' : ''}`}
                onClick={() => {
                  setSelectedWeekday(slot.weekday)
                  setWeightDate(slot.dateIso)
                }}
              >
                <div style={{ width: '100%' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '6px',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px' }}>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '11px',
                          fontWeight: 600,
                          letterSpacing: '0.06em',
                        }}
                      >
                        {slot.weekday.toUpperCase()}
                      </span>
                      <span
                        className="tabular"
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 650,
                          color: slot.isToday ? 'var(--accent-bright)' : 'var(--text-secondary)',
                        }}
                      >
                        {slot.dayNum}
                      </span>
                    </div>

                    {isDone ? (
                      <span
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '50%',
                          background: 'rgba(52, 211, 153, 0.2)',
                          color: 'var(--emerald)',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                        title="Workout completed"
                      >
                        <Check size={11} strokeWidth={2.8} />
                      </span>
                    ) : isMissed ? (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '9px',
                          color: '#fca5a5',
                        }}
                      >
                        MISSED
                      </span>
                    ) : slot.isToday ? (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '9px',
                          color: 'var(--accent-bright)',
                        }}
                      >
                        TODAY
                      </span>
                    ) : (
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        {w.isRestDay ? 'Rest' : 'Plan'}
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      fontSize: '13.5px',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      marginBottom: '7px',
                    }}
                  >
                    {w.focus}
                  </div>

                  {w.muscleTargets && w.muscleTargets.length > 0 && (
                    <div className="fit-cal-muscles">
                      {w.muscleTargets.slice(0, 3).map((m) => (
                        <span key={m} className="fit-muscle-chip">
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    fontSize: '11px',
                    color: 'var(--text-muted)',
                    paddingTop: '8px',
                    borderTop: '1px solid var(--border-subtle)',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>
                    {w.isRestDay
                      ? exCount > 0
                        ? `${exCount} optional`
                        : slot.weekday === 'Sun'
                          ? 'Optional Cardio'
                          : 'Recovery'
                      : exCount === 0
                        ? '0 workouts'
                        : `${exCount} ${exCount === 1 ? 'workout' : 'workouts'}`}
                  </span>
                  {weightEntry && (
                    <span className="tabular" style={{ color: '#ddd6fe', fontSize: '10.5px' }}>
                      {weightEntry.weightLbs}lb
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Bottom Split: Selected Day Builder (Left) + Weekly Weight Tracker & Gear (Right) */}
      <div className="fit-bottom-grid">
        {/* LEFT: Active Day Muscle Targets & Custom Exercise Builder */}
        {activeWorkout && (
          <article className="os-panel">
            <div className="os-panel-header">
              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    color: isSelectedMissed
                      ? '#fca5a5'
                      : isSelectedDone
                        ? 'var(--emerald)'
                        : 'var(--accent-bright)',
                    letterSpacing: '0.06em',
                    marginBottom: '3px',
                  }}
                >
                  {formatCalDate(activeDateIso).toUpperCase()}
                  {selectedWeekSlot?.isToday ? ' · TODAY' : ''}
                  {isSelectedDone ? ' · COMPLETED ✓' : isSelectedMissed ? ' · MISSED' : ''}
                </div>
                <h2 className="os-panel-title">{activeWorkout.day}</h2>
                <p className="os-panel-subtitle">
                  {activeWorkout.volumeHint ||
                    'Add your chosen exercises below for this day.'}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={() => handleToggleRestDay(activeWorkout)}
                  title="Switch this day between a Training Day and Rest Day"
                >
                  {activeWorkout.isRestDay ? 'Make Training Day' : 'Set as Rest Day'}
                </button>

                <button
                  type="button"
                  className={`os-btn ${isSelectedDone ? '' : 'os-btn-primary'}`}
                  onClick={() => handleToggleDayDone(activeWorkout, activeDateIso)}
                >
                  <Check size={14} />
                  {isSelectedDone ? 'Done ✓ (Click to Undo)' : 'Mark Day Done'}
                </button>

                <ActionMenu
                  ariaLabel="Day actions"
                  items={[
                    {
                      label: 'Reset to stage preset',
                      icon: <RefreshCw size={13} />,
                      onClick: () => applyPreset(stage, activePresetId),
                    },
                    {
                      label: 'Clear exercises on this day',
                      icon: <Trash2 size={13} />,
                      danger: true,
                      onClick: () => updateWorkout(activeWorkout.id, { exercises: [] }),
                    },
                  ]}
                />
              </div>
            </div>

            {/* Preset Muscle Groups Checklist for Guidance */}
            {activeWorkout.muscleTargets && activeWorkout.muscleTargets.length > 0 && (
              <div
                className="os-subcard"
                style={{
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      color: 'var(--text-muted)',
                      letterSpacing: '0.06em',
                    }}
                  >
                    <Target size={12} />
                    MUSCLES TO TARGET:
                  </span>
                  {activeWorkout.muscleTargets.map((target) => {
                    const covered = (activeWorkout.exercises ?? []).some(
                      (ex) =>
                        ex.muscleGroup?.toLowerCase() === target.toLowerCase()
                    )
                    return (
                      <span
                        key={target}
                        className={`fit-muscle-chip ${covered ? 'covered' : ''}`}
                      >
                        {covered && <Check size={10} strokeWidth={2.8} />}
                        {target}
                      </span>
                    )
                  })}
                </div>

                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Saved directly to {activeWorkout.weekday}&apos;s playbook
                </span>
              </div>
            )}

            {/* User's Saved Workouts / Exercises for This Day */}
            {(activeWorkout.exercises ?? []).length === 0 ? (
              <div
                className="os-subcard"
                style={{
                  borderStyle: 'dashed',
                  padding: '20px',
                  marginBottom: '14px',
                  color: 'var(--text-muted)',
                  fontSize: '13px',
                  lineHeight: 1.55,
                }}
              >
                No workouts added for <strong>{activeWorkout.weekday}</strong> yet.
                {activeWorkout.weekday === 'Sun' ? (
                  <>
                    {' '}
                    Sunday is your optional cardio &amp; weekly weigh-in day — mark it done whenever you stay active, or add optional stretches/cardio below.
                  </>
                ) : !activeWorkout.isRestDay ? (
                  <>
                    {' '}
                    Pick exercises that target{' '}
                    <strong>
                      {(activeWorkout.muscleTargets ?? ['these muscles']).join(', ')}
                    </strong>{' '}
                    using your equipment, and add them below as you find what works best for you.
                  </>
                ) : (
                  ' Enjoy your recovery day.'
                )}
              </div>
            ) : (
              <div className="fit-ex-list" style={{ marginBottom: '14px' }}>
                {(activeWorkout.exercises ?? []).map((ex) => {
                  const checked =
                    isSelectedDone || ex.completedWeekStartIso === currentWeekStart
                  return (
                    <div key={ex.id} className={`fit-ex-row ${checked ? 'done' : ''}`}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <button
                          type="button"
                          className={`priority-check ${checked ? 'checked' : ''}`}
                          style={{ width: '21px', height: '21px', borderRadius: '6px' }}
                          onClick={() => handleToggleExerciseDone(activeWorkout, ex.id)}
                          aria-label={`Mark ${ex.name} done`}
                        >
                          {checked && <Check size={12} strokeWidth={2.8} />}
                        </button>

                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                            <strong
                              style={{
                                fontSize: '14px',
                                fontWeight: 550,
                                color: 'var(--text-primary)',
                                textDecoration: checked ? 'line-through' : 'none',
                              }}
                            >
                              {ex.name}
                            </strong>
                            {ex.muscleGroup && (
                              <span className="fit-muscle-chip">{ex.muscleGroup}</span>
                            )}
                          </div>
                          {ex.cue && (
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                              {ex.cue}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="fit-ex-target">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <NumberInput
                            ariaLabel={`${ex.name} weight lbs`}
                            min={0}
                            step="5"
                            stepperStep={5}
                            placeholder="lbs"
                            value={ex.weightLbs ?? ''}
                            onValueChange={(val) =>
                              handleChangeExerciseWeight(activeWorkout, ex.id, val)
                            }
                            style={{ width: '74px' }}
                            inputStyle={{ height: '30px', padding: '0 22px 0 8px', fontSize: '12px' }}
                          />
                        </div>

                        <span className="fit-rx-badge tabular">
                          {ex.sets} × {ex.reps}
                        </span>

                        <ActionMenu
                          ariaLabel={`${ex.name} options`}
                          items={[
                            {
                              label: checked ? 'Uncheck' : 'Mark done',
                              icon: <Check size={13} />,
                              onClick: () => handleToggleExerciseDone(activeWorkout, ex.id),
                            },
                            {
                              label: 'Remove workout',
                              icon: <Trash2 size={13} />,
                              danger: true,
                              onClick: () => handleDeleteExercise(activeWorkout, ex.id),
                            },
                          ]}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Add Your Own Workout Form */}
            <form
              onSubmit={handleAddExercise}
              className="os-subcard"
              style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--text-muted)',
                  letterSpacing: '0.08em',
                }}
              >
                ADD YOUR WORKOUT FOR {activeWorkout.weekday?.toUpperCase()}
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  value={exName}
                  onChange={(e) => setExName(e.target.value)}
                  placeholder="Workout name (e.g., Bench Press, Pull-Ups, Squats)..."
                  style={{
                    flex: 1.6,
                    minWidth: '180px',
                    height: '34px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12.5px',
                  }}
                />
                <select
                  value={exMuscle || activeMuscleChoices[0]}
                  onChange={(e) => setExMuscle(e.target.value)}
                  aria-label="Target muscle group"
                  style={{
                    height: '34px',
                    padding: '0 9px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                >
                  {activeMuscleChoices.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={exSets}
                  onChange={(e) => setExSets(e.target.value)}
                  placeholder="Sets"
                  aria-label="Sets"
                  style={{
                    width: '62px',
                    height: '34px',
                    padding: '0 9px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                  }}
                />
                <input
                  value={exReps}
                  onChange={(e) => setExReps(e.target.value)}
                  placeholder="Reps / Time"
                  aria-label="Reps or time"
                  style={{
                    width: '92px',
                    height: '34px',
                    padding: '0 9px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                  }}
                />
                <NumberInput
                  ariaLabel="Weight in pounds"
                  min={0}
                  step="5"
                  placeholder="lbs (opt)"
                  value={exWeight}
                  onValueChange={setExWeight}
                  style={{ width: '92px' }}
                  inputStyle={{ height: '34px', fontSize: '12px' }}
                />
                <input
                  value={exCue}
                  onChange={(e) => setExCue(e.target.value)}
                  placeholder="Form cue or note (optional)..."
                  style={{
                    flex: 1,
                    minWidth: '140px',
                    height: '34px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    fontSize: '12px',
                  }}
                />
                <button type="submit" className="os-btn os-btn-primary" style={{ height: '34px' }}>
                  <Plus size={14} />
                  Add
                </button>
              </div>
            </form>

            {/* Day Notes */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', marginTop: 'auto' }}>
              <label
                htmlFor="day-workout-notes"
                style={{
                  display: 'block',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--text-muted)',
                  letterSpacing: '0.08em',
                  marginBottom: '6px',
                }}
              >
                {activeWorkout.weekday?.toUpperCase()} NOTES
              </label>
              <textarea
                id="day-workout-notes"
                rows={3}
                value={activeWorkout.notes ?? ''}
                onChange={(e) => updateWorkout(activeWorkout.id, { notes: e.target.value })}
                placeholder={`Write notes, form reminders, or links for ${activeWorkout.day}...`}
                style={{
                  width: '100%',
                  flex: 1,
                  minHeight: '96px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-secondary)',
                  fontSize: '12.5px',
                  lineHeight: 1.5,
                  resize: 'vertical',
                  outline: 'none',
                }}
              />
            </div>
          </article>
        )}

        {/* RIGHT: End-of-Week Weight Tracker (Sunday synced to Calendar) + Equipment */}
        <div className="health-right-stack">
          <article className="os-panel">
            <div className="os-panel-header">
              <div>
                <h2 className="os-panel-title">Sunday / Weekly Weight</h2>
                <p className="os-panel-subtitle">
                  Saved entries appear directly on the Calendar &amp; hover overview
                </p>
              </div>
              <span className="os-icon-tile">
                <Scale size={15} />
              </span>
            </div>

            <div
              className="os-subcard"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Current Weight{profile.heightLabel ? ` (${profile.heightLabel})` : ''}
                </div>
                <strong className="tabular" style={{ fontSize: '24px', fontWeight: 650 }}>
                  {currentWeight !== undefined ? `${currentWeight} lbs` : '— lbs'}
                </strong>
              </div>
              {totalDelta !== null && (
                <span className={`badge-delta ${totalDelta <= 0 ? 'positive' : 'accent'} tabular`}>
                  {totalDelta > 0 ? `+${totalDelta}` : totalDelta} lbs total
                </span>
              )}
            </div>

            <form
              onSubmit={handleLogWeeklyWeight}
              style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}
            >
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <NumberInput
                  ariaLabel="End of week weight in pounds"
                  min={60}
                  step="0.2"
                  placeholder="Weight (lbs)..."
                  value={weightInput}
                  onValueChange={setWeightInput}
                  style={{ flex: 1, minWidth: '110px' }}
                />
                <input
                  type="date"
                  value={weightDate}
                  onChange={(e) => setWeightDate(e.target.value)}
                  aria-label="Weigh-in date"
                  style={{
                    height: '35px',
                    padding: '0 9px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button type="submit" className="os-btn os-btn-primary">
                  <Plus size={14} />
                  Log Weight
                </button>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={() => setWeightDate(addDaysIso(currentWeekStart, 6))}
                >
                  Use This Sunday ({formatCalDate(addDaysIso(currentWeekStart, 6))})
                </button>
              </div>
            </form>

            {sortedWeights.length === 0 ? (
              <div className="tasks-empty-hint">
                No weigh-ins logged yet.
              </div>
            ) : (
              (() => {
                const selectedIdx = Math.max(
                  0,
                  sortedWeights.findIndex((wl) => wl.id === selectedWeightId)
                )
                const inspectedWeight = sortedWeights[selectedIdx] ?? sortedWeights[0]
                const prevWeight = sortedWeights[selectedIdx + 1]
                const diff = prevWeight
                  ? Number((inspectedWeight.weightLbs - prevWeight.weightLbs).toFixed(1))
                  : null

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <select
                      aria-label="Select weigh-in date to check"
                      value={inspectedWeight.id}
                      onChange={(e) => setSelectedWeightId(e.target.value)}
                      style={{
                        width: '100%',
                        height: '35px',
                        padding: '0 10px',
                        borderRadius: '9px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-input)',
                        color: 'var(--text-primary)',
                        fontSize: '12.5px',
                      }}
                    >
                      {sortedWeights.map((wl, idx) => {
                        const prev = sortedWeights[idx + 1]
                        const d = prev
                          ? Number((wl.weightLbs - prev.weightLbs).toFixed(1))
                          : null
                        const deltaText =
                          d !== null ? ` (${d > 0 ? `+${d}` : d} lbs)` : ''
                        return (
                          <option key={wl.id} value={wl.id}>
                            {formatCalDate(wl.dateIso)} ({wl.dateIso}) — {wl.weightLbs} lbs{deltaText}
                          </option>
                        )
                      })}
                    </select>

                    <div
                      className="os-subcard"
                      style={{
                        padding: '9px 11px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong className="tabular" style={{ fontSize: '14px' }}>
                          {inspectedWeight.weightLbs} lbs
                        </strong>
                        {diff !== null && (
                          <span
                            className={`badge-delta ${diff <= 0 ? 'positive' : 'accent'} tabular`}
                            style={{ fontSize: '10px', padding: '1px 7px' }}
                          >
                            {diff > 0 ? `+${diff}` : diff} vs prior
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          className="tabular"
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '10.5px',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {inspectedWeight.dateIso}
                        </span>
                        <button
                          type="button"
                          className="os-icon-btn"
                          style={{ width: '24px', height: '24px' }}
                          onClick={() => {
                            deleteWeightLog(inspectedWeight.id)
                            setSelectedWeightId('')
                          }}
                          aria-label="Delete weigh-in"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })()
            )}
          </article>

          {/* Compact Equipment List */}
          <article className="os-panel">
            <div className="os-panel-header">
              <div>
                <h2 className="os-panel-title">Your Equipment</h2>
                <p className="os-panel-subtitle">
                  Keep track of gear you own when picking exercises
                </p>
              </div>
              <span className="os-icon-tile">
                <Dumbbell size={15} />
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
              {state.equipment.length === 0 ? (
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  No equipment listed yet. Add gear you own below.
                </span>
              ) : (
                state.equipment.map((eq) => (
                  <span
                    key={eq}
                    className="pill-tab active"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px' }}
                  >
                    {eq}
                    <button
                      type="button"
                      onClick={() => removeEquipment(eq)}
                      style={{ background: 'none', border: 0, padding: 0, display: 'grid', placeItems: 'center' }}
                      aria-label={`Remove ${eq}`}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))
              )}
              {!hasTreadmill && (
                <button
                  type="button"
                  className="health-eq-sug-btn"
                  onClick={() => addEquipment('Treadmill')}
                >
                  + Treadmill
                </button>
              )}
            </div>

            <form onSubmit={handleAddGear} style={{ display: 'flex', gap: '6px' }}>
              <input
                value={gearDraft}
                onChange={(e) => setGearDraft(e.target.value)}
                placeholder="Add new gear..."
                style={{
                  flex: 1,
                  height: '33px',
                  padding: '0 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  fontSize: '12px',
                }}
              />
              <button type="submit" className="os-btn" style={{ height: '33px' }}>
                <Plus size={13} />
                Add
              </button>
            </form>
          </article>
        </div>
      </div>
    </section>
  )
}
