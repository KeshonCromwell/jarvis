import type { JarvisContextValue } from '../store/useJarvis'
import type { JarvisState, NavSectionId, PriorityItem } from '../types/jarvis'
import {
  buildStarterSplitForEquipment,
  calculateRecommendedNutrition,
  getProgressionAdvice,
  GOAL_METADATA,
} from './fitnessEngine'
import { computeJarvisTelemetry } from './jarvisTelemetry'
import { addDaysIso, getTodayIso, getWeekStartIso } from './taskDates'

export type JarvisActions = Pick<
  JarvisContextValue,
  | 'setActiveSection'
  | 'addPriority'
  | 'addNote'
  | 'addEquipment'
  | 'setWorkoutsSplit'
  | 'addTransaction'
  | 'addResponsibility'
>

export interface AssistantTurnResult {
  reply: string
  executedActions: string[]
  providerLabel: string
}

function inferDomain(text: string): PriorityItem['domain'] {
  const l = text.toLowerCase()
  if (/(money|bill|pay|bank|tax|budget|invoice|invest|client|revenue|sales)/.test(l)) {
    return 'Finance'
  }
  if (/(workout|gym|lift|run|sleep|meal|protein|doctor|health|stretch|walk)/.test(l)) {
    return 'Health'
  }
  if (/(job|resume|interview|career|meeting|skill|pitch)/.test(l)) {
    return 'Career'
  }
  if (/(app|code|build|design|launch|ship|project|website|jarvis)/.test(l)) {
    return 'Project'
  }
  return 'Personal'
}

function formatShortDue(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
    new Date(y, (m || 1) - 1, d || 1)
  )
}

