import type { JarvisState, NavSectionId } from '../types/jarvis'
import { addDaysIso, getQuarterKey, getTodayIso, getWeekQuarterKey, getWeekStartIso } from './taskDates'

export interface TelemetryMetricRow {
  label: string
  value: string
  tone: 'positive' | 'accent' | 'warning' | 'muted'
}

export interface SystemPillarTelemetry {
  id: 'finance' | 'execution' | 'projects' | 'schedule' | 'knowledge' | 'fitness' | 'nutrition'
  label: string
  systemName: string
  section: NavSectionId
  score: number
  active: boolean
  summary: string
  nextAction: string
  breakdown: TelemetryMetricRow[]
  streakOrCountLabel: string
}

export interface FutureModuleStatus {
  id: 'fitness' | 'nutrition'
  label: string
  section: NavSectionId
  configured: boolean
  detail: string
}

export interface JarvisTelemetrySnapshot {
  overallScore: number
  overallGrade: string
  activePillarsCount: number
  totalTrackablePillars: number
  pillars: SystemPillarTelemetry[]
  futureModules: FutureModuleStatus[]
  accountHealthSummary: string
  winsCount: number
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

export function computeJarvisTelemetry(state: JarvisState): JarvisTelemetrySnapshot {
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)
  const quarterKey = getWeekQuarterKey(weekStartIso) || getQuarterKey(todayIso)

  // ---------------------------------------------------------------------------
  // 1. FINANCES PILLAR
  // ---------------------------------------------------------------------------
  const accountsCount = state.accounts.length
  const totalBalance = state.accounts.reduce((sum, a) => sum + a.balance, 0)
  const billsCount = state.bills.length
  const recurringBillsCount = state.bills.filter((b) => b.isRecurring).length
  const txCount = state.transactions.length
  const txIn = state.transactions
    .filter((t) => t.direction === 'in')
    .reduce((sum, t) => sum + t.amount, 0)
  const txOut = state.transactions
    .filter((t) => t.direction === 'out')
    .reduce((sum, t) => sum + t.amount, 0)
  const goalsCount = state.savingsGoals.length
  const goalsSaved = state.savingsGoals.reduce((sum, g) => sum + g.currentAmount, 0)
  const goalsTarget = state.savingsGoals.reduce((sum, g) => sum + g.targetAmount, 0)
  const goalsRatio = goalsTarget > 0 ? Math.min(1, goalsSaved / goalsTarget) : 0

  const financeActive =
    accountsCount > 0 ||
    billsCount > 0 ||
    txCount > 0 ||
    goalsCount > 0 ||
    state.monthlyBudget > 0

  let financeScore = 0
  if (financeActive) {
    let foundationPts = 0
    if (accountsCount > 0) foundationPts += 15
    if (billsCount > 0) foundationPts += 10

    let cashflowPts = 0
    if (state.monthlyBudget > 0) {
      const spendRatio = state.monthlySpending / state.monthlyBudget
      cashflowPts = spendRatio <= 1 ? 35 : Math.max(8, Math.round(35 * (1 - (spendRatio - 1))))
    } else if (txCount > 0) {
      cashflowPts = txIn >= txOut ? 32 : Math.round(32 * Math.max(0.25, txIn / Math.max(1, txOut)))
    } else if (totalBalance > 0) {
      cashflowPts = 22
    }

    let goalPts = 0
    if (goalsCount > 0) {
      goalPts = 12 + Math.round(28 * goalsRatio)
    } else if (recurringBillsCount > 0) {
      goalPts = 14
    }

    financeScore = clamp100(foundationPts + cashflowPts + goalPts)
  }

  const financeNextAction = !financeActive
    ? 'Add a bank account, bill, or savings goal in Finances'
    : goalsCount === 0
      ? 'Add a Savings Goal to start tracking reserve targets'
      : state.monthlyBudget === 0
        ? 'Set a monthly budget target for full cashflow telemetry'
        : recurringBillsCount === 0
          ? 'Mark recurring bills to keep Calendar cashflow synced'
          : 'Finances fully instrumented — review activity & savings progress'

