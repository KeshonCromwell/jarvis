import { ArrowUpRight } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'
import { calculateRecommendedNutrition } from '../../utils/fitnessEngine'
import { addDaysIso, getTodayIso, getWeekStartIso } from '../../utils/taskDates'

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

export default function ExecutionBriefWidget() {
  const { state, setActiveSection } = useJarvis()
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)

  const todayBig3 = state.priorities.filter(
    (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
  )
  const todayDone = todayBig3.filter((p) => p.completed).length
  const tomorrowBig3 = state.priorities.filter(
    (p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso
  )

  const totalCash = state.accounts.reduce((s, a) => s + a.balance, 0)
  const recurringMonthly = state.bills
    .filter((b) => b.isRecurring)
    .reduce((s, b) => s + b.amount, 0)

  const sessionsThisWeek = state.workoutLogs.filter(
    (l) => getWeekStartIso(l.dateIso) === weekStartIso
  ).length
  const recNutrition = calculateRecommendedNutrition(state.fitnessProfile)
  const todayMeals = state.meals.filter(
    (m) => !m.isPlanTemplate && (!m.dateIso || m.dateIso === todayIso)
  )
  const todayProtein = todayMeals.reduce((s, m) => s + m.protein, 0)

  const openIdeas = state.projects.flatMap((p) =>
    p.boardTasks
      .filter((t) => t.column === 'ideas' && !t.radarDismissed)
      .map((t) => ({ projectName: p.name, title: t.title }))
  )
  const shippedCards = state.projects.reduce(
    (sum, p) => sum + p.boardTasks.filter((t) => t.column === 'done').length,
    0
  )

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Operator Execution Brief</h2>
          <p className="os-panel-subtitle">
            High-leverage status across execution, capital, training, and projects
          </p>
        </div>
        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('tasks')}
          title="Open Tasks"
          aria-label="Open Tasks"
        >
          <ArrowUpRight size={15} />
        </button>
      </div>

      <div className="exec-brief-grid">
        <button
          type="button"
          className="os-subcard exec-brief-card"
          onClick={() => setActiveSection('tasks')}
        >
          <div className="exec-brief-eyebrow">DAILY EXECUTION</div>
          <div className="exec-brief-value tabular">
            {todayDone} / {todayBig3.length || 3} Big 3
          </div>
          <div className="exec-brief-meta">
            Tomorrow prepped:{' '}
            <span style={{ color: tomorrowBig3.length === 3 ? 'var(--emerald)' : 'var(--text-primary)' }}>
              {tomorrowBig3.length}/3
            </span>
          </div>
        </button>

        <button
          type="button"
          className="os-subcard exec-brief-card"
          onClick={() => setActiveSection('finances')}
        >
          <div className="exec-brief-eyebrow">CAPITAL &amp; OVERHEAD</div>
          <div className="exec-brief-value tabular">{formatCurrency(totalCash)}</div>
          <div className="exec-brief-meta">
            {recurringMonthly > 0
              ? `${formatCurrency(recurringMonthly)}/mo fixed bills`
              : `${state.accounts.length} accounts linked`}
          </div>
        </button>

        <button
          type="button"
          className="os-subcard exec-brief-card"
          onClick={() => setActiveSection('fitness')}
        >
          <div className="exec-brief-eyebrow">TRAINING &amp; FUEL</div>
          <div className="exec-brief-value tabular">
            {sessionsThisWeek} / {state.fitnessProfile.trainingDaysPerWeek} Workouts
          </div>
          <div className="exec-brief-meta">
            Today protein: {todayProtein}g / {state.nutritionTargets.protein || recNutrition.protein}g
          </div>
        </button>

        <button
          type="button"
          className="os-subcard exec-brief-card"
          onClick={() => setActiveSection('projects')}
        >
          <div className="exec-brief-eyebrow">BUILD PIPELINE</div>
          <div className="exec-brief-value tabular">
            {state.projects.length} {state.projects.length === 1 ? 'Project' : 'Projects'}
          </div>
          <div className="exec-brief-meta">
            {openIdeas.length > 0
              ? `Radar: ${openIdeas[0].title}`
              : `${shippedCards} tasks shipped`}
          </div>
        </button>
      </div>
    </article>
  )
}
