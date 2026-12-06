import { ArrowUpRight, Check, Flame } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'
import { computeFitnessStreak, getDateFitnessSnapshot } from '../../utils/fitnessEngine'
import { addDaysIso, getTodayIso, getWeekStartIso } from '../../utils/taskDates'

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function FitnessWeeklyWidget() {
  const { state, setActiveSection } = useJarvis()
  const todayIso = getTodayIso()
  const weekStartIso = getWeekStartIso(todayIso)
  const profile = state.fitnessProfile

  const streak = computeFitnessStreak(
    todayIso,
    weekStartIso,
    state.workouts,
    state.workoutLogs,
    profile.planStartIso
  )

  const sortedWeights = [...state.weightLogs].sort((a, b) =>
    b.dateIso.localeCompare(a.dateIso)
  )
  const currentWeight = sortedWeights[0]?.weightLbs ?? profile.bodyweightLbs

  const weekSlots = WEEK_DAYS.map((wd, idx) => {
    const iso = addDaysIso(weekStartIso, idx)
    const snap = getDateFitnessSnapshot(
      iso,
      todayIso,
      state.workouts,
      state.workoutLogs,
      state.weightLogs,
      profile.planStartIso
    )
    return {
      weekday: wd,
      iso,
      dayNum: Number(iso.split('-')[2] || 1),
      isToday: iso === todayIso,
      snap,
    }
  })

  const todaySlot = weekSlots.find((s) => s.isToday) ?? weekSlots[0]

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Fitness &amp; Streak</h2>
          <p className="os-panel-subtitle">
            {streak.completedThisWeek} / {streak.scheduledThisWeek} scheduled days done this week
          </p>
        </div>
        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('fitness')}
          title="Open Health & Fitness"
          aria-label="Open Health & Fitness"
        >
          <ArrowUpRight size={15} />
        </button>
      </div>

      <div className="nutri-budget-row" style={{ marginBottom: '12px' }}>
        <div className="os-subcard" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Flame size={16} style={{ color: streak.currentStreak > 0 ? '#fbbf24' : 'var(--text-muted)' }} />
          <div>
            <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Workout Streak</div>
            <strong className="tabular" style={{ fontSize: '15px' }}>
              {streak.currentStreak} {streak.currentStreak === 1 ? 'day' : 'days'}
            </strong>
          </div>
        </div>
        <div className="os-subcard" style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Current Weight</div>
          <strong className="tabular" style={{ fontSize: '15px' }}>
            {currentWeight !== undefined ? `${currentWeight} lbs` : 'Unset'}
          </strong>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: '6px',
          marginBottom: '12px',
        }}
      >
        {weekSlots.map((slot) => {
          const st = slot.snap.status
          const border =
            st === 'done'
              ? 'rgba(52, 211, 153, 0.45)'
              : st === 'missed'
                ? 'rgba(248, 113, 113, 0.45)'
                : slot.isToday
                  ? 'rgba(255, 255, 255, 0.36)'
                  : 'var(--border-subtle)'
          return (
            <button
              key={slot.iso}
              type="button"
              onClick={() => setActiveSection('fitness')}
              style={{
                padding: '7px 4px',
                borderRadius: '9px',
                border: `1px solid ${border}`,
                background: slot.isToday ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '3px',
                cursor: 'pointer',
              }}
              title={`${slot.weekday} ${slot.dayNum}: ${slot.snap.scheduledWorkout?.focus ?? 'Rest'}`}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--text-muted)' }}>
                {slot.weekday.slice(0, 1)}
              </span>
              <span className="tabular" style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {slot.dayNum}
              </span>
              <span style={{ height: '13px', display: 'grid', placeItems: 'center' }}>
                {st === 'done' ? (
                  <Check size={11} style={{ color: 'var(--emerald)' }} strokeWidth={2.8} />
                ) : st === 'missed' ? (
                  <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#f87171' }} />
                ) : st === 'scheduled' ? (
                  <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#7dd3fc' }} />
                ) : null}
              </span>
            </button>
          )
        })}
      </div>

      <div className="os-subcard" style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Today&apos;s Focus</div>
          <div style={{ fontSize: '12.5px', fontWeight: 550, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {todaySlot?.snap.scheduledWorkout?.day ?? 'Rest & Recovery'}
          </div>
        </div>
        <button
          type="button"
          className="mini-ctrl-btn active"
          onClick={() => setActiveSection('fitness')}
        >
          Open
        </button>
      </div>
    </article>
  )
}