  const financePillar: SystemPillarTelemetry = {
    id: 'finance',
    label: 'Financial Health',
    systemName: 'Finances',
    section: 'finances',
    score: financeScore,
    active: financeActive,
    summary: !financeActive
      ? 'No accounts, bills, or goals connected yet'
      : `${accountsCount} account${accountsCount === 1 ? '' : 's'} · ${billsCount} bills · ${goalsCount} savings goal${goalsCount === 1 ? '' : 's'}`,
    nextAction: financeNextAction,
    streakOrCountLabel: financeActive ? `${txCount + billsCount} tracked entries` : 'Not configured',
    breakdown: [
      {
        label: 'Accounts Linked',
        value: accountsCount > 0 ? `${accountsCount} ($${Math.round(totalBalance).toLocaleString()})` : 'None yet',
        tone: accountsCount > 0 ? 'positive' : 'muted',
      },
      {
        label: 'Bills Scheduled',
        value: billsCount > 0 ? `${recurringBillsCount} recurring / ${billsCount} total` : 'None yet',
        tone: billsCount > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Savings Progress',
        value:
          goalsCount > 0
            ? `${Math.round(goalsRatio * 100)}% ($${Math.round(goalsSaved).toLocaleString()} / $${Math.round(goalsTarget).toLocaleString()})`
            : 'No goals set',
        tone: goalsRatio >= 0.5 ? 'positive' : goalsCount > 0 ? 'accent' : 'muted',
      },
    ],
  }