function buildOsSystemContext(state: JarvisState): string {
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const telemetry = computeJarvisTelemetry(state)
  const name = state.settings.operatorName?.trim() || 'Keshon'

  const todayBig3 = state.priorities
    .filter((p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso))
    .map((p) => `${p.completed ? '[DONE]' : '[OPEN]'} ${p.title}`)
  const tomorrowBig3 = state.priorities
    .filter((p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso)
    .map((p) => p.title)

  const totalCash = state.accounts.reduce((s, a) => s + a.balance, 0)
  const recNutrition = calculateRecommendedNutrition(state.fitnessProfile)

  const researchNotes = state.notes
    .filter(
      (n) =>
        n.category === 'Research' ||
        (n.tags ?? []).some((t) => /research|study|book|workout|wealth|health/i.test(t))
    )
    .slice(0, 8)
    .map((n) => `### ${n.title} [${n.category}]\n${n.body.slice(0, 750)}`)
    .join('\n\n')

  return `You are J.A.R.V.I.S., an ultra-sharp, calm, concise British chief-of-staff AI assisting ${name}.
Speak concisely (2-5 crisp sentences unless building a detailed plan). Address ${name} naturally without cartoonish fluff.

LIVE OS TELEMETRY (${todayIso}):
- Overall OS Score: ${telemetry.overallScore}/100 (${telemetry.overallGrade})
- Today's Big 3: ${todayBig3.length ? todayBig3.join('; ') : 'None set yet'}
- Tomorrow's Big 3: ${tomorrowBig3.length ? tomorrowBig3.join('; ') : 'None planned yet'}
- Liquid Cash Across ${state.accounts.length} Accounts: $${totalCash.toLocaleString()} | Monthly Budget: $${state.monthlyBudget} | Recurring Bills: ${state.bills.filter((b) => b.isRecurring).length}
- Fitness Goal: ${GOAL_METADATA[state.fitnessProfile.goal].label} (${state.fitnessProfile.trainingDaysPerWeek} days/wk) | Bodyweight: ${state.fitnessProfile.bodyweightLbs ?? 'unset'} lbs | Equipment: ${state.equipment.length ? state.equipment.join(', ') : 'Bodyweight only'} | Workouts logged: ${state.workoutLogs.length}
- Nutrition Targets: ${recNutrition.calories} kcal, ${recNutrition.protein}g P, ${recNutrition.carbs}g C, ${recNutrition.fats}g F | Meal blueprints: ${state.meals.filter((m) => m.isPlanTemplate).length} | Weekly food budget: $${state.fitnessProfile.weeklyGroceryBudget ?? 'unset'}
- Active Projects: ${state.projects.map((p) => `${p.name} (${p.progress}%)`).join(', ') || 'None'}

SAVED RESEARCH & BOOK NOTES:
${researchNotes || 'No Research notes uploaded yet.'}

OPTIONAL ACTION TAGS (emit on their own line ONLY when the user clearly asks you to save or update something in their OS):
[[ADD_TODAY_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_TOMORROW_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_WEEKLY_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_EQUIPMENT|<equipment name>]]
[[BUILD_WORKOUT_PLAN]]
[[ADD_NOTE|<title>|<Quick Note|Idea|Research|Saved Link>|<body>]]`
}

function executeModelActionTags(
  rawText: string,
  state: JarvisState,
  actions: JarvisActions
): { cleanText: string; executed: string[] } {
  const executed: string[] = []
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)

  const cleaned = rawText
    .replace(/\[\[([A-Z_]+)(?:\|([^\]]*))?\]\]/g, (_match, cmd: string, argsRaw: string = '') => {
      const parts = argsRaw.split('|').map((s) => s.trim())
      if (cmd === 'ADD_TODAY_PRIORITY' && parts[0]) {
        const domain = (parts[1] as PriorityItem['domain']) || inferDomain(parts[0])
        const majorCount = state.priorities.filter(
          (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
        ).length
        actions.addPriority(parts[0], domain, 'daily', majorCount < 3, todayIso)
        executed.push(`Added Today priority: ${parts[0]}`)
      } else if (cmd === 'ADD_TOMORROW_PRIORITY' && parts[0]) {
        const domain = (parts[1] as PriorityItem['domain']) || inferDomain(parts[0])
        const majorCount = state.priorities.filter(
          (p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso
        ).length
        actions.addPriority(parts[0], domain, 'daily', majorCount < 3, tomorrowIso)
        executed.push(`Added Tomorrow priority: ${parts[0]}`)
      } else if (cmd === 'ADD_WEEKLY_PRIORITY' && parts[0]) {
        const domain = (parts[1] as PriorityItem['domain']) || inferDomain(parts[0])
        const weekMajor = state.priorities.filter(
          (p) => p.scope === 'weekly' && p.isMajor && p.weekStartIso === weekStartIso
        ).length
        actions.addPriority(parts[0], domain, 'weekly', weekMajor < 3, undefined, {
          weekStartIso,
        })
        executed.push(`Added Weekly priority: ${parts[0]}`)
      } else if (cmd === 'ADD_EQUIPMENT' && parts[0]) {
        actions.addEquipment(parts[0])
        executed.push(`Added equipment: ${parts[0]}`)
      } else if (cmd === 'BUILD_WORKOUT_PLAN') {
        const split = buildStarterSplitForEquipment(
          state.equipment,
          state.fitnessProfile.trainingDaysPerWeek
        )
        actions.setWorkoutsSplit(split)
        executed.push(`Built ${split.length}-day workout split`)
      } else if (cmd === 'ADD_NOTE' && parts[0]) {
        const cat = (['Quick Note', 'Idea', 'Research', 'Saved Link'].includes(parts[1])
          ? parts[1]
          : 'Research') as 'Quick Note' | 'Idea' | 'Research' | 'Saved Link'
        actions.addNote({
          title: parts[0],
          category: cat,
          body: parts[2] || parts[0],
        })
        executed.push(`Saved ${cat}: ${parts[0]}`)
      }
      return ''
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return { cleanText: cleaned, executed }
}

/**
 * Deterministic direct command parser so Keshon can issue real OS mutations
 * immediately even before plugging in an external LLM.
 */
function tryDirectOsExecution(
  prompt: string,
  state: JarvisState,
  actions: JarvisActions
): { reply: string; executed: string[] } | null {
  const raw = prompt.trim()
  const q = raw.toLowerCase()
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)
  const address = state.settings.operatorName?.trim() || 'sir'

  // 1. Add Tomorrow / Today / Weekly Priority
  const prioMatch = raw.match(
    /^(?:please\s+)?(?:add|set|create|put|make)\s+(?:(today'?s?|tomorrow'?s?|next day|weekly|this week'?s?)\s+)?(?:top\s*3\s+|big\s*3\s+)?(?:priority|priorities|task|goal)(?:\s*(?::|to|for|as))?\s+(.+)$/i
  )
  if (prioMatch) {
    const scopeToken = (prioMatch[1] ?? '').toLowerCase()
    const title = prioMatch[2].replace(/^["']|["']$/g, '').trim()
    if (title) {
      const domain = inferDomain(title)
      if (scopeToken.includes('week')) {
        const majorCount = state.priorities.filter(
          (p) => p.scope === 'weekly' && p.isMajor && p.weekStartIso === weekStartIso
        ).length
        actions.addPriority(title, domain, 'weekly', majorCount < 3, undefined, { weekStartIso })
        return {
          reply: `Done, ${address}. Added "${title}" to this week's ${majorCount < 3 ? 'Top 3 priorities' : 'backlog'}.`,
          executed: [`Weekly priority: ${title}`],
        }
      }
      const isTomorrow = scopeToken.includes('tomorrow') || scopeToken.includes('next')
      const targetIso = isTomorrow ? tomorrowIso : todayIso
      const majorCount = state.priorities.filter(
        (p) => p.scope === 'daily' && p.isMajor && (p.dateIso === targetIso || (!p.dateIso && !isTomorrow))
      ).length
      actions.addPriority(title, domain, 'daily', majorCount < 3, targetIso)
      return {
        reply: `Right away, ${address}. Locked in "${title}" for ${isTomorrow ? "tomorrow's" : "today's"} ${majorCount < 3 ? 'Big 3' : 'task list'}.`,
        executed: [`${isTomorrow ? 'Tomorrow' : 'Today'} task: ${title}`],
      }
    }
  }

  // 2. Add Equipment
  const eqMatch = raw.match(
    /^(?:add|i have|i bought|got)\s+(?:new\s+)?(?:equipment|gear)\s*(?::|\s)\s*(.+)$/i
  )
  if (eqMatch && eqMatch[1].trim()) {
    const eq = eqMatch[1].trim()
    actions.addEquipment(eq)
    return {
      reply: `Added "${eq}" to your equipment inventory, ${address}. Tell me to "build my workout plan" anytime you want your split updated around your new gear.`,
      executed: [`Equipment: ${eq}`],
    }
  }

  // 3. Build / Generate Workout Plan
  if (/(build|generate|create|update|adapt)\s+(?:my\s+|a\s+)?(?:beginner\s+)?workout(?:\s+plan|\s+split)?/i.test(raw)) {
    const split = buildStarterSplitForEquipment(
      state.equipment,
      state.fitnessProfile.trainingDaysPerWeek
    )
    actions.setWorkoutsSplit(split)
    const eqList = state.equipment.length > 0 ? state.equipment.join(', ') : 'bodyweight'
    return {
      reply: `Done, ${address}. Built a ${split.length}-day progressive beginner plan calibrated around ${eqList} (${split.map((s) => `${s.weekday}: ${s.day}`).join('; ')}).`,
      executed: [`Generated ${split.length}-day workout split`],
    }
  }

  // 4. Log Expense or Income
  const txMatch = raw.match(
    /^(?:log|add|record)?\s*(expense|spent|paid|income|earned|received)\s+\$?(\d+(?:\.\d{1,2})?)\s*(?:on|for|from)?\s*(.*)$/i
  )
  if (txMatch) {
    const verb = txMatch[1].toLowerCase()
    const amount = Number(txMatch[2])
    const note = txMatch[3]?.trim() || (verb === 'income' || verb === 'earned' || verb === 'received' ? 'Income' : 'General expense')
    const direction = verb === 'income' || verb === 'earned' || verb === 'received' ? 'in' : 'out'
    const primaryAccount = state.accounts[0]
    if (amount > 0) {
      actions.addTransaction(
        {
          accountId: primaryAccount?.id ?? 'cash-ledger',
          direction,
          amount,
          description: note,
          category: direction === 'in' ? 'Income' : 'Living',
          date: todayIso,
        },
        Boolean(primaryAccount)
      )
      return {
        reply: `Recorded ${direction === 'in' ? 'income' : 'expense'} of $${amount.toLocaleString()} for "${note}"${primaryAccount ? ` on ${primaryAccount.name}` : ''}.`,
        executed: [`${direction === 'in' ? '+' : '-'}$${amount} ${note}`],
      }
    }
  }

  // 5. Save Research Note / Quick Note
  const noteMatch = raw.match(/^(?:save\s+)?(research|note|idea)\s*(?::|-)\s*(.+)$/is)
  if (noteMatch && noteMatch[2].trim()) {
    const kind = noteMatch[1].toLowerCase()
    const body = noteMatch[2].trim()
    const category =
      kind === 'research' ? 'Research' : kind === 'idea' ? 'Idea' : 'Quick Note'
    const firstLine = body.split(/[.:\n]/)[0].slice(0, 48).trim() || category
    actions.addNote({
      title: firstLine,
      category,
      body,
    })
    return {
      reply: `Saved to your ${category} vault under "${firstLine}", ${address}. I will reference it in future briefings and plans.`,
      executed: [`Saved ${category}: ${firstLine}`],
    }
  }

  // 5b. Schedule Calendar Entry
  const schedMatch = raw.match(/^(?:schedule|remind me|add event|book)\s+(.+?)(?:\s+(today|tomorrow))?$/i)
  if (schedMatch && schedMatch[1].trim()) {
    const title = schedMatch[1].trim()
    const whenToken = (schedMatch[2] ?? '').toLowerCase()
    const targetIso = whenToken === 'tomorrow' ? tomorrowIso : todayIso
    actions.addResponsibility({
      title,
      type: 'event',
      isoDate: targetIso,
      dateLabel: formatShortDue(targetIso),
      timeOrAmount: 'Scheduled',
      isMajor: false,
      status: 'upcoming',
      linkedSystem: 'Calendar',
    })
    return {
      reply: `Scheduled "${title}" for ${formatShortDue(targetIso)} on your Calendar, ${address}.`,
      executed: [`Scheduled: ${title} (${formatShortDue(targetIso)})`],
    }
  }

  // 6. Navigation shortcut
  const navMap: Array<{ pattern: RegExp; section: NavSectionId; label: string }> = [
    { pattern: /^(?:open|go to|show)\s+(?:home|command center)/i, section: 'home', label: 'Command Center' },
    { pattern: /^(?:open|go to|show)\s+financ/i, section: 'finances', label: 'Finances' },
    { pattern: /^(?:open|go to|show)\s+calendar/i, section: 'calendar', label: 'Calendar' },
    { pattern: /^(?:open|go to|show)\s+project/i, section: 'projects', label: 'Projects' },
    { pattern: /^(?:open|go to|show)\s+note/i, section: 'notes', label: 'Notes & Ideas' },
    { pattern: /^(?:open|go to|show)\s+task/i, section: 'tasks', label: 'Tasks' },
    { pattern: /^(?:open|go to|show)\s+(?:health|fitness|workout)/i, section: 'fitness', label: 'Health & Fitness' },
    { pattern: /^(?:open|go to|show)\s+nutri|meal/i, section: 'nutrition', label: 'Nutrition' },
    { pattern: /^(?:open|go to|show)\s+setting/i, section: 'settings', label: 'Settings' },
  ]
  for (const nav of navMap) {
    if (nav.pattern.test(q)) {
      actions.setActiveSection(nav.section)
      return {
        reply: `Opening ${nav.label}, ${address}.`,
        executed: [`Navigated to ${nav.label}`],
      }
    }
  }

  return null
}

export function generateLocalJarvisReply(prompt: string, state: JarvisState): string {
  const q = prompt.toLowerCase().trim()
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)
  const telemetry = computeJarvisTelemetry(state)
  const address = state.settings.operatorName?.trim() || 'sir'

  const researchNotes = state.notes.filter(
    (n) =>
      n.category === 'Research' ||
      (n.tags ?? []).some((t) => /research|study|book|workout|wealth/i.test(t))
  )

  if (/^(hi|hello|hey|good morning|good evening|good afternoon|jarvis|wake up|you up|are you there|morning briefing|brief me)\b/.test(q)) {
    const todayBig3 = state.priorities.filter(
      (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
    )
    const remaining = todayBig3.filter((p) => !p.completed).length
    const totalBal = state.accounts.reduce((s, a) => s + a.balance, 0)
    return `Good to have you here, ${address}. Today you have ${remaining} of ${todayBig3.length || 3} Big 3 priorities remaining, $${totalBal.toLocaleString()} across connected accounts, and ${telemetry.winsCount} completed milestones. Tell me to add tomorrow's priorities, log an expense, or summarize any workspace.`
  }

  if (/(workout|fitness|exercise|equip|gym|lift|muscle|train|split)/.test(q)) {
    const eq =
      state.equipment.length > 0 ? state.equipment.join(', ') : 'bodyweight only for the moment'
    const goal = GOAL_METADATA[state.fitnessProfile.goal]
    const splitSummary =
      state.workouts.length > 0
        ? state.workouts
            .map((w) => {
              const adv = getProgressionAdvice(w, state.workoutLogs)
              return `${w.weekday ? `${w.weekday}, ` : ''}${w.day}: ${adv.headline}`
            })
            .join('\n')
        : 'Say "build my workout plan" right here and I will create a beginner split around your equipment immediately.'

    const researchHint =
      researchNotes.length > 0
        ? ` Indexing ${researchNotes.length} saved research note(s).`
        : ''

    return `Your training target is ${goal.shortTag} at ${state.fitnessProfile.trainingDaysPerWeek} days per week using ${eq}, with ${state.workoutLogs.length} sessions logged.${researchHint}\n\n${splitSummary}`
  }

  if (/(meal|food|eat|nutri|macro|protein|calorie|kcal|grocery|shop|diet)/.test(q)) {
    const rec = calculateRecommendedNutrition(state.fitnessProfile)
    const planMeals = state.meals.filter((m) => m.isPlanTemplate)
    const todayMeals = state.meals.filter(
      (m) => !m.isPlanTemplate && (!m.dateIso || m.dateIso === todayIso)
    )
    const dailyPlanCost = planMeals.reduce((s, m) => s + (m.estCost ?? 0), 0)
    const budgetNote = state.fitnessProfile.weeklyGroceryBudget
      ? `Against your $${state.fitnessProfile.weeklyGroceryBudget} weekly food budget, your current plan runs roughly $${(dailyPlanCost * 7).toFixed(0)} per week.`
      : 'Set a weekly food budget in Nutrition whenever you want grocery cost tracked.'

    return `Your nutrition baseline calls for ${rec.calories} calories and ${rec.protein} grams of protein daily (${rec.carbs}g carbs, ${rec.fats}g fats). You have ${planMeals.length} meal templates saved and ${todayMeals.length} meals logged today. ${budgetNote}`
  }

  if (/(task|priorit|big 3|today|tomorrow|week|quarter|schedule|calendar|plan)/.test(q)) {
    const todayBig3 = state.priorities.filter(
      (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
    )
    const tomorrowBig3 = state.priorities.filter(
      (p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso
    )
    const weekBig3 = state.priorities.filter(
      (p) =>
        p.scope === 'weekly' &&
        p.isMajor &&
        (!p.weekStartIso || p.weekStartIso === weekStartIso)
    )

    const todayList =
      todayBig3.length > 0
        ? todayBig3
            .map((p, i) => `Priority ${i + 1}: ${p.title}${p.completed ? ' (completed)' : ''}.`)
            .join('\n')
        : 'No Top 3 locked in for today yet. Say "add priority <task>" to set one now.'

    return `${todayList}\n\nTomorrow has ${tomorrowBig3.length} of 3 priorities planned, this week is ${weekBig3.filter((w) => w.completed).length} of ${weekBig3.length || 3}, and ${state.responsibilities.length} upcoming calendar events are scheduled.`
  }

  if (/(money|financ|bank|account|bill|spend|budget|saving|cash)/.test(q)) {
    const totalBal = state.accounts.reduce((s, a) => s + a.balance, 0)
    const recurringCount = state.bills.filter((b) => b.isRecurring).length
    const recurringTotal = state.bills
      .filter((b) => b.isRecurring)
      .reduce((s, b) => s + b.amount, 0)

    return `You currently track ${state.accounts.length} accounts totaling $${totalBal.toLocaleString()}, with ${recurringCount} recurring monthly bills totaling $${recurringTotal.toLocaleString()} synced to Calendar and ${state.savingsGoals.length} active savings goals.`
  }

  if (/(research|book|study|note|knowledge)/.test(q)) {
    if (researchNotes.length === 0) {
      return `Your Research vault is empty right now, ${address}. Paste studies, books, or excerpts into Notes & Ideas under the Research category, or say "research: <text>" right here, and I will index them into my planning context.`
    }
    return `You have ${researchNotes.length} Research notes indexed (${researchNotes.map((r) => r.title).join(', ')}). Connect Ollama or OpenAI in Settings whenever you want deep synthesis across all saved studies.`
  }

  if (/(project|idea|status|overview|health|summary|score)/.test(q)) {
    const openIdeas = state.projects.reduce(
      (sum, p) => sum + p.boardTasks.filter((t) => t.column === 'ideas' && !t.radarDismissed).length,
      0
    )
    return `System status is ${telemetry.overallGrade} at ${telemetry.overallScore} out of 100 across ${telemetry.activePillarsCount} active systems, with ${telemetry.winsCount} completed wins. You have ${state.projects.length} projects (${openIdeas} ideas in Action Radar) and ${state.notes.length} notes saved.`
  }

  return `I am operating in local command mode, ${address}. You can command me directly — for example "add tomorrow priority ...", "log expense $25 lunch", "add equipment Dumbbells", "build workout plan", or "research: ..." — or connect a local Ollama / OpenAI model in Settings for open conversation.`
}

export async function runJarvisCommand(opts: {
  prompt: string
  history: Array<{ role: 'user' | 'assistant'; text: string }>
  state: JarvisState
  actions: JarvisActions
}): Promise<AssistantTurnResult> {
  const { prompt, history, state, actions } = opts

  // 1. Always execute crisp direct OS mutations first if clear intent matches
  const direct = tryDirectOsExecution(prompt, state, actions)
  if (direct) {
    return {
      reply: direct.reply,
      executedActions: direct.executed,
      providerLabel: 'Local Command Executor',
    }
  }

  const provider = state.settings.llmProvider ?? 'local-rules'

  // 2. Local Ollama Engine (free private local LLM)
  if (provider === 'ollama' && state.settings.ollamaUrl?.trim()) {
    try {
      const baseUrl = state.settings.ollamaUrl.trim().replace(/\/+$/, '')
      const model = state.settings.ollamaModel?.trim() || 'llama3.2'
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: buildOsSystemContext(state) },
            ...history.slice(-8).map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`)
      const json = (await res.json()) as { message?: { content?: string } }
      const rawReply = json.message?.content?.trim()
      if (rawReply) {
        const parsed = executeModelActionTags(rawReply, state, actions)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: `Ollama (${model})`,
        }
      }
    } catch {
      // Fallback gracefully to deterministic local reply with helpful diagnostic
      return {
        reply: `${generateLocalJarvisReply(prompt, state)}\n\n(Note: Could not reach Ollama at ${state.settings.ollamaUrl}. Verify Ollama is running locally.)`,
        executedActions: [],
        providerLabel: 'Local Standby Fallback',
      }
    }
  }

  // 3. OpenAI Engine (when user connects API key in Settings)
  if (provider === 'openai' && state.settings.openaiApiKey?.trim()) {
    try {
      const model = state.settings.openaiModel?.trim() || 'gpt-4o-mini'
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.settings.openaiApiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: buildOsSystemContext(state) },
            ...history.slice(-8).map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`)
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const rawReply = json.choices?.[0]?.message?.content?.trim()
      if (rawReply) {
        const parsed = executeModelActionTags(rawReply, state, actions)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: `OpenAI (${model})`,
        }
      }
    } catch {
      return {
        reply: `${generateLocalJarvisReply(prompt, state)}\n\n(Note: OpenAI request failed — verify API key in Settings.)`,
        executedActions: [],
        providerLabel: 'Local Standby Fallback',
      }
    }
  }

  return {
    reply: generateLocalJarvisReply(prompt, state),
    executedActions: [],
    providerLabel: 'Local OS Core',
  }
}
