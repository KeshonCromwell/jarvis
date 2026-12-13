import type { JarvisContextValue } from '../store/useJarvis'
import type { JarvisState, NavSectionId, PriorityItem } from '../types/jarvis'
import {
  getBillAmountForMonth,
  getBillRemainingForMonth,
  getCurrentMonthKey,
} from './bills'
import {
  buildStarterSplitForEquipment,
  calculateRecommendedNutrition,
  getProgressionAdvice,
  GOAL_METADATA,
} from './fitnessEngine'
import { computeJarvisTelemetry } from './jarvisTelemetry'
import {
  computeNavigationRoute,
  evaluateSafeMathExpression,
  fetchWeatherForCoords,
  geocodeLocation,
  lookupKnowledgeAnswer,
  performTrustedResearch,
  type GeoPlace,
  type RouteResult,
  type WeatherTelemetry,
} from './liveIntel'
import { addDaysIso, getTodayIso, getWeekStartIso } from './taskDates'

export type JarvisActions = Pick<
  JarvisContextValue,
  | 'setActiveSection'
  | 'addPriority'
  | 'togglePriority'
  | 'addNote'
  | 'addEquipment'
  | 'setWorkoutsSplit'
  | 'addTransaction'
  | 'addResponsibility'
  | 'addBill'
  | 'logBillPayment'
  | 'addProject'
> &
  Partial<Pick<JarvisContextValue, 'addAiMemory'>>

export interface HudSpatialContext {
  spatialMode: 'core' | 'map' | 'globe'
  focusPlace: GeoPlace
  weather: WeatherTelemetry | null
  route: RouteResult | null
}

export interface HudEffect {
  spatialMode?: 'core' | 'map' | 'globe'
  focusPlace?: GeoPlace
  route?: RouteResult | null
  weather?: WeatherTelemetry | null
}

export interface AssistantTurnResult {
  reply: string
  executedActions: string[]
  providerLabel: string
  hudEffect?: HudEffect
}