  // ---------------------------------------------------------------------------
  // 2. EXECUTION / TASKS PILLAR
  // ---------------------------------------------------------------------------
  const todayTasks = state.priorities.filter(
    (p) => p.scope === 'daily' && (!p.dateIso || p.dateIso === todayIso)
  )
  const todayBig3 = todayTasks.filter((p) => p.isMajor)
  const todayBig3Done = todayBig3.filter((p) => p.completed).length
  const tomorrowBig3 = state.priorities.filter(
    (p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso
  )
  const weekBig3 = state.priorities.filter(
    (p) =>
      p.scope === 'weekly' &&
      p.isMajor &&
      (!p.weekStartIso || p.weekStartIso === weekStartIso)
  )
  const weekBig3Done = weekBig3.filter((p) => p.completed).length
  const quarterObjs = state.priorities.filter(
    (p) => p.scope === 'quarterly' && (!p.quarterKey || p.quarterKey === quarterKey)
  )
  const quarterDone = quarterObjs.filter((p) => p.completed).length
  const totalTasksDone = state.priorities.filter((p) => p.completed).length

  const executionActive = state.priorities.length > 0
  let executionScore = 0
  if (executionActive) {
    const dailySetPts = Math.min(12, todayBig3.length * 4)
    const dailyDonePts =
      todayBig3.length > 0 ? Math.round((todayBig3Done / Math.max(3, todayBig3.length)) * 28) : 0
    const tomorrowPts = Math.round((Math.min(3, tomorrowBig3.length) / 3) * 20)
    const weekSetPts = weekBig3.length > 0 ? 10 : 0
    const weekDonePts =
      weekBig3.length > 0 ? Math.round((weekBig3Done / Math.max(3, weekBig3.length)) * 15) : 0
    const quarterPts =
      quarterObjs.length > 0
        ? 7 + Math.round((quarterDone / quarterObjs.length) * 8)
        : 0
    executionScore = clamp100(
      dailySetPts + dailyDonePts + tomorrowPts + weekSetPts + weekDonePts + quarterPts
    )
  }

  const executionNextAction = !executionActive
    ? 'Lock in your first Daily Top 3 in Tasks'
    : todayBig3.length < 3
      ? `Set ${3 - todayBig3.length} more Daily Big 3 for today`
      : tomorrowBig3.length === 0
        ? 'Plan Tomorrow’s Big 3 tonight on the runway'
        : weekBig3.length === 0
          ? 'Define this week’s Weekly Top 3 priorities'
          : quarterObjs.length === 0
            ? 'Set Quarterly Objectives so weeks stay aligned'
            : 'All 3 execution tiers active — finish today’s Big 3'

  const executionPillar: SystemPillarTelemetry = {
    id: 'execution',
    label: 'Task Execution',
    systemName: 'Tasks',
    section: 'tasks',
    score: executionScore,
    active: executionActive,
    summary: !executionActive
      ? 'No daily, weekly, or quarterly priorities yet'
      : `Today ${todayBig3Done}/${todayBig3.length || 3} · Week ${weekBig3Done}/${weekBig3.length || 3} · ${totalTasksDone} total wins`,
    nextAction: executionNextAction,
    streakOrCountLabel: executionActive ? `${totalTasksDone} completed tasks` : 'Not started',
    breakdown: [
      {
        label: "Today's Big 3",
        value: `${todayBig3Done} / ${todayBig3.length || 3} done`,
        tone: todayBig3Done === 3 ? 'positive' : todayBig3.length > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Tomorrow Lookahead',
        value: `${tomorrowBig3.length} / 3 planned`,
        tone: tomorrowBig3.length === 3 ? 'positive' : tomorrowBig3.length > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Weekly & Quarterly',
        value: `W: ${weekBig3Done}/${weekBig3.length || 3} · Q: ${quarterDone}/${quarterObjs.length || 3}`,
        tone: weekBig3Done > 0 || quarterDone > 0 ? 'positive' : weekBig3.length > 0 || quarterObjs.length > 0 ? 'accent' : 'muted',
      },
    ],
  }

  // ---------------------------------------------------------------------------
  // 3. PROJECTS PILLAR
  // ---------------------------------------------------------------------------
  const projectsCount = state.projects.length
  const activeProjectsCount = state.projects.filter(
    (p) => p.status === 'Active' || p.status === 'Completed'
  ).length
  const avgProjectProgress =
    projectsCount > 0
      ? Math.round(
          state.projects.reduce((sum, p) => sum + p.progress, 0) / projectsCount
        )
      : 0
  const allBoardTasks = state.projects.flatMap((p) => p.boardTasks)
  const doneBoardTasks = allBoardTasks.filter((t) => t.column === 'done').length
  const allMilestones = state.projects.flatMap((p) => p.milestones)
  const doneMilestones = allMilestones.filter((m) => m.completed).length
  const openIdeas = allBoardTasks.filter(
    (t) => t.column === 'ideas' && !t.radarDismissed
  ).length

  const projectsActive = projectsCount > 0
  let projectsScore = 0
  if (projectsActive) {
    const setupPts = Math.min(25, projectsCount * 10 + (activeProjectsCount > 0 ? 5 : 0))
    const progressPts = Math.round(avgProjectProgress * 0.4)
    const boardPts =
      allBoardTasks.length > 0
        ? Math.round((doneBoardTasks / allBoardTasks.length) * 20)
        : 0
    const milestonePts =
      allMilestones.length > 0
        ? Math.round((doneMilestones / allMilestones.length) * 15)
        : 0
    projectsScore = clamp100(setupPts + progressPts + boardPts + milestonePts)
  }

  const projectsNextAction = !projectsActive
    ? 'Create a Project workspace for your primary build'
    : allBoardTasks.length === 0
      ? 'Add tasks or ideas onto your project board'
      : openIdeas > 0
        ? `Review ${openIdeas} queued idea${openIdeas === 1 ? '' : 's'} in your Action Radar`
        : 'Keep shipping board cards and milestones'

  const projectsPillar: SystemPillarTelemetry = {
    id: 'projects',
    label: 'Project Momentum',
    systemName: 'Projects',
    section: 'projects',
    score: projectsScore,
    active: projectsActive,
    summary: !projectsActive
      ? 'No project workspaces created yet'
      : `${projectsCount} workspace${projectsCount === 1 ? '' : 's'} · ${avgProjectProgress}% avg progress · ${doneBoardTasks}/${allBoardTasks.length} cards done`,
    nextAction: projectsNextAction,
    streakOrCountLabel: projectsActive ? `${doneBoardTasks} cards shipped` : 'No workspaces',
    breakdown: [
      {
        label: 'Workspaces & Avg %',
        value: projectsCount > 0 ? `${projectsCount} active (${avgProjectProgress}%)` : 'None yet',
        tone: avgProjectProgress >= 50 ? 'positive' : projectsCount > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Board Throughput',
        value:
          allBoardTasks.length > 0
            ? `${doneBoardTasks} / ${allBoardTasks.length} cards done`
            : 'No cards yet',
        tone: doneBoardTasks > 0 ? 'positive' : 'muted',
      },
      {
        label: 'Milestones Hit',
        value:
          allMilestones.length > 0
            ? `${doneMilestones} / ${allMilestones.length} complete`
            : 'None set',
        tone: doneMilestones > 0 ? 'positive' : 'muted',
      },
    ],
  }

  // ---------------------------------------------------------------------------
  // 4. SCHEDULE & PREPAREDNESS (CALENDAR) PILLAR
  // ---------------------------------------------------------------------------
  const eventsCount = state.responsibilities.length
  const reviewedCount = state.responsibilities.filter((r) => r.status === 'reviewed').length
  const next3DayIsos = [todayIso, tomorrowIso, addDaysIso(todayIso, 2)]
  const aheadPlannedDays = next3DayIsos.filter((iso) =>
    state.priorities.some((p) => p.scope === 'daily' && p.isMajor && p.dateIso === iso)
  ).length
  const hasCalendarBills = recurringBillsCount > 0 || billsCount > 0

  const scheduleActive = eventsCount > 0 || aheadPlannedDays > 0 || hasCalendarBills
  let scheduleScore = 0
  if (scheduleActive) {
    const eventsPts = Math.min(30, eventsCount * 10)
    const billSyncPts = recurringBillsCount > 0 ? 20 : billsCount > 0 ? 10 : 0
    const lookaheadPts = Math.round((aheadPlannedDays / 3) * 35)
    const reviewPts =
      eventsCount > 0 ? Math.round((reviewedCount / eventsCount) * 15) : 0
    scheduleScore = clamp100(eventsPts + billSyncPts + lookaheadPts + reviewPts)
  }

  const scheduleNextAction = !scheduleActive
    ? 'Schedule an appointment, deadline, or ahead-of-time Big 3'
    : aheadPlannedDays < 2
      ? 'Pre-plan Big 3 for Tomorrow & upcoming days'
      : eventsCount === 0
        ? 'Add key appointments or deadlines onto Calendar'
        : 'Upcoming schedule & recurring bills synced'

  const schedulePillar: SystemPillarTelemetry = {
    id: 'schedule',
    label: 'Schedule Readiness',
    systemName: 'Calendar',
    section: 'calendar',
    score: scheduleScore,
    active: scheduleActive,
    summary: !scheduleActive
      ? 'No events, deadlines, or pre-planned days yet'
      : `${eventsCount} scheduled · ${aheadPlannedDays}/3 near-term days mapped · ${recurringBillsCount} auto-bills`,
    nextAction: scheduleNextAction,
    streakOrCountLabel: scheduleActive ? `${aheadPlannedDays}/3 days mapped` : 'Clear runway',
    breakdown: [
      {
        label: 'Calendar Entries',
        value: eventsCount > 0 ? `${eventsCount} (${reviewedCount} reviewed)` : 'None yet',
        tone: eventsCount > 0 ? 'accent' : 'muted',
      },
      {
        label: '3-Day Runway Set',
        value: `${aheadPlannedDays} / 3 days with Big 3`,
        tone: aheadPlannedDays >= 2 ? 'positive' : aheadPlannedDays > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Synced Auto-Bills',
        value: recurringBillsCount > 0 ? `${recurringBillsCount} synced monthly` : 'None synced',
        tone: recurringBillsCount > 0 ? 'positive' : 'muted',
      },
    ],
  }

  // ---------------------------------------------------------------------------
  // 5. KNOWLEDGE & IDEAS (NOTES) PILLAR
  // ---------------------------------------------------------------------------
  const notesCount = state.notes.length
  const pinnedNotes = state.notes.filter((n) => n.pinned).length
  const taggedNotes = state.notes.filter((n) => (n.tags?.length ?? 0) > 0).length
  const richOrLongNotes = state.notes.filter(
    (n) =>
      n.body.trim().split(/\s+/).filter(Boolean).length >= 15 ||
      Boolean(n.richHtml && n.richHtml.includes('data-note-todo'))
  ).length

  const knowledgeActive = notesCount > 0
  let knowledgeScore = 0
  if (knowledgeActive) {
    const volumePts = Math.min(35, notesCount * 8)
    const orgPts =
      Math.round((pinnedNotes / notesCount) * 15) +
      Math.round((taggedNotes / notesCount) * 20)
    const depthPts = Math.round((richOrLongNotes / notesCount) * 30)
    knowledgeScore = clamp100(volumePts + orgPts + depthPts)
  }

  const knowledgeNextAction = !knowledgeActive
    ? 'Capture your first note, idea, or checklist in Notes & Ideas'
    : taggedNotes === 0
      ? 'Add #tags or pin your most important notes'
      : 'Knowledge vault active — link ideas into Tasks or Projects'

  const knowledgePillar: SystemPillarTelemetry = {
    id: 'knowledge',
    label: 'Knowledge Capture',
    systemName: 'Notes & Ideas',
    section: 'notes',
    score: knowledgeScore,
    active: knowledgeActive,
    summary: !knowledgeActive
      ? 'No notes or ideas captured yet'
      : `${notesCount} note${notesCount === 1 ? '' : 's'} · ${taggedNotes} tagged · ${pinnedNotes} pinned`,
    nextAction: knowledgeNextAction,
    streakOrCountLabel: knowledgeActive ? `${notesCount} saved notes` : 'Empty vault',
    breakdown: [
      {
        label: 'Saved Vault',
        value: notesCount > 0 ? `${notesCount} notes (${pinnedNotes} pinned)` : '0 notes',
        tone: notesCount > 0 ? 'positive' : 'muted',
      },
      {
        label: 'Tagged & Organized',
        value: notesCount > 0 ? `${taggedNotes} / ${notesCount} with #tags` : '—',
        tone: taggedNotes > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Developed Depth',
        value: notesCount > 0 ? `${richOrLongNotes} rich / detailed` : '—',
        tone: richOrLongNotes > 0 ? 'positive' : 'muted',
      },
    ],
  }

  // ---------------------------------------------------------------------------
  // 6 & 7. HEALTH & FITNESS + NUTRITION (ACTIVE ONCE CONFIGURED)
  // ---------------------------------------------------------------------------
  const fitnessActive =
    state.workouts.length > 0 ||
    state.equipment.length > 0 ||
    state.workoutLogs.length > 0 ||
    state.weightLogs.length > 0

  const sessionsThisWeek = state.workoutLogs.filter(
    (l) => getWeekStartIso(l.dateIso) === weekStartIso
  ).length
  const targetDays = state.fitnessProfile.trainingDaysPerWeek

  let fitnessScore = 0
  if (fitnessActive) {
    const planPts = state.workouts.length > 0 ? 30 : 10
    const eqPts = state.equipment.length > 0 ? 15 : 10
    const weekConsistencyPts = Math.round(
      (Math.min(targetDays, sessionsThisWeek) / Math.max(1, targetDays)) * 40
    )
    const logHistoryPts = Math.min(15, state.workoutLogs.length * 5)
    fitnessScore = clamp100(planPts + eqPts + weekConsistencyPts + logHistoryPts)
  }

  const fitnessPillar: SystemPillarTelemetry = {
    id: 'fitness',
    label: 'Physical Training',
    systemName: 'Health & Fitness',
    section: 'fitness',
    score: fitnessScore,
    active: fitnessActive,
    summary: !fitnessActive
      ? 'Set equipment or generate a beginner workout plan'
      : `${sessionsThisWeek}/${targetDays} sessions this week · ${state.workoutLogs.length} total logs`,
    nextAction:
      state.workouts.length === 0
        ? 'Generate your starter beginner split in Health & Fitness'
        : sessionsThisWeek < targetDays
          ? `Log ${targetDays - sessionsThisWeek} more session this week`
          : 'Weekly training target hit — maintain progression',
    streakOrCountLabel: fitnessActive ? `${state.workoutLogs.length} workouts` : 'Not started',
    breakdown: [
      {
        label: 'This Week',
        value: `${sessionsThisWeek} / ${targetDays} sessions`,
        tone: sessionsThisWeek >= targetDays ? 'positive' : sessionsThisWeek > 0 ? 'accent' : 'muted',
      },
      {
        label: 'Equipment & Split',
        value: `${state.workouts.length} days · ${state.equipment.length || 'BW'} gear`,
        tone: state.workouts.length > 0 ? 'positive' : 'muted',
      },
      {
        label: 'Total Logs',
        value: `${state.workoutLogs.length} recorded`,
        tone: state.workoutLogs.length > 0 ? 'accent' : 'muted',
      },
    ],
  }

  const nutritionActive = state.meals.length > 0 || state.nutritionTargets.calories > 0
  const planMeals = state.meals.filter((m) => m.isPlanTemplate)
  const todayMeals = state.meals.filter(
    (m) => !m.isPlanTemplate && (!m.dateIso || m.dateIso === todayIso)
  )
  const todayProtein = todayMeals.reduce((s, m) => s + m.protein, 0)
  const proteinRatio =
    state.nutritionTargets.protein > 0
      ? Math.min(1, todayProtein / state.nutritionTargets.protein)
      : 0

  let nutritionScore = 0
  if (nutritionActive) {
    const targetPts = state.nutritionTargets.calories > 0 ? 30 : 0
    const blueprintPts = planMeals.length > 0 ? 30 : 0
    const intakePts = todayMeals.length > 0 ? 15 + Math.round(proteinRatio * 25) : 0
    nutritionScore = clamp100(targetPts + blueprintPts + intakePts)
  }

  const nutritionPillar: SystemPillarTelemetry = {
    id: 'nutrition',
    label: 'Nutrition & Fuel',
    systemName: 'Nutrition',
    section: 'nutrition',
    score: nutritionScore,
    active: nutritionActive,
    summary: !nutritionActive
      ? 'Sync targets and build your daily meal plan'
      : `${planMeals.length} meal plan templates · ${todayProtein}g protein logged today`,
    nextAction:
      state.nutritionTargets.calories === 0
        ? 'Sync your recommended calories & protein from Fitness'
        : planMeals.length === 0
          ? 'Add 3–4 staple meals to your Daily Meal Plan'
          : 'Log planned meals today and prep your grocery list',
    streakOrCountLabel: nutritionActive ? `${planMeals.length} planned meals` : 'Not started',
    breakdown: [
      {
        label: 'Daily Targets',
        value:
          state.nutritionTargets.calories > 0
            ? `${state.nutritionTargets.calories} kcal / ${state.nutritionTargets.protein}g P`
            : 'Not synced',
        tone: state.nutritionTargets.calories > 0 ? 'positive' : 'muted',
      },
      {
        label: 'Meal Blueprint',
        value: `${planMeals.length} saved staples`,
        tone: planMeals.length > 0 ? 'accent' : 'muted',
      },
      {
        label: "Today's Protein",
        value: `${todayProtein}g logged`,
        tone: proteinRatio >= 0.75 ? 'positive' : todayProtein > 0 ? 'accent' : 'muted',
      },
    ],
  }

  const pillars = [
    financePillar,
    executionPillar,
    projectsPillar,
    schedulePillar,
    knowledgePillar,
    ...(fitnessActive ? [fitnessPillar] : []),
    ...(nutritionActive ? [nutritionPillar] : []),
  ]

  const activePillars = pillars.filter((p) => p.active)
  const overallScore =
    activePillars.length > 0
      ? Math.round(
          activePillars.reduce((sum, p) => sum + p.score, 0) / activePillars.length
        )
      : 0

  const overallGrade =
    activePillars.length === 0
      ? 'Seeded'
      : overallScore >= 85
        ? 'Peak Alignment'
        : overallScore >= 65
          ? 'Strong Momentum'
          : overallScore >= 40
            ? 'Building Traction'
            : 'Calibrating'

  // Unconfigured modules (promoted into live pillars as soon as configured)
  const futureModules: FutureModuleStatus[] = [
    ...(!fitnessActive
      ? [
          {
            id: 'fitness' as const,
            label: 'Health & Fitness',
            section: 'fitness' as const,
            configured: false,
            detail: 'Ready when you set equipment or build a beginner split',
          },
        ]
      : []),
    ...(!nutritionActive
      ? [
          {
            id: 'nutrition' as const,
            label: 'Nutrition',
            section: 'nutrition' as const,
            configured: false,
            detail: 'Ready when you sync macro targets or save a meal plan',
          },
        ]
      : []),
  ]

  const winsCount =
    totalTasksDone +
    doneBoardTasks +
    doneMilestones +
    state.workoutLogs.length +
    state.savingsGoals.filter((g) => g.status === 'completed').length

  const accountHealthSummary =
    activePillars.length === 0
      ? 'Fresh OS canvas — add items in Finances, Tasks, Projects, Calendar, or Notes to generate live telemetry.'
      : `Live average across ${activePillars.length} of ${pillars.length} active OS systems (${winsCount} completed wins recorded).`

  return {
    overallScore,
    overallGrade,
    activePillarsCount: activePillars.length,
    totalTrackablePillars: pillars.length,
    pillars,
    futureModules,
    accountHealthSummary,
    winsCount,
  }
}