function inferDomain(text: string): PriorityItem['domain'] {
  const l = text.toLowerCase()
  if (/(money|bill|pay|bank|tax|budget|invoice|invest|client|revenue|sales|pse|rent)/.test(l)) {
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

function buildOsSystemContext(state: JarvisState, hud?: HudSpatialContext): string {
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const monthKey = getCurrentMonthKey()
  const telemetry = computeJarvisTelemetry(state)
  const name = state.settings.operatorName?.trim() || 'sir'

  const todayBig3 = state.priorities
    .filter((p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso))
    .map((p) => `${p.completed ? '[DONE]' : '[OPEN]'} ${p.title}`)
  const tomorrowBig3 = state.priorities
    .filter((p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso)
    .map((p) => p.title)

  const totalCash = state.accounts.reduce((s, a) => s + a.balance, 0)
  const recNutrition = calculateRecommendedNutrition(state.fitnessProfile)

  const billsSummary =
    state.bills.length > 0
      ? state.bills
          .slice(0, 12)
          .map((b) => {
            const total = getBillAmountForMonth(b, monthKey)
            const rem = getBillRemainingForMonth(b, monthKey)
            const extra = [
              b.pastDueAmount ? `past due $${b.pastDueAmount}` : '',
              b.minimumDue ? `min due $${b.minimumDue}` : '',
              b.dueDate ? `due ${b.dueDate}` : '',
            ]
              .filter(Boolean)
              .join(', ')
            return `${b.name}: $${total} total / $${rem} remaining${extra ? ` (${extra})` : ''}`
          })
          .join('; ')
      : 'No bills added yet'

  const researchNotes = state.notes
    .filter(
      (n) =>
        n.category === 'Research' ||
        (n.tags ?? []).some((t) => /research|study|book|workout|wealth|health/i.test(t))
    )
    .slice(0, 6)
    .map((n) => `### ${n.title} [${n.category}]\n${n.body.slice(0, 600)}`)
    .join('\n\n')

  const envLine = hud?.weather
    ? `${hud.weather.locationLabel}: ${hud.weather.temperatureF}°F (${hud.weather.condition}), wind ${hud.weather.windMph} mph, high ${hud.weather.highF}°F / low ${hud.weather.lowF}°F${hud.weather.tideHint ? `, tide/swell ${hud.weather.tideHint}` : ''}`
    : hud?.focusPlace
      ? `Map lock: ${hud.focusPlace.displayName} (${hud.focusPlace.lat.toFixed(2)}, ${hud.focusPlace.lon.toFixed(2)})`
      : 'Standby'

  const learnedMemories = (state.aiMemories ?? [])
    .slice(0, 24)
    .map((m) => `- [${m.category}] ${m.fact}${m.source ? ` (${m.source})` : ''}`)
    .join('\n')

  return `You are J.A.R.V.I.S., a hyper-intelligent, calm, articulate AI chief-of-staff inspired by Iron Man, assisting ${name}.
Speak concisely (2-5 crisp, executive sentences unless a deeper research synthesis is requested). Address ${name} naturally and verify claims against live web/OS telemetry when present.
Today's date is ${todayIso}. Local HUD view: ${hud?.spatialMode ?? 'core'} | Telemetry: ${envLine}.

LIVE OS STATE:
- Overall OS Score: ${telemetry.overallScore}/100 (${telemetry.overallGrade}) · ${telemetry.winsCount} wins
- Today's Big 3: ${todayBig3.length ? todayBig3.join('; ') : 'None set yet'}
- Tomorrow's Big 3: ${tomorrowBig3.length ? tomorrowBig3.join('; ') : 'None planned yet'}
- Accounts (${state.accounts.length}): $${totalCash.toLocaleString()} total liquid cash | Monthly Budget: $${state.monthlyBudget}
- Bills (${state.bills.length}): ${billsSummary}
- Upcoming Calendar (${state.responsibilities.length}): ${state.responsibilities.slice(0, 8).map((r) => `${r.title} (${r.dateLabel})`).join('; ') || 'None'}
- Fitness: ${GOAL_METADATA[state.fitnessProfile.goal].label} (${state.fitnessProfile.trainingDaysPerWeek} days/wk) | Gear: ${state.equipment.join(', ') || 'Bodyweight'} | Logs: ${state.workoutLogs.length}
- Nutrition Targets: ${recNutrition.calories} kcal, ${recNutrition.protein}g P, ${recNutrition.carbs}g C, ${recNutrition.fats}g F
- Active Projects: ${state.projects.map((p) => `${p.name} (${p.progress}%)`).join(', ') || 'None'}

LEARNED LONG-TERM MEMORY (${(state.aiMemories ?? []).length} stored facts):
${learnedMemories || 'No permanent facts learned yet — whenever the user shares a preference, goal, or verified research takeaway worth remembering long-term, emit [[LEARN_FACT|<fact>|<preference|fact|research|routine>]] on its own line.'}

SAVED RESEARCH & NOTES:
${researchNotes || 'No Research notes uploaded yet.'}

OPTIONAL ACTION TAGS (emit on a separate line ONLY when performing a requested OS, memory, or HUD action):
[[LEARN_FACT|<concise fact or preference to remember permanently>|<preference|fact|research|routine>]]
[[OPEN_MAP|<city or location>]]
[[OPEN_GLOBE|<city or location>]]
[[ROUTE_MAP|<origin>|<destination>]]
[[SHOW_CORE]]
[[CHECK_WEATHER|<city>]]
[[NAVIGATE|<home|finances|calendar|projects|notes|tasks|fitness|nutrition|settings>]]
[[ADD_TODAY_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_TOMORROW_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_WEEKLY_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_BILL|<name>|<amount>|<YYYY-MM-DD>|<category>]]
[[PAY_BILL|<bill name>|<amount>]]
[[CREATE_PROJECT|<name>|<subtitle>]]
[[ADD_EQUIPMENT|<equipment name>]]
[[BUILD_WORKOUT_PLAN]]
[[ADD_NOTE|<title>|<Quick Note|Idea|Research|Saved Link>|<body>]]`
}

async function executeModelActionTags(
  rawText: string,
  state: JarvisState,
  actions: JarvisActions,
  hud?: HudSpatialContext
): Promise<{ cleanText: string; executed: string[]; hudEffect?: HudEffect }> {
  const executed: string[] = []
  let hudEffect: HudEffect | undefined
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)
  const monthKey = getCurrentMonthKey()

  const matches = Array.from(rawText.matchAll(/\[\[([A-Z_]+)(?:\|([^\]]*))?\]\]/g))
  for (const m of matches) {
    const cmd = m[1]
    const parts = (m[2] ?? '').split('|').map((s) => s.trim())

    if (cmd === 'SHOW_CORE') {
      hudEffect = { ...(hudEffect ?? {}), spatialMode: 'core', route: null }
      executed.push('HUD: Core Orb Mode')
    } else if (cmd === 'OPEN_MAP' || cmd === 'OPEN_GLOBE') {
      const targetMode = cmd === 'OPEN_GLOBE' ? 'globe' : 'map'
      const query = parts[0]
      if (query) {
        const place = await geocodeLocation(query)
        if (place) {
          const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName)
          hudEffect = {
            ...(hudEffect ?? {}),
            spatialMode: targetMode,
            focusPlace: place,
            route: null,
            weather: wx ?? hud?.weather,
          }
          executed.push(`${targetMode === 'globe' ? '3D Globe' : 'Tactical Map'}: ${place.displayName}`)
          continue
        }
      }
      hudEffect = { ...(hudEffect ?? {}), spatialMode: targetMode }
      executed.push(targetMode === 'globe' ? '3D Globe HUD' : 'Tactical Map HUD')
    } else if (cmd === 'ROUTE_MAP' && parts[0] && parts[1]) {
      const [orig, dest] = await Promise.all([geocodeLocation(parts[0]), geocodeLocation(parts[1])])
      if (orig && dest) {
        const route = await computeNavigationRoute(orig, dest)
        const wx = await fetchWeatherForCoords(dest.lat, dest.lon, dest.displayName)
        hudEffect = {
          ...(hudEffect ?? {}),
          spatialMode: 'map',
          focusPlace: dest,
          route,
          weather: wx ?? hud?.weather,
        }
        executed.push(`Route: ${orig.name} → ${dest.name} (${route.distanceMiles} mi)`)
      }
    } else if (cmd === 'CHECK_WEATHER' && parts[0]) {
      const place = await geocodeLocation(parts[0])
      if (place) {
        const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName)
        if (wx) {
          hudEffect = { ...(hudEffect ?? {}), focusPlace: place, weather: wx }
          executed.push(`Weather Telemetry: ${place.name} (${wx.temperatureF}°F)`)
        }
      }
    } else if (cmd === 'NAVIGATE' && parts[0]) {
      const sec = parts[0].toLowerCase() as NavSectionId
      const valid: NavSectionId[] = [
        'home',
        'finances',
        'calendar',
        'projects',
        'notes',
        'tasks',
        'fitness',
        'nutrition',
        'settings',
      ]
      if (valid.includes(sec)) {
        actions.setActiveSection(sec)
        executed.push(`Navigated to ${sec}`)
      }
    } else if (cmd === 'ADD_TODAY_PRIORITY' && parts[0]) {
      const domain = (parts[1] as PriorityItem['domain']) || inferDomain(parts[0])
      const majorCount = state.priorities.filter(
        (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
      ).length
      actions.addPriority(parts[0], domain, 'daily', majorCount < 3, todayIso)
      executed.push(`Today priority: ${parts[0]}`)
    } else if (cmd === 'ADD_TOMORROW_PRIORITY' && parts[0]) {
      const domain = (parts[1] as PriorityItem['domain']) || inferDomain(parts[0])
      const majorCount = state.priorities.filter(
        (p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso
      ).length
      actions.addPriority(parts[0], domain, 'daily', majorCount < 3, tomorrowIso)
      executed.push(`Tomorrow priority: ${parts[0]}`)
    } else if (cmd === 'ADD_WEEKLY_PRIORITY' && parts[0]) {
      const domain = (parts[1] as PriorityItem['domain']) || inferDomain(parts[0])
      const weekMajor = state.priorities.filter(
        (p) => p.scope === 'weekly' && p.isMajor && p.weekStartIso === weekStartIso
      ).length
      actions.addPriority(parts[0], domain, 'weekly', weekMajor < 3, undefined, { weekStartIso })
      executed.push(`Weekly priority: ${parts[0]}`)
    } else if (cmd === 'ADD_BILL' && parts[0]) {
      const amt = Number(parts[1]) || 0
      const due = parts[2] || todayIso
      const cat = parts[3] || 'Utility'
      actions.addBill({
        name: parts[0],
        amount: amt,
        dueDate: due,
        category: cat,
        frequency: 'Monthly',
        isRecurring: true,
        autopay: false,
      })
      executed.push(`Added bill: ${parts[0]} ($${amt})`)
    } else if (cmd === 'PAY_BILL' && parts[0]) {
      const target = state.bills.find((b) =>
        b.name.toLowerCase().includes(parts[0].toLowerCase())
      )
      if (target) {
        const payAmt = Number(parts[1]) || getBillRemainingForMonth(target, monthKey)
        if (payAmt > 0) {
          actions.logBillPayment(target.id, payAmt, monthKey)
          executed.push(`Paid $${payAmt} toward ${target.name}`)
        }
      }
    } else if (cmd === 'CREATE_PROJECT' && parts[0]) {
      actions.addProject({
        name: parts[0],
        domain: parts[1] || 'Personal',
        description: 'Created via J.A.R.V.I.S.',
        status: 'Active',
        progress: 0,
        nextMilestone: 'Define initial milestones',
      })
      executed.push(`Created project: ${parts[0]}`)
    } else if (cmd === 'ADD_EQUIPMENT' && parts[0]) {
      actions.addEquipment(parts[0])
      executed.push(`Equipment: ${parts[0]}`)
    } else if (cmd === 'BUILD_WORKOUT_PLAN') {
      const split = buildStarterSplitForEquipment(
        state.equipment,
        state.fitnessProfile.trainingDaysPerWeek
      )
      actions.setWorkoutsSplit(split)
      executed.push(`Built ${split.length}-day workout split`)
    } else if (cmd === 'LEARN_FACT' && parts[0]) {
      const cat = (['preference', 'fact', 'research', 'routine'].includes(parts[1])
        ? parts[1]
        : 'fact') as 'preference' | 'fact' | 'research' | 'routine'
      actions.addAiMemory?.(parts[0], cat, 'Learned in conversation')
      executed.push(`Learned: ${parts[0].slice(0, 42)}`)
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
  }

  const cleanText = rawText
    .replace(/\[\[([A-Z_]+)(?:\|([^\]]*))?\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return { cleanText, executed, hudEffect }
}

/**
 * Natural-language & live telemetry command executor (spatial map, globe,
 * routing, live weather/tide, bill payments, tasks, projects, math, knowledge).
 */
async function tryDirectOsAndHudExecution(
  prompt: string,
  state: JarvisState,
  actions: JarvisActions,
  hud?: HudSpatialContext
): Promise<{ reply: string; executed: string[]; hudEffect?: HudEffect } | null> {
  const raw = prompt.trim()
  const q = raw.toLowerCase()
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)
  const monthKey = getCurrentMonthKey()
  const address = state.settings.operatorName?.trim() || 'sir'

  // 0. Explicit Self-Learning & Memory recall
  const learnMatch = raw.match(
    /^(?:remember(?:\s+that)?|learn(?:\s+this)?|keep\s+in\s+mind(?:\s+that)?|memorize)\s*(?::|-)?\s*(.+)$/is
  )
  if (learnMatch && learnMatch[1].trim()) {
    const fact = learnMatch[1].trim()
    actions.addAiMemory?.(fact, /\b(prefer|always|like|hate|want|morning|night)\b/i.test(fact) ? 'preference' : 'fact', 'Direct instruction')
    return {
      reply: `Committed to permanent memory, ${address}: "${fact}". I will factor this into future plans and briefings.`,
      executed: [`Learned: ${fact.slice(0, 42)}`],
    }
  }

  if (/^(?:what\s+(?:do\s+you\s+)?(?:remember|know\s+about\s+me)|show\s+(?:your\s+)?memory|what\s+have\s+you\s+learned)[?.!]*$/i.test(q)) {
    const mems = state.aiMemories ?? []
    if (mems.length === 0) {
      return {
        reply: `My long-term memory bank is empty right now, ${address}. Say "Remember that ..." anytime or ask me to research a topic and I will retain key insights automatically.`,
        executed: [],
      }
    }
    return {
      reply: `I currently retain ${mems.length} learned insights:\n${mems.slice(0, 6).map((m) => `• ${m.fact}`).join('\n')}`,
      executed: [],
    }
  }

  // 1. Return to Core Orb HUD
  if (/^(?:close|exit|hide)\s+(?:the\s+)?(?:map|globe)|^(?:back\s+to|show|switch\s+to)\s+(?:the\s+)?(?:orb|core)(?:\s+hud)?$/i.test(raw)) {
    return {
      reply: `Restoring neural orb interface, ${address}.`,
      executed: ['HUD: Neural Core Orb'],
      hudEffect: { spatialMode: 'core', route: null },
    }
  }

  // 2. 3D Holographic Globe commands
  const globeMatch = raw.match(
    /^(?:open|show|switch\s+to|launch|rotate|spin)\s+(?:the\s+)?(?:3d\s+)?globe(?:\s+(?:of|to|on|at)\s+(.+))?$/i
  )
  if (globeMatch) {
    const loc = globeMatch[1]?.replace(/[?.!]+$/, '').trim()
    if (loc) {
      const place = await geocodeLocation(loc)
      if (place) {
        const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName)
        return {
          reply: `Spinning the 3D holographic globe to ${place.displayName} (${place.lat.toFixed(2)}°, ${place.lon.toFixed(2)}°)${wx ? `, where it is currently ${wx.temperatureF}°F and ${wx.condition.toLowerCase()}` : ''}.`,
          executed: [`3D Globe: ${place.name}`],
          hudEffect: {
            spatialMode: 'globe',
            focusPlace: place,
            route: null,
            weather: wx ?? hud?.weather,
          },
        }
      }
    }
    return {
      reply: `Engaging 3D holographic earth projection${hud?.focusPlace ? `, centered near ${hud.focusPlace.displayName}` : ''}, ${address}.`,
      executed: ['HUD: 3D Globe'],
      hudEffect: { spatialMode: 'globe' },
    }
  }

  // 3. Point-to-point Navigation / Route / Distance
  const routeFromToMatch = raw.match(
    /^(?:navigate|directions|route|map\s+route|drive|how\s+far\s+is\s+it|distance)\s+from\s+(.+?)\s+to\s+(.+?)[?.!]*$/i
  )
  const routeToOnlyMatch = raw.match(
    /^(?:navigate\s+to|directions\s+to|route\s+to|plot\s+(?:a\s+)?(?:route|course)\s+to)\s+(.+?)[?.!]*$/i
  )
  if (routeFromToMatch || routeToOnlyMatch) {
    const originQuery = routeFromToMatch ? routeFromToMatch[1].trim() : ''
    const destQuery = routeFromToMatch ? routeFromToMatch[2].trim() : routeToOnlyMatch![1].trim()

    const originPlace = originQuery
      ? await geocodeLocation(originQuery)
      : hud?.focusPlace ?? null
    const destPlace = await geocodeLocation(destQuery)

    if (originPlace && destPlace) {
      const route = await computeNavigationRoute(originPlace, destPlace)
      const wx = await fetchWeatherForCoords(destPlace.lat, destPlace.lon, destPlace.displayName)
      return {
        reply: `Course plotted from ${originPlace.name} to ${destPlace.displayName}: ${route.distanceMiles} miles, approximately ${route.durationMinutes >= 60 ? `${Math.floor(route.durationMinutes / 60)} hr ${route.durationMinutes % 60} min` : `${route.durationMinutes} minutes`} drive time.${wx ? ` Destination weather is ${wx.temperatureF}°F with ${wx.condition.toLowerCase()}.` : ''}`,
        executed: [`Route plotted: ${originPlace.name} → ${destPlace.name} (${route.distanceMiles} mi)`],
        hudEffect: {
          spatialMode: 'map',
          focusPlace: destPlace,
          route,
          weather: wx ?? hud?.weather,
        },
      }
    }
  }

  // 4. Open / Fly Tactical Map
  const mapMatch = raw.match(
    /^(?:(?:please\s+)?(?:open|show|launch|pull\s+up|bring\s+up|switch\s+to)\s+(?:the\s+)?(?:tactical\s+|radar\s+)?map(?:\s+(?:of|for|to|near|around|in)\s+(.+))?|(?:fly\s+to|locate|zoom\s+(?:in\s+)?on|where\s+is)\s+(.+?))[?.!]*$/i
  )
  if (mapMatch) {
    const locQuery = (mapMatch[1] ?? mapMatch[2] ?? '').trim()
    if (locQuery) {
      const place = await geocodeLocation(locQuery)
      if (place) {
        const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName)
        return {
          reply: `Tactical radar locked onto ${place.displayName} at ${place.lat.toFixed(2)}° latitude, ${place.lon.toFixed(2)}° longitude.${wx ? ` Current conditions: ${wx.temperatureF}°F, ${wx.condition.toLowerCase()}, wind ${wx.windMph} mph.` : ''}`,
          executed: [`Tactical Map: ${place.displayName}`],
          hudEffect: {
            spatialMode: 'map',
            focusPlace: place,
            route: null,
            weather: wx ?? hud?.weather,
          },
        }
      }
    }
    return {
      reply: `Opening tactical street radar${hud?.focusPlace ? ` locked on ${hud.focusPlace.displayName}` : ''}, ${address}. You can drag to pan, scroll to zoom, or tell me any city or route to plot.`,
      executed: ['HUD: Tactical Map'],
      hudEffect: { spatialMode: 'map' },
    }
  }

  // 5. Live Weather & Tide Telemetry
  const weatherMatch = raw.match(
    /^(?:what(?:'s| is)\s+the\s+)?(?:weather|forecast|temperature|temp|climate|tide|tides|swell)(?:\s+(?:like\s+)?(?:in|for|at|around)\s+(.+?))?(?:\s+today|\s+right\s+now)?[?.!]*$/i
  )
  if (weatherMatch) {
    const city = weatherMatch[1]?.trim()
    const targetPlace = city ? await geocodeLocation(city) : hud?.focusPlace
    if (targetPlace) {
      const wx = await fetchWeatherForCoords(targetPlace.lat, targetPlace.lon, targetPlace.displayName, true)
      if (wx) {
        const tideSentence = wx.tideHint ? ` Marine telemetry shows ${wx.tideHint}.` : ''
        return {
          reply: `In ${targetPlace.displayName}, it is currently ${wx.temperatureF}°F and ${wx.condition.toLowerCase()} (feels like ${wx.feelsLikeF}°F). High today is ${wx.highF}°F, low ${wx.lowF}°F, wind at ${wx.windMph} mph with a ${wx.precipChance}% chance of precipitation.${tideSentence}`,
          executed: [`Weather updated: ${targetPlace.name} (${wx.temperatureF}°F)`],
          hudEffect: { focusPlace: targetPlace, weather: wx },
        }
      }
    }
  }

  // 6. Executive Morning / System Briefing
  if (
    /^(?:good\s+(?:morning|afternoon|evening)|morning\s+briefing|executive\s+brief(?:ing)?|brief\s+me|daily\s+brief|status\s+report|system\s+report)$/i.test(
      q.replace(/[?.!]+$/, '')
    )
  ) {
    const hour = new Date().getHours()
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
    const todayBig3 = state.priorities.filter(
      (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
    )
    const openBig3 = todayBig3.filter((p) => !p.completed)
    const unpaidBills = state.bills
      .map((b) => ({ bill: b, rem: getBillRemainingForMonth(b, monthKey) }))
      .filter((x) => x.rem > 0)
    const unpaidTotal = unpaidBills.reduce((s, x) => s + x.rem, 0)
    const totalBal = state.accounts.reduce((s, a) => s + a.balance, 0)
    const telemetry = computeJarvisTelemetry(state)

    let wxText = ''
    let nextWx = hud?.weather ?? null
    if (!nextWx && hud?.focusPlace) {
      nextWx = await fetchWeatherForCoords(hud.focusPlace.lat, hud.focusPlace.lon, hud.focusPlace.displayName)
    }
    if (nextWx) {
      wxText = ` Outside in ${nextWx.locationLabel}, it is ${nextWx.temperatureF}°F and ${nextWx.condition.toLowerCase()} (high ${nextWx.highF}°F).`
    }

    const billLine =
      unpaidBills.length > 0
        ? ` You have ${unpaidBills.length} unpaid bill${unpaidBills.length === 1 ? '' : 's'} totaling $${unpaidTotal.toLocaleString()} (next: ${unpaidBills[0].bill.name} at $${unpaidBills[0].rem.toLocaleString()}${unpaidBills[0].bill.pastDueAmount ? `, including $${unpaidBills[0].bill.pastDueAmount} past due` : ''}).`
        : ' All tracked monthly bills are settled.'

    return {
      reply: `${greeting}, ${address}.${wxText} Your OS telemetry stands at ${telemetry.overallScore} out of 100 (${telemetry.overallGrade}), with $${totalBal.toLocaleString()} across accounts.${billLine} ${openBig3.length > 0 ? `Top focus right now: ${openBig3.map((p) => p.title).join('; ')}.` : 'All Big 3 priorities are clear.'}`,
      executed: [],
      hudEffect: nextWx ? { weather: nextWx } : undefined,
    }
  }

  // 7. Complete / Mark Priority Done
  const completeMatch = raw.match(
    /^(?:mark|complete|finish|check\s+off)\s+(?:priority\s+(\d+)|(?:the\s+)?(?:priority\s+)?(.+?))(?:\s+as)?(?:\s+done|\s+complete|\s+completed|\s+finished)?$/i
  )
  if (completeMatch) {
    const todayOpen = state.priorities.filter(
      (p) => !p.completed && p.scope === 'daily' && (!p.dateIso || p.dateIso === todayIso)
    )
    if (completeMatch[1]) {
      const idx = Number(completeMatch[1]) - 1
      if (todayOpen[idx]) {
        actions.togglePriority(todayOpen[idx].id)
        return {
          reply: `Marked "${todayOpen[idx].title}" complete, ${address}.`,
          executed: [`Completed priority: ${todayOpen[idx].title}`],
        }
      }
    } else if (completeMatch[2]) {
      const targetTerm = completeMatch[2].trim().toLowerCase()
      const hit = state.priorities.find(
        (p) => !p.completed && p.title.toLowerCase().includes(targetTerm)
      )
      if (hit) {
        actions.togglePriority(hit.id)
        return {
          reply: `Completed "${hit.title}", ${address}.`,
          executed: [`Completed priority: ${hit.title}`],
        }
      }
    }
  }

  // 8. Add / Pay Bill
  const payBillMatch = raw.match(
    /^(?:pay|log\s+payment\s+(?:of|for)|mark\s+paid)\s+\$?(\d+(?:\.\d{1,2})?)\s*(?:toward|towards|for|on)\s+(.+)$/i
  )
  if (payBillMatch) {
    const amt = Number(payBillMatch[1])
    const billQuery = payBillMatch[2].trim().toLowerCase()
    const matchBill = state.bills.find((b) => b.name.toLowerCase().includes(billQuery))
    if (matchBill && amt > 0) {
      actions.logBillPayment(matchBill.id, amt, monthKey)
      return {
        reply: `Logged a $${amt.toLocaleString()} payment toward ${matchBill.name}, ${address}.`,
        executed: [`Paid $${amt} on ${matchBill.name}`],
      }
    }
  }

  const addBillMatch = raw.match(
    /^(?:add|create|track)\s+(?:a\s+)?(?:new\s+)?(?:utility\s+|monthly\s+)?bill\s+(?:for\s+)?([a-z0-9\s&.-]+?)\s+(?:for\s+|at\s+)?\$(\d+(?:\.\d{1,2})?)(?:\s+due\s+(\d{4}-\d{2}-\d{2}))?$/i
  )
  if (addBillMatch) {
    const name = addBillMatch[1].trim()
    const amt = Number(addBillMatch[2])
    const due = addBillMatch[3] || todayIso
    if (name && amt > 0) {
      actions.addBill({
        name,
        amount: amt,
        dueDate: due,
        category: /(pse|electric|power|water|gas|sewer|utility)/i.test(name) ? 'Utility' : 'Other',
        frequency: 'Monthly',
        isRecurring: true,
        autopay: false,
      })
      return {
        reply: `Added "${name}" at $${amt.toLocaleString()}/mo due ${formatShortDue(due)} to Finances and Calendar, ${address}.`,
        executed: [`Added bill: ${name} ($${amt})`],
      }
    }
  }

  // 9. Create Project
  const projectMatch = raw.match(
    /^(?:create|start|add)\s+(?:a\s+)?(?:new\s+)?project\s+(?:called|named)?\s*["']?(.+?)["']?$/i
  )
  if (projectMatch && projectMatch[1].trim()) {
    const pName = projectMatch[1].trim()
    actions.addProject({
      name: pName,
      domain: 'Personal',
      description: 'Created via J.A.R.V.I.S.',
      status: 'Active',
      progress: 0,
      nextMilestone: 'Define initial milestones',
    })
    return {
      reply: `Initialized new project workspace "${pName}", ${address}.`,
      executed: [`Created project: ${pName}`],
    }
  }

  // 10. Add Tomorrow / Today / Weekly Priority (including "remind me to ...")
  const prioMatch = raw.match(
    /^(?:please\s+)?(?:(?:add|set|create|put|make)\s+(?:(today'?s?|tomorrow'?s?|next day|weekly|this week'?s?)\s+)?(?:top\s*3\s+|big\s*3\s+)?(?:priority|priorities|task|goal)(?:\s*(?::|to|for|as))?|remind\s+me\s+to)\s+(.+?)(?:\s+(today|tomorrow))?$/i
  )
  if (prioMatch) {
    const scopeToken = `${prioMatch[1] ?? ''} ${prioMatch[3] ?? ''}`.toLowerCase()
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

  // 11. Add Equipment / Workout Plan
  const eqMatch = raw.match(/^(?:add|i have|i bought|got)\s+(?:new\s+)?(?:equipment|gear)\s*(?::|\s)\s*(.+)$/i)
  if (eqMatch && eqMatch[1].trim()) {
    const eq = eqMatch[1].trim()
    actions.addEquipment(eq)
    return {
      reply: `Added "${eq}" to your equipment inventory, ${address}. Say "build my workout plan" anytime to regenerate your split.`,
      executed: [`Equipment: ${eq}`],
    }
  }

  if (/(build|generate|create|update|adapt)\s+(?:my\s+|a\s+)?(?:beginner\s+)?workout(?:\s+plan|\s+split)?/i.test(raw)) {
    const split = buildStarterSplitForEquipment(
      state.equipment,
      state.fitnessProfile.trainingDaysPerWeek
    )
    actions.setWorkoutsSplit(split)
    const eqList = state.equipment.length > 0 ? state.equipment.join(', ') : 'bodyweight'
    return {
      reply: `Done, ${address}. Built a ${split.length}-day progressive plan calibrated for ${eqList} (${split.map((s) => `${s.weekday}: ${s.day}`).join('; ')}).`,
      executed: [`Generated ${split.length}-day workout split`],
    }
  }

  // 12. Log Expense / Income
  const txMatch = raw.match(
    /^(?:log|add|record)?\s*(expense|spent|paid|income|earned|received)\s+\$?(\d+(?:\.\d{1,2})?)\s*(?:on|for|from)?\s*(.*)$/i
  )
  if (txMatch) {
    const verb = txMatch[1].toLowerCase()
    const amount = Number(txMatch[2])
    const note =
      txMatch[3]?.trim() ||
      (verb === 'income' || verb === 'earned' || verb === 'received' ? 'Income' : 'General expense')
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

  // 13. Save Note / Research
  const noteMatch = raw.match(/^(?:save\s+)?(research|note|idea)\s*(?::|-)\s*(.+)$/is)
  if (noteMatch && noteMatch[2].trim()) {
    const kind = noteMatch[1].toLowerCase()
    const body = noteMatch[2].trim()
    const category = kind === 'research' ? 'Research' : kind === 'idea' ? 'Idea' : 'Quick Note'
    const firstLine = body.split(/[.:\n]/)[0].slice(0, 48).trim() || category
    actions.addNote({ title: firstLine, category, body })
    return {
      reply: `Saved to your ${category} vault under "${firstLine}", ${address}.`,
      executed: [`Saved ${category}: ${firstLine}`],
    }
  }

  // 14. Schedule Calendar Event
  const schedMatch = raw.match(/^(?:schedule|add event|book)\s+(.+?)(?:\s+(today|tomorrow))?$/i)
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
      reply: `Scheduled "${title}" for ${formatShortDue(targetIso)} on Calendar, ${address}.`,
      executed: [`Scheduled: ${title}`],
    }
  }

  // 15. Workspace Section Navigation
  const navMap: Array<{ pattern: RegExp; section: NavSectionId; label: string }> = [
    { pattern: /^(?:open|go to|show|switch to)\s+(?:home|command center)/i, section: 'home', label: 'Command Center' },
    { pattern: /^(?:open|go to|show|switch to)\s+financ/i, section: 'finances', label: 'Finances' },
    { pattern: /^(?:open|go to|show|switch to)\s+calendar/i, section: 'calendar', label: 'Calendar' },
    { pattern: /^(?:open|go to|show|switch to)\s+project/i, section: 'projects', label: 'Projects' },
    { pattern: /^(?:open|go to|show|switch to)\s+note/i, section: 'notes', label: 'Notes & Ideas' },
    { pattern: /^(?:open|go to|show|switch to)\s+task/i, section: 'tasks', label: 'Tasks' },
    { pattern: /^(?:open|go to|show|switch to)\s+(?:health|fitness|workout)/i, section: 'fitness', label: 'Health & Fitness' },
    { pattern: /^(?:open|go to|show|switch to)\s+(?:nutri|meal)/i, section: 'nutrition', label: 'Nutrition' },
    { pattern: /^(?:open|go to|show|switch to)\s+setting/i, section: 'settings', label: 'Settings' },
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

export async function generateSmartLocalReply(
  prompt: string,
  state: JarvisState,
  actions?: JarvisActions
): Promise<{
  reply: string
  providerLabel: string
}> {
  const q = prompt.toLowerCase().trim()
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const weekStartIso = getWeekStartIso(todayIso)
  const monthKey = getCurrentMonthKey()
  const telemetry = computeJarvisTelemetry(state)
  const address = state.settings.operatorName?.trim() || 'sir'

  // 1. Safe Math Evaluation
  const mathAns = evaluateSafeMathExpression(prompt)
  if (mathAns !== null) {
    return {
      reply: `That comes out to ${mathAns}, ${address}.`,
      providerLabel: 'Quantum Math Engine',
    }
  }

  // 2. Time / Date query
  if (/^(?:what(?:'s| is)\s+the\s+)?(?:current\s+)?(?:time|date|day(?:\s+of\s+(?:the\s+)?week)?)[?.!]*$/i.test(q)) {
    const now = new Date()
    const timeStr = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(now)
    const dateStr = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(now)
    return {
      reply: `It is ${timeStr} on ${dateStr}, ${address}.`,
      providerLabel: 'System Clock Telemetry',
    }
  }

  // 3. Detailed Finance & Specific Bill Inquiry
  const mentionedBill = state.bills.find((b) => q.includes(b.name.toLowerCase()))
  if (mentionedBill || /(money|financ|bank|account|bill|spend|budget|saving|cash|owe|due|past due)/.test(q)) {
    if (mentionedBill) {
      const total = getBillAmountForMonth(mentionedBill, monthKey)
      const rem = getBillRemainingForMonth(mentionedBill, monthKey)
      const extra = [
        mentionedBill.pastDueAmount ? `with $${mentionedBill.pastDueAmount.toLocaleString()} past due` : '',
        mentionedBill.minimumDue ? `minimum payment $${mentionedBill.minimumDue.toLocaleString()}` : '',
        mentionedBill.dueDate ? `due ${formatShortDue(mentionedBill.dueDate)}` : '',
      ]
        .filter(Boolean)
        .join(', ')
      return {
        reply: `${mentionedBill.name} stands at $${total.toLocaleString()} for this month with $${rem.toLocaleString()} remaining${extra ? ` (${extra})` : ''}, ${address}.`,
        providerLabel: 'Financial Telemetry',
      }
    }

    const totalBal = state.accounts.reduce((s, a) => s + a.balance, 0)
    const unpaid = state.bills
      .map((b) => ({ b, rem: getBillRemainingForMonth(b, monthKey) }))
      .filter((x) => x.rem > 0)
    const unpaidTotal = unpaid.reduce((s, x) => s + x.rem, 0)
    const pastDueList = state.bills.filter((b) => (b.pastDueAmount ?? 0) > 0)

    const billDetails =
      unpaid.length > 0
        ? `Unpaid bills this month (${unpaid.length}): ${unpaid.map((x) => `${x.b.name} $${x.rem.toLocaleString()}`).join(', ')} — totaling $${unpaidTotal.toLocaleString()} remaining.`
        : 'Every tracked bill for this month is marked paid.'

    const pastLine =
      pastDueList.length > 0
        ? ` Note: ${pastDueList.map((b) => `${b.name} has $${b.pastDueAmount} past due`).join('; ')}.`
        : ''

    return {
      reply: `Your liquid cash totals $${totalBal.toLocaleString()} across ${state.accounts.length} account${state.accounts.length === 1 ? '' : 's'}. ${billDetails}${pastLine}`,
      providerLabel: 'Financial Telemetry',
    }
  }

  // 4. Fitness & Nutrition Telemetry
  if (/(workout|fitness|exercise|equip|gym|lift|muscle|train|split)/.test(q)) {
    const eq = state.equipment.length > 0 ? state.equipment.join(', ') : 'bodyweight only'
    const goal = GOAL_METADATA[state.fitnessProfile.goal]
    const splitSummary =
      state.workouts.length > 0
        ? state.workouts
            .map((w) => {
              const adv = getProgressionAdvice(w, state.workoutLogs)
              return `${w.weekday ? `${w.weekday}, ` : ''}${w.day}: ${adv.headline}`
            })
            .join('\n')
        : 'Say "build my workout plan" anytime and I will generate a tailored split immediately.'

    return {
      reply: `Training mode is ${goal.shortTag} (${state.fitnessProfile.trainingDaysPerWeek} days/wk) with ${eq}. ${state.workoutLogs.length} sessions logged.\n\n${splitSummary}`,
      providerLabel: 'Biometric Core',
    }
  }

  if (/(meal|food|eat|nutri|macro|protein|calorie|kcal|grocery|shop|diet)/.test(q)) {
    const rec = calculateRecommendedNutrition(state.fitnessProfile)
    const planMeals = state.meals.filter((m) => m.isPlanTemplate)
    const todayMeals = state.meals.filter((m) => !m.isPlanTemplate && (!m.dateIso || m.dateIso === todayIso))
    return {
      reply: `Daily targets are ${rec.calories} kcal, ${rec.protein}g protein, ${rec.carbs}g carbs, and ${rec.fats}g fats. ${planMeals.length} meal templates saved; ${todayMeals.length} meals logged today.`,
      providerLabel: 'Nutrition Telemetry',
    }
  }

  // 5. Priorities / Calendar / Tasks / Projects
  if (/(task|priorit|big 3|today|tomorrow|week|quarter|schedule|calendar|plan)/.test(q)) {
    const todayBig3 = state.priorities.filter(
      (p) => p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
    )
    const tomorrowBig3 = state.priorities.filter(
      (p) => p.scope === 'daily' && p.isMajor && p.dateIso === tomorrowIso
    )
    const weekBig3 = state.priorities.filter(
      (p) => p.scope === 'weekly' && p.isMajor && (!p.weekStartIso || p.weekStartIso === weekStartIso)
    )
    const todayList =
      todayBig3.length > 0
        ? todayBig3.map((p, i) => `Priority ${i + 1}: ${p.title}${p.completed ? ' (completed)' : ''}`).join('\n')
        : 'No Top 3 locked in for today yet. Say "remind me to ..." to set one now.'

    return {
      reply: `${todayList}\n\nTomorrow has ${tomorrowBig3.length} queued, weekly progress is ${weekBig3.filter((w) => w.completed).length} of ${weekBig3.length || 3}, and ${state.responsibilities.length} calendar items are scheduled.`,
      providerLabel: 'Execution Telemetry',
    }
  }

  if (/(project|idea|status|overview|health|summary|score)/.test(q)) {
    return {
      reply: `System health is Grade ${telemetry.overallGrade} (${telemetry.overallScore}/100) with ${telemetry.winsCount} completed milestones, ${state.projects.length} projects (${state.projects.map((p) => `${p.name} ${p.progress}%`).join(', ') || 'none yet'}), and ${state.notes.length} notes.`,
      providerLabel: 'OS Telemetry',
    }
  }

  // 6. Live Trusted Web Research & Auto-Indexing (if explicitly asked to research / look up)
  const researchCmdMatch = prompt
    .trim()
    .match(
      /^(?:please\s+)?(?:research|investigate|pull\s+(?:data|research)\s+(?:on|about)|look\s+up|search\s+(?:trusted\s+sources\s+)?(?:for|about))\s+(.+?)[?.!]*$/i
    )
  if (researchCmdMatch && researchCmdMatch[1].trim()) {
    const topic = researchCmdMatch[1].trim()
    const res = await performTrustedResearch(topic)
    if (res && res.findings.length > 0) {
      const top = res.findings[0]
      const extraSources = res.findings
        .slice(1, 3)
        .map((f) => `${f.title} (${f.source})`)
        .join('; ')
      actions?.addAiMemory?.(
        `${top.title}: ${top.snippet.slice(0, 180)}`,
        'research',
        top.source
      )
      return {
        reply: `${top.snippet}\n\nTrusted Source: ${top.source} — ${top.title}${extraSources ? ` (also referenced: ${extraSources})` : ''}. Saved key insight to long-term memory.`,
        providerLabel: `${top.source} Live Research`,
      }
    }
  }

  // 7. Live Knowledge & Web Lookup (Wikipedia + DuckDuckGo + arXiv)
  const knowledge = await lookupKnowledgeAnswer(prompt)
  if (knowledge) {
    return {
      reply: `${knowledge.summary} (Trusted source: ${knowledge.source} — ${knowledge.title})`,
      providerLabel: knowledge.source,
    }
  }

  return {
    reply: `Ready, ${address}. Ask me to research any topic, say "Remember that ...", try "open map of Seattle", or connect a free Google Gemini or Groq key in Settings for full GPT-level conversation.`,
    providerLabel: 'J.A.R.V.I.S. Neural Core',
  }
}

function needsLiveWebGrounding(prompt: string): boolean {
  const q = prompt.trim().toLowerCase()
  if (q.length < 8) return false
  if (/^(hi|hello|hey|thanks|thank you|ok|okay)\b/.test(q)) return false
  return /\b(what|why|how|who|when|where|research|study|science|compare|explain|best|latest|difference|recommend|worth|pros|cons)\b/.test(
    q
  )
}

export async function runJarvisCommand(opts: {
  prompt: string
  history: Array<{ role: 'user' | 'assistant'; text: string }>
  state: JarvisState
  actions: JarvisActions
  hud?: HudSpatialContext
}): Promise<AssistantTurnResult> {
  const { prompt, history, state, actions, hud } = opts

  // Auto-learn clear personal declarations effortlessly in the background
  const selfFactMatch = prompt.match(
    /^(?:i\s+(?:live\s+in|work\s+at|work\s+as|prefer|always\s+want|have\s+(?:a|an)\s+|weigh\s+)|my\s+(?:goal|target|company|utility|schedule|favorite)\s+is\s+)(.{4,90})$/i
  )
  if (selfFactMatch) {
    actions.addAiMemory?.(prompt.trim().replace(/[.]+$/, ''), 'fact', 'Auto-learned from user')
  }

  // 1. Deterministic OS mutations, live map/globe/route, weather, & memory recall
  const direct = await tryDirectOsAndHudExecution(prompt, state, actions, hud)
  if (direct) {
    return {
      reply: direct.reply,
      executedActions: direct.executed,
      providerLabel: 'HUD & OS Telemetry Core',
      hudEffect: direct.hudEffect,
    }
  }

  const provider = state.settings.llmProvider ?? 'local-rules'
  const hasExternalBrain =
    (provider === 'gemini' && Boolean(state.settings.geminiApiKey?.trim())) ||
    (provider === 'groq' && Boolean(state.settings.groqApiKey?.trim())) ||
    (provider === 'ollama' && Boolean(state.settings.ollamaUrl?.trim())) ||
    (provider === 'openai' && Boolean(state.settings.openaiApiKey?.trim()))

  // When an intelligent LLM is connected, enrich factual/research questions with live trusted web telemetry (RAG)
  let webGroundingBlock = ''
  if (hasExternalBrain && needsLiveWebGrounding(prompt)) {
    const res = await performTrustedResearch(prompt).catch(() => null)
    if (res && res.findings.length > 0) {
      webGroundingBlock =
        `\n\nLIVE TRUSTED WEB TELEMETRY FOR THIS QUERY:\n` +
        res.findings
          .map((f, idx) => `[${idx + 1}] (${f.source}) ${f.title}: ${f.snippet}`)
          .join('\n') +
        `\nCite relevant sources concisely if helpful.`
    }
  }

  const systemPrompt = `${buildOsSystemContext(state, hud)}${webGroundingBlock}`

  // 2. Client-configured Google Gemini (Free tier / custom key)
  if (provider === 'gemini' && state.settings.geminiApiKey?.trim()) {
    try {
      const model = state.settings.geminiModel?.trim() || 'gemini-2.5-flash'
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(state.settings.geminiApiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              ...history.slice(-8).map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.text }],
              })),
              { role: 'user', parts: [{ text: prompt }] },
            ],
            generationConfig: { temperature: 0.65, maxOutputTokens: 700 },
          }),
        }
      )
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`)
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const rawReply = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
      if (rawReply) {
        const parsed = await executeModelActionTags(rawReply, state, actions, hud)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: `Gemini (${model})`,
          hudEffect: parsed.hudEffect,
        }
      }
    } catch {
      const fallback = await generateSmartLocalReply(prompt, state, actions)
      return {
        reply: `${fallback.reply}\n\n(Note: Gemini API call failed — verify your Gemini API key in Settings.)`,
        executedActions: [],
        providerLabel: fallback.providerLabel,
      }
    }
  }

  // 3. Client-configured Groq Llama 3.3 (Free ultra-fast cloud inference)
  if (provider === 'groq' && state.settings.groqApiKey?.trim()) {
    try {
      const model = state.settings.groqModel?.trim() || 'llama-3.3-70b-versatile'
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.settings.groqApiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(-8).map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })
      if (!res.ok) throw new Error(`Groq HTTP ${res.status}`)
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const rawReply = json.choices?.[0]?.message?.content?.trim()
      if (rawReply) {
        const parsed = await executeModelActionTags(rawReply, state, actions, hud)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: `Groq (${model})`,
          hudEffect: parsed.hudEffect,
        }
      }
    } catch {
      const fallback = await generateSmartLocalReply(prompt, state, actions)
      return {
        reply: `${fallback.reply}\n\n(Note: Groq request failed — verify your free Groq API key in Settings.)`,
        executedActions: [],
        providerLabel: fallback.providerLabel,
      }
    }
  }

  // 3. Client-configured Local Ollama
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
            { role: 'system', content: systemPrompt },
            ...history.slice(-8).map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`)
      const json = (await res.json()) as { message?: { content?: string } }
      const rawReply = json.message?.content?.trim()
      if (rawReply) {
        const parsed = await executeModelActionTags(rawReply, state, actions, hud)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: `Ollama (${model})`,
          hudEffect: parsed.hudEffect,
        }
      }
    } catch {
      const fallback = await generateSmartLocalReply(prompt, state)
      return {
        reply: `${fallback.reply}\n\n(Note: Could not reach Ollama at ${state.settings.ollamaUrl}.)`,
        executedActions: [],
        providerLabel: fallback.providerLabel,
      }
    }
  }

  // 4. Client-configured OpenAI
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
            { role: 'system', content: systemPrompt },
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
        const parsed = await executeModelActionTags(rawReply, state, actions, hud)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: `OpenAI (${model})`,
          hudEffect: parsed.hudEffect,
        }
      }
    } catch {
      const fallback = await generateSmartLocalReply(prompt, state)
      return {
        reply: `${fallback.reply}\n\n(Note: OpenAI request failed — verify API key in Settings.)`,
        executedActions: [],
        providerLabel: fallback.providerLabel,
      }
    }
  }

  // 5. Optional Vercel Serverless Hosted Neural Endpoint (if host env keys configured)
  try {
    const serverRes = await fetch('/api/jarvis-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemPrompt,
        messages: history.slice(-8),
        prompt,
      }),
    })
    if (serverRes.ok) {
      const serverJson = (await serverRes.json()) as {
        ok?: boolean
        reply?: string
        provider?: string
      }
      if (serverJson.ok && serverJson.reply) {
        const parsed = await executeModelActionTags(serverJson.reply, state, actions, hud)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: serverJson.provider || 'Cloud Neural Core',
          hudEffect: parsed.hudEffect,
        }
      }
    }
  } catch {
    // Offline or static preview: proceed smoothly to local smart core + live tools
  }

  const localResult = await generateSmartLocalReply(prompt, state, actions)
  return {
    reply: localResult.reply,
    executedActions: [],
    providerLabel: localResult.providerLabel,
  }
}
