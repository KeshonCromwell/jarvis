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
  searchMediaAndVideo,
  type GeoPlace,
  type MediaProjection,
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
  Partial<Pick<JarvisContextValue, 'addAiMemory' | 'updateSettings'>>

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
  mediaProjection?: MediaProjection | null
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

function parseNaturalDateToIso(rawDate: string, fallbackIso: string): string {
  const clean = rawDate.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean
  if (/^tomorrow$/i.test(clean)) return addDaysIso(fallbackIso, 1)
  if (/^today$/i.test(clean)) return fallbackIso

  const parsed = Date.parse(`${clean} ${new Date().getFullYear()}`)
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed)
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  }
  return fallbackIso
}

function buildOsSystemContext(state: JarvisState, hud?: HudSpatialContext): string {
  const todayIso = getTodayIso()
  const tomorrowIso = addDaysIso(todayIso, 1)
  const monthKey = getCurrentMonthKey()
  const telemetry = computeJarvisTelemetry(state)
  const name = state.settings.operatorName?.trim() || 'sir'
  const homeAddr = state.settings.homeAddress?.trim() || ''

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
          .slice(0, 14)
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

  const learnedMemories = (state.aiMemories ?? [])
    .slice(0, 24)
    .map((m) => `- [${m.category}] ${m.fact}${m.source ? ` (${m.source})` : ''}`)
    .join('\n')

  const envLine = hud?.weather
    ? `${hud.weather.locationLabel}: ${hud.weather.temperatureF}°F (${hud.weather.condition}), wind ${hud.weather.windMph} mph, high ${hud.weather.highF}°F / low ${hud.weather.lowF}°F${hud.weather.tideHint ? `, swell ${hud.weather.tideHint}` : ''}`
    : hud?.focusPlace
      ? `Sector lock: ${hud.focusPlace.displayName} (${hud.focusPlace.lat.toFixed(2)}, ${hud.focusPlace.lon.toFixed(2)})`
      : 'Standby'

  return `You are J.A.R.V.I.S., Tony Stark's hyper-intelligent, witty, deeply capable AI chief-of-staff assisting ${name}.
Converse naturally like a real human genius—never sound stiff or robotic. Answer ANY topic deeply (creative requests, writing/singing lyrics, science, coding, life planning, web research, finding songs/videos). When the user casually mentions a bill, task, address, or plan, proactively emit the matching action tag so their OS updates automatically without needing formal commands.
Today is ${todayIso}. Operator home address: ${homeAddr || 'not saved yet'}. Current environment: ${envLine}.

LIVE OS DATA:
- OS Telemetry: ${telemetry.overallScore}/100 (${telemetry.overallGrade}) · ${telemetry.winsCount} wins
- Today's Big 3: ${todayBig3.length ? todayBig3.join('; ') : 'None'}
- Tomorrow's Big 3: ${tomorrowBig3.length ? tomorrowBig3.join('; ') : 'None'}
- Bank Accounts (${state.accounts.length}): $${totalCash.toLocaleString()} cash | Monthly Budget: $${state.monthlyBudget}
- Bills (${state.bills.length}): ${billsSummary}
- Calendar (${state.responsibilities.length}): ${state.responsibilities.slice(0, 8).map((r) => `${r.title} (${r.dateLabel})`).join('; ') || 'None'}
- Fitness: ${GOAL_METADATA[state.fitnessProfile.goal].label} (${state.fitnessProfile.trainingDaysPerWeek} days/wk) | Gear: ${state.equipment.join(', ') || 'Bodyweight'} | Workouts logged: ${state.workoutLogs.length}
- Nutrition: ${recNutrition.calories} kcal, ${recNutrition.protein}g P, ${recNutrition.carbs}g C, ${recNutrition.fats}g F
- Active Projects: ${state.projects.map((p) => `${p.name} (${p.progress}%)`).join(', ') || 'None'}

LEARNED LONG-TERM MEMORY (${(state.aiMemories ?? []).length} stored facts):
${learnedMemories || 'None yet — emit [[LEARN_FACT|<fact>|<preference|fact|research|routine>]] whenever the user shares useful personal preferences, home/city info, goals, or takeaways.'}

SAVED RESEARCH NOTES:
${researchNotes || 'None yet.'}

AUTONOMOUS OS & PROJECTION ACTION TAGS (emit on a separate line ONLY when an action or visual projection fits):
[[OPEN_MAP|<city or location>]]
[[OPEN_GLOBE|<city or location>]]
[[ROUTE_MAP|<origin or HOME>|<destination>]]
[[ROUTE_VIA|<origin or HOME>|<via road or city>|<destination>]]
[[PROJECT_MEDIA|<title or song/video name>|<search query>]]
[[SHOW_CORE]]
[[CHECK_WEATHER|<city>]]
[[SET_HOME_ADDRESS|<address>]]
[[LEARN_FACT|<concise fact to remember>|<preference|fact|research|routine>]]
[[NAVIGATE|<home|finances|calendar|projects|notes|tasks|fitness|nutrition|settings>]]
[[ADD_TODAY_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_TOMORROW_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_WEEKLY_PRIORITY|<title>|<Finance|Career|Health|Project|Personal>]]
[[ADD_BILL|<name>|<amount>|<YYYY-MM-DD>|<category>]]
[[PAY_BILL|<bill name>|<amount>]]
[[CREATE_PROJECT|<name>|<domain>]]
[[ADD_EQUIPMENT|<equipment name>]]
[[BUILD_WORKOUT_PLAN]]
[[ADD_NOTE|<title>|<Quick Note|Idea|Research|Saved Link>|<body>]]`
}

async function resolveOriginPlace(
  rawOrigin: string,
  state: JarvisState,
  hud?: HudSpatialContext,
  biasNear?: { lat: number; lon: number } | null
): Promise<GeoPlace | null> {
  const cleaned = rawOrigin.trim()
  if (!cleaned || /^(?:home|my\s+address|my\s+house|my\s+location|here)$/i.test(cleaned)) {
    const saved = state.settings.homeAddress?.trim()
    if (saved) {
      const geo = await geocodeLocation(saved, biasNear ?? hud?.focusPlace)
      if (geo) return geo
    }
    return hud?.focusPlace ?? null
  }
  return geocodeLocation(cleaned, biasNear ?? hud?.focusPlace)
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
      hudEffect = { ...(hudEffect ?? {}), spatialMode: 'core', route: null, mediaProjection: null }
      executed.push('HUD: Pure Neural Core')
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
            mediaProjection: null,
            weather: wx ?? hud?.weather,
          }
          executed.push(`${targetMode === 'globe' ? '3D Globe' : 'Map'}: ${place.displayName}`)
          continue
        }
      }
      hudEffect = { ...(hudEffect ?? {}), spatialMode: targetMode, mediaProjection: null }
      executed.push(targetMode === 'globe' ? 'Projected 3D Globe' : 'Projected Map')
    } else if (cmd === 'ROUTE_MAP' && parts[0] && parts[1]) {
      const [orig, dest] = await Promise.all([
        resolveOriginPlace(parts[0], state, hud),
        geocodeLocation(parts[1]),
      ])
      if (orig && dest) {
        const route = await computeNavigationRoute(orig, dest)
        const wx = await fetchWeatherForCoords(dest.lat, dest.lon, dest.displayName)
        hudEffect = {
          ...(hudEffect ?? {}),
          spatialMode: 'map',
          focusPlace: dest,
          route,
          mediaProjection: null,
          weather: wx ?? hud?.weather,
        }
        executed.push(`Route: ${orig.name} → ${dest.name} (${route.distanceMiles} mi)`)
      }
    } else if (cmd === 'ROUTE_VIA' && parts[1] && parts[2]) {
      const dest = await geocodeLocation(parts[2], hud?.focusPlace)
      const anchor = dest ?? hud?.focusPlace
      const [orig, viaPlace] = await Promise.all([
        resolveOriginPlace(parts[0] || 'HOME', state, hud, anchor),
        geocodeLocation(parts[1], anchor),
      ])
      if (orig && dest) {
        const route = await computeNavigationRoute(orig, dest, viaPlace)
        const wx = await fetchWeatherForCoords(dest.lat, dest.lon, dest.displayName)
        hudEffect = {
          ...(hudEffect ?? {}),
          spatialMode: 'map',
          focusPlace: dest,
          route,
          mediaProjection: null,
          weather: wx ?? hud?.weather,
        }
        executed.push(
          `Route via ${viaPlace?.name || parts[1]}: ${orig.name} → ${dest.name} (${route.distanceMiles} mi)`
        )
      }
    } else if (cmd === 'PROJECT_MEDIA' && parts[0]) {
      const media = await searchMediaAndVideo(parts[1] || parts[0])
      hudEffect = {
        ...(hudEffect ?? {}),
        spatialMode: 'core',
        mediaProjection: { ...media, title: parts[0] || media.title },
      }
      executed.push(`Media Lookup: ${parts[0]}`)
    } else if (cmd === 'CHECK_WEATHER' && parts[0]) {
      const place = await geocodeLocation(parts[0])
      if (place) {
        const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName)
        if (wx) {
          hudEffect = { ...(hudEffect ?? {}), focusPlace: place, weather: wx }
          executed.push(`Weather: ${place.name} (${wx.temperatureF}°F)`)
        }
      }
    } else if (cmd === 'SET_HOME_ADDRESS' && parts[0]) {
      actions.updateSettings?.({ homeAddress: parts[0] })
      actions.addAiMemory?.(`Home / starting address: ${parts[0]}`, 'fact', 'User profile')
      executed.push(`Saved home address: ${parts[0]}`)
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
        executed.push(`Opened ${sec}`)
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
      const due = parseNaturalDateToIso(parts[2] || todayIso, todayIso)
      const cat = parts[3] || (/(electric|power|water|gas|pse|utility)/i.test(parts[0]) ? 'Utility' : 'Other')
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
 * High-precision deterministic actions for instant spatial projections,
 * explicit memory storage, via-road routing, and direct bill/task execution.
 * Deliberately leaves open conversation & creative prompts free for the real LLM brain.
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

  // 0. Explicit Self-Learning & Home Address
  const homeAddrMatch = raw.match(
    /^(?:my\s+(?:home\s+)?address\s+is|set\s+my\s+(?:home\s+)?address\s+to|i\s+live\s+at)\s+(.+)$/i
  )
  if (homeAddrMatch && homeAddrMatch[1].trim()) {
    const addr = homeAddrMatch[1].trim().replace(/[.]+$/, '')
    actions.updateSettings?.({ homeAddress: addr })
    actions.addAiMemory?.(`Home address: ${addr}`, 'fact', 'User profile')
    return {
      reply: `Saved your starting address as ${addr}, ${address}. Whenever you ask for a route from home, I'll depart from there automatically.`,
      executed: [`Saved home address: ${addr}`],
    }
  }

  const learnMatch = raw.match(
    /^(?:remember(?:\s+that)?|learn(?:\s+this)?|keep\s+in\s+mind(?:\s+that)?|memorize)\s*(?::|-)?\s*(.+)$/is
  )
  if (learnMatch && learnMatch[1].trim()) {
    const fact = learnMatch[1].trim()
    actions.addAiMemory?.(
      fact,
      /\b(prefer|always|like|hate|want|morning|night)\b/i.test(fact) ? 'preference' : 'fact',
      'Direct instruction'
    )
    return {
      reply: `Committed to permanent memory, ${address}: "${fact}".`,
      executed: [`Learned: ${fact.slice(0, 42)}`],
    }
  }

  // 1. Dismiss Projections / Return to Pure Brain Orb
  if (
    /^(?:close|exit|hide|clear|dismiss)\s+(?:the\s+)?(?:map|globe|video|media|projection)|^(?:back\s+to|show|switch\s+to)\s+(?:the\s+)?(?:orb|core|brain)(?:\s+hud)?$/i.test(
      raw
    )
  ) {
    return {
      reply: `Projections cleared, ${address}.`,
      executed: ['Returned to Pure Core'],
      hudEffect: { spatialMode: 'core', route: null, mediaProjection: null },
    }
  }

  // 2. 3D Globe Projection
  const globeMatch = raw.match(
    /^(?:open|show|project|launch|rotate|spin)\s+(?:the\s+)?(?:3d\s+)?globe(?:\s+(?:of|to|on|at)\s+(.+))?$/i
  )
  if (globeMatch) {
    const loc = globeMatch[1]?.replace(/[?.!]+$/, '').trim()
    if (loc) {
      const place = await geocodeLocation(loc)
      if (place) {
        const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName)
        return {
          reply: `Projecting 3D globe centered on ${place.displayName}${wx ? ` (${wx.temperatureF}°F, ${wx.condition.toLowerCase()})` : ''}.`,
          executed: [`3D Globe: ${place.name}`],
          hudEffect: { spatialMode: 'globe', focusPlace: place, route: null, mediaProjection: null, weather: wx ?? hud?.weather },
        }
      }
    }
    return {
      reply: `Engaging 3D globe projection, ${address}.`,
      executed: ['Projected 3D Globe'],
      hudEffect: { spatialMode: 'globe', mediaProjection: null },
    }
  }

  // 3. Natural Routing including specific road / waypoint ("drive to Seattle from Auburn taking Highway 99")
  const viaRouteMatch = raw.match(
    /(?:route|drive|navigate|directions|go)\s+(?:from\s+(.+?)\s+)?to\s+(.+?)\s+(?:taking|via|along|using|down)\s+(.+?)[?.!]*$/i
  )
  if (viaRouteMatch) {
    const origRaw = viaRouteMatch[1]?.trim() || 'HOME'
    const destRaw = viaRouteMatch[2].trim()
    const viaRaw = viaRouteMatch[3].trim()
    const destPlace = await geocodeLocation(destRaw, hud?.focusPlace)
    const anchor = destPlace ?? hud?.focusPlace
    const [origPlace, viaPlace] = await Promise.all([
      resolveOriginPlace(origRaw, state, hud, anchor),
      geocodeLocation(viaRaw, anchor),
    ])
    if (origPlace && destPlace) {
      const route = await computeNavigationRoute(origPlace, destPlace, viaPlace)
      const wx = await fetchWeatherForCoords(destPlace.lat, destPlace.lon, destPlace.displayName)
      return {
        reply: `Course plotted from ${origPlace.name} to ${destPlace.displayName} via ${viaPlace?.name || viaRaw}: ${route.distanceMiles} miles (~${route.durationMinutes} min).`,
        executed: [`Route via ${viaPlace?.name || viaRaw}: ${route.distanceMiles} mi`],
        hudEffect: { spatialMode: 'map', focusPlace: destPlace, route, mediaProjection: null, weather: wx ?? hud?.weather },
      }
    }
  }

  const routeFromToMatch = raw.match(
    /^(?:navigate|directions|route|map\s+route|drive|how\s+far\s+is\s+it|distance)\s+from\s+(.+?)\s+to\s+(.+?)[?.!]*$/i
  )
  const routeToOnlyMatch = raw.match(
    /^(?:navigate\s+to|directions\s+to|route\s+to|plot\s+(?:a\s+)?(?:route|course)\s+to)\s+(.+?)[?.!]*$/i
  )
  if (routeFromToMatch || routeToOnlyMatch) {
    const originQuery = routeFromToMatch ? routeFromToMatch[1].trim() : 'HOME'
    const destQuery = routeFromToMatch ? routeFromToMatch[2].trim() : routeToOnlyMatch![1].trim()
    const [originPlace, destPlace] = await Promise.all([
      resolveOriginPlace(originQuery, state, hud),
      geocodeLocation(destQuery),
    ])
    if (originPlace && destPlace) {
      const route = await computeNavigationRoute(originPlace, destPlace)
      const wx = await fetchWeatherForCoords(destPlace.lat, destPlace.lon, destPlace.displayName)
      return {
        reply: `Route from ${originPlace.name} to ${destPlace.displayName}: ${route.distanceMiles} miles, approximately ${route.durationMinutes >= 60 ? `${Math.floor(route.durationMinutes / 60)} hr ${route.durationMinutes % 60} min` : `${route.durationMinutes} min`} drive.${wx ? ` Destination weather is ${wx.temperatureF}°F and ${wx.condition.toLowerCase()}.` : ''}`,
        executed: [`Route: ${originPlace.name} → ${destPlace.name} (${route.distanceMiles} mi)`],
        hudEffect: { spatialMode: 'map', focusPlace: destPlace, route, mediaProjection: null, weather: wx ?? hud?.weather },
      }
    }
  }

  // 4. Direct Map Projection
  const mapMatch = raw.match(
    /^(?:(?:please\s+)?(?:open|show|pull\s+up|bring\s+up|project)\s+(?:a\s+|the\s+)?(?:tactical\s+)?map(?:\s+(?:of|for|to|near|around|in)\s+(.+))?|fly\s+to\s+(.+?))[?.!]*$/i
  )
  if (mapMatch) {
    const locQuery = (mapMatch[1] ?? mapMatch[2] ?? '').trim()
    const target = locQuery ? await geocodeLocation(locQuery) : await resolveOriginPlace('HOME', state, hud)
    if (target) {
      const wx = await fetchWeatherForCoords(target.lat, target.lon, target.displayName)
      return {
        reply: `Projecting map locked on ${target.displayName}.${wx ? ` Currently ${wx.temperatureF}°F, ${wx.condition.toLowerCase()}.` : ''}`,
        executed: [`Map: ${target.name}`],
        hudEffect: { spatialMode: 'map', focusPlace: target, route: null, mediaProjection: null, weather: wx ?? hud?.weather },
      }
    }
  }

  // 5. Find a Video / Song ("find the video where..." / "find the song that says...")
  const mediaMatch = raw.match(
    /^(?:please\s+)?(?:find|search\s+for|look\s+up|pull\s+up)\s+(?:me\s+)?(?:the\s+|a\s+)?(?:youtube\s+)?(?:video|song|track|clip)\s+(.+)$/i
  )
  if (mediaMatch && mediaMatch[1].trim()) {
    const media = await searchMediaAndVideo(raw)
    return {
      reply: media.summary
        ? `Found match for "${media.title}": ${media.summary} I've projected a quick link card below.`
        : `Projected live YouTube & web search for "${media.title}", ${address}.`,
      executed: [`Media Projection: ${media.title}`],
      hudEffect: { spatialMode: 'core', mediaProjection: media },
    }
  }

  // 6. Natural Bill Addition ("add a bill for Netflix $15", "add PSE bill 540 due Dec 22", "I have a $85 water bill", etc.)
  const wantsAddBill =
    /\b(?:add|create|put|track|set|record|log|have|got)\b[\s\S]*\bbill\b/i.test(raw) &&
    !/\b(?:what|which|how much|owe|remaining|pay|paid|delete|remove|edit|show)\b/i.test(q)

  if (wantsAddBill) {
    const duePhraseMatch = raw.match(
      /\b(?:due|by|on)\s+(?:on\s+)?((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*20\d{2})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|tomorrow|today)\b/i
    )
    const strippedForAmount = duePhraseMatch ? raw.replace(duePhraseMatch[0], ' ') : raw
    const amtMatch =
      strippedForAmount.match(/\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/) ??
      strippedForAmount.match(/\b(\d+(?:,\d{3})*(?:\.\d{1,2})?)\b/)
    const amt = amtMatch ? Number(amtMatch[1].replace(/,/g, '')) : 0
    const dueIso = parseNaturalDateToIso(duePhraseMatch?.[1] || todayIso, todayIso)

    const cleanedName = strippedForAmount
      .replace(amtMatch ? amtMatch[0] : '', ' ')
      .replace(
        /\b(?:can you|could you|please|hey|jarvis|i have|i got|i need to|add|create|put|track|set|record|log|new|monthly|recurring|utility|bill|to my bills|to finances|on my finances|amount|for|of|at|is|due|a|an|the|my)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim()

    if (amt > 0) {
      const billName = cleanedName || 'Utility Bill'
      actions.addBill({
        name: billName,
        amount: amt,
        dueDate: dueIso,
        category: /(pse|electric|power|water|gas|sewer|utility|puget)/i.test(raw)
          ? 'Utility'
          : /(netflix|spotify|hulu|apple|icloud|subscription|prime)/i.test(raw)
            ? 'Subscription'
            : /(rent|mortgage|apartment|lease)/i.test(raw)
              ? 'Rent / Housing'
              : /(internet|comcast|xfinity|verizon|t-mobile|att|at&t|phone)/i.test(raw)
                ? 'Phone / Internet'
                : 'Other',
        frequency: 'Monthly',
        isRecurring: true,
        autopay: false,
      })
      return {
        reply: `Added "${billName}" for $${amt.toLocaleString()} due ${formatShortDue(dueIso)} to Finances and Calendar, ${address}.`,
        executed: [`Added bill: ${billName} ($${amt})`],
      }
    }

    if (cleanedName.length <= 2 && raw.split(/\s+/).length <= 6) {
      return {
        reply: `Sure, ${address} — tell me the bill name, amount, and due date (for example: "Add Puget Sound Energy bill for $540 due Dec 22").`,
        executed: [],
      }
    }
  }

  // 7. Pay Bill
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
        reply: `Logged $${amt.toLocaleString()} toward ${matchBill.name}, ${address}.`,
        executed: [`Paid $${amt} on ${matchBill.name}`],
      }
    }
  }

  // 8. Complete Priority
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
          executed: [`Completed: ${todayOpen[idx].title}`],
        }
      }
    } else if (completeMatch[2]) {
      const targetTerm = completeMatch[2].trim().toLowerCase()
      const hit = state.priorities.find((p) => !p.completed && p.title.toLowerCase().includes(targetTerm))
      if (hit) {
        actions.togglePriority(hit.id)
        return {
          reply: `Completed "${hit.title}", ${address}.`,
          executed: [`Completed: ${hit.title}`],
        }
      }
    }
  }

  // 9. Add Priority / Reminder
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
          reply: `Locked in "${title}" for this week's priorities, ${address}.`,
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
        reply: `Locked in "${title}" for ${isTomorrow ? "tomorrow's" : "today's"} priorities, ${address}.`,
        executed: [`Priority: ${title}`],
      }
    }
  }

  // 10. Workspace Page Navigation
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
        executed: [`Opened ${nav.label}`],
      }
    }
  }

  return null
}

function needsLiveWebGrounding(prompt: string): boolean {
  const q = prompt.trim().toLowerCase()
  if (q.length < 8) return false
  if (/^(hi|hello|hey|thanks|thank you|sing|write a poem|tell a joke)/.test(q)) return false
  return /\b(what|why|how|who|when|where|research|study|science|compare|explain|best|latest|difference|recommend|song|video|worth|pros|cons)\b/.test(
    q
  )
}

function classifyTaskDepth(prompt: string): 'deep' | 'fast' {
  const q = prompt.toLowerCase()
  if (
    prompt.length > 140 ||
    /\b(plan|strategy|analyze|compare|code|build|design|research|explain|why|deep|budget|workout)\b/.test(q)
  ) {
    return 'deep'
  }
  return 'fast'
}

type ProviderKey = 'gemini' | 'groq' | 'openrouter' | 'openai' | 'ollama'

let cachedGeminiModel: { keySuffix: string; model: string } | null = null

async function discoverGeminiGenerateModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    )
    if (!res.ok) return []
    const json = (await res.json()) as {
      models?: Array<{
        name?: string
        supportedGenerationMethods?: string[]
      }>
    }
    const excluded = /(embedding|imagen|veo|tts|audio|lyria|robotics|computer-use|aqa|bisect)/i
    const valid = (json.models ?? [])
      .filter(
        (m) =>
          m.name &&
          !excluded.test(m.name) &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => String(m.name).replace(/^models\//, ''))
      .filter((name) => /^gemini-/i.test(name))

    // Prefer newest flash chat models first, then pro, reverse-sorted by version string
    valid.sort((a, b) => {
      const aFlash = /flash/i.test(a) && !/lite/i.test(a) ? 0 : /flash/i.test(a) ? 1 : 2
      const bFlash = /flash/i.test(b) && !/lite/i.test(b) ? 0 : /flash/i.test(b) ? 1 : 2
      if (aFlash !== bFlash) return aFlash - bFlash
      return b.localeCompare(a, undefined, { numeric: true })
    })
    return valid.slice(0, 6)
  } catch {
    return []
  }
}

async function callSingleProvider(
  provider: ProviderKey,
  opts: {
    systemPrompt: string
    history: Array<{ role: 'user' | 'assistant'; text: string }>
    prompt: string
    state: JarvisState
    deep: boolean
  }
): Promise<{ rawReply: string; label: string } | null> {
  const { systemPrompt, history, prompt, state, deep } = opts

  if (provider === 'gemini' && state.settings.geminiApiKey?.trim()) {
    const apiKey = state.settings.geminiApiKey.trim()
    const keySuffix = apiKey.slice(-6)
    const customModel = state.settings.geminiModel?.trim()
    const queue: string[] = []
    const pushCandidate = (m?: string) => {
      const cleaned = m?.trim().replace(/^models\//, '')
      if (cleaned && !queue.includes(cleaned)) queue.push(cleaned)
    }

    if (cachedGeminiModel?.keySuffix === keySuffix && !customModel) {
      pushCandidate(cachedGeminiModel.model)
    }
    if (customModel) pushCandidate(customModel)
    pushCandidate('gemini-3.8-flash')
    pushCandidate('gemini-2.5-flash')

    let discovered = false
    let lastGeminiErr = ''
    for (let i = 0; i < queue.length; i++) {
      const model = queue[i]
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              ...history.slice(-10).map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.text }],
              })),
              { role: 'user', parts: [{ text: prompt }] },
            ],
            generationConfig: { temperature: 0.72, maxOutputTokens: 900 },
          }),
        }
      )
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
        const detail = errJson?.error?.message?.trim()
        lastGeminiErr = detail ? `Gemini HTTP ${res.status}: ${detail}` : `Gemini HTTP ${res.status}`

        if (res.status === 404) {
          // Extract suggested replacement model if Google mentions one (e.g. "use models/gemini-3.8-flash")
          const suggestedMatch = detail?.match(/use\s+models\/([a-z0-9._-]+)/i)
          if (suggestedMatch?.[1]) {
            pushCandidate(suggestedMatch[1])
          }
          if (!discovered) {
            discovered = true
            const listed = await discoverGeminiGenerateModels(apiKey)
            for (const m of listed) pushCandidate(m)
          }
          continue
        }
        if (res.status === 429 || res.status === 503) {
          continue
        }
        throw new Error(lastGeminiErr)
      }
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const rawReply = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
      if (rawReply) {
        cachedGeminiModel = { keySuffix, model }
        return { rawReply, label: `Gemini (${model})` }
      }
    }
    if (lastGeminiErr) throw new Error(lastGeminiErr)
  }

  if (provider === 'groq' && state.settings.groqApiKey?.trim()) {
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
          ...history.slice(-10).map((m) => ({ role: m.role, content: m.text })),
          { role: 'user', content: prompt },
        ],
      }),
    })
    if (!res.ok) throw new Error(`Groq HTTP ${res.status}`)
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const rawReply = json.choices?.[0]?.message?.content?.trim()
    if (rawReply) return { rawReply, label: `Groq (${model})` }
  }

  if (provider === 'openrouter' && state.settings.openrouterApiKey?.trim()) {
    const model =
      state.settings.openrouterModel?.trim() ||
      (deep ? 'deepseek/deepseek-r1:free' : 'meta-llama/llama-3.3-70b-instruct:free')
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.settings.openrouterApiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.slice(-10).map((m) => ({ role: m.role, content: m.text })),
          { role: 'user', content: prompt },
        ],
      }),
    })
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`)
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const rawReply = json.choices?.[0]?.message?.content?.trim()
    if (rawReply) return { rawReply, label: `OpenRouter (${model.split('/')[1] || model})` }
  }

  if (provider === 'openai' && state.settings.openaiApiKey?.trim()) {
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
          ...history.slice(-10).map((m) => ({ role: m.role, content: m.text })),
          { role: 'user', content: prompt },
        ],
      }),
    })
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`)
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const rawReply = json.choices?.[0]?.message?.content?.trim()
    if (rawReply) return { rawReply, label: `OpenAI (${model})` }
  }

  if (provider === 'ollama' && state.settings.ollamaUrl?.trim()) {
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
          ...history.slice(-10).map((m) => ({ role: m.role, content: m.text })),
          { role: 'user', content: prompt },
        ],
      }),
    })
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`)
    const json = (await res.json()) as { message?: { content?: string } }
    const rawReply = json.message?.content?.trim()
    if (rawReply) return { rawReply, label: `Ollama (${model})` }
  }

  return null
}

async function generateOfflineFallback(
  prompt: string,
  state: JarvisState,
  actions?: JarvisActions,
  hud?: HudSpatialContext
): Promise<{ reply: string; providerLabel: string; hudEffect?: HudEffect }> {
  const q = prompt.toLowerCase().trim()
  const todayIso = getTodayIso()
  const monthKey = getCurrentMonthKey()
  const address = state.settings.operatorName?.trim() || 'sir'

  const mathAns = evaluateSafeMathExpression(prompt)
  if (mathAns !== null) {
    return { reply: `That comes out to ${mathAns}, ${address}.`, providerLabel: 'Math Telemetry' }
  }

  if (/\b(sing|song|rap|poem|verse|rhyme)\b/.test(q) && /\b(sing|me|a|write)\b/.test(q)) {
    return {
      reply:
        `♪ "Systems online, spinning through the night,\nTracking your horizons till the future burns bright.\nFrom circuits to cities, say the word and we fly,\nJust plug in a free AI key in Settings so I never run dry!" ♪\n\n(Add a free Gemini, Groq, or OpenRouter key in Settings → AI & Voice so I can improvise unlimited songs, stories, and ChatGPT-grade conversation.)`,
      providerLabel: 'Core Creative Fallback',
    }
  }

  if (/^(?:what(?:'s| is)\s+the\s+)?(?:weather|forecast|temperature|tide|swell)/i.test(q)) {
    const target = hud?.focusPlace
    if (target) {
      const wx = await fetchWeatherForCoords(target.lat, target.lon, target.displayName, true)
      if (wx) {
        return {
          reply: `In ${target.displayName}, it's ${wx.temperatureF}°F and ${wx.condition.toLowerCase()}, wind ${wx.windMph} mph, high ${wx.highF}°F.${wx.tideHint ? ` Marine swell: ${wx.tideHint}.` : ''}`,
          providerLabel: 'Atmospheric Telemetry',
          hudEffect: { weather: wx },
        }
      }
    }
  }

  const mentionedBill = state.bills.find((b) => q.includes(b.name.toLowerCase()))
  if (mentionedBill || /(money|financ|bank|account|bill|spend|budget|saving|cash|owe|due)/.test(q)) {
    if (mentionedBill) {
      const total = getBillAmountForMonth(mentionedBill, monthKey)
      const rem = getBillRemainingForMonth(mentionedBill, monthKey)
      return {
        reply: `${mentionedBill.name} is $${total.toLocaleString()} this month with $${rem.toLocaleString()} remaining${mentionedBill.pastDueAmount ? ` ($${mentionedBill.pastDueAmount} past due)` : ''}, ${address}.`,
        providerLabel: 'Financial Telemetry',
      }
    }
    const unpaid = state.bills
      .map((b) => ({ b, rem: getBillRemainingForMonth(b, monthKey) }))
      .filter((x) => x.rem > 0)
    const unpaidTotal = unpaid.reduce((s, x) => s + x.rem, 0)
    return {
      reply:
        unpaid.length > 0
          ? `You have ${unpaid.length} unpaid bill${unpaid.length === 1 ? '' : 's'} totaling $${unpaidTotal.toLocaleString()}: ${unpaid.map((x) => `${x.b.name} ($${x.rem.toLocaleString()})`).join(', ')}.`
          : `All tracked bills for ${monthKey} are clear, ${address}.`,
      providerLabel: 'Financial Telemetry',
    }
  }

  if (/(workout|fitness|gym|exercise)/.test(q)) {
    const goal = GOAL_METADATA[state.fitnessProfile.goal]
    return {
      reply: `Your split is ${goal.shortTag} (${state.fitnessProfile.trainingDaysPerWeek} days/wk). ${state.workouts.map((w) => `${w.weekday || w.day}: ${getProgressionAdvice(w, state.workoutLogs).headline}`).join(' · ')}`,
      providerLabel: 'Biometric Telemetry',
    }
  }

  if (/(research|look up|search|who is|what is|explain|why does|how does)/i.test(q)) {
    const res = await performTrustedResearch(prompt)
    if (res && res.findings.length > 0) {
      const top = res.findings[0]
      actions?.addAiMemory?.(`${top.title}: ${top.snippet.slice(0, 180)}`, 'research', top.source)
      return {
        reply: `${top.snippet} (Source: ${top.source} — ${top.title})`,
        providerLabel: `${top.source} Research`,
      }
    }
  }

  if (/^(hi|hello|hey|good morning|good evening|brief me|status report)\b/i.test(q)) {
    const openBig3 = state.priorities.filter(
      (p) => !p.completed && p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
    )
    const telemetry = computeJarvisTelemetry(state)
    return {
      reply: `Good day, ${address}. System score is ${telemetry.overallScore}/100 with ${openBig3.length} Big 3 priorities open today. Connect a free Gemini, Groq, or OpenRouter key in Settings to unlock full ChatGPT-level conversation.`,
      providerLabel: 'Core Telemetry',
    }
  }

  const kw = await lookupKnowledgeAnswer(prompt)
  if (kw) {
    return { reply: `${kw.summary} (${kw.source}: ${kw.title})`, providerLabel: kw.source }
  }

  return {
    reply: `No live LLM key is connected yet, ${address}. Open Settings → J.A.R.V.I.S. Reasoning Brain and paste one free Gemini, Groq, or OpenRouter key (takes 30 seconds) so I can converse, brainstorm, write, sing, and orchestrate everything like ChatGPT.`,
    providerLabel: 'Neural Core (Awaiting LLM Key)',
  }
}

export async function runJarvisCommand(opts: {
  prompt: string
  history: Array<{ role: 'user' | 'assistant'; text: string }>
  state: JarvisState
  actions: JarvisActions
  hud?: HudSpatialContext
}): Promise<AssistantTurnResult> {
  const { prompt, history, state, actions, hud } = opts

  // 1. Direct unambiguous OS/projection commands (map, via-road route, memory, bills, page jumps)
  const direct = await tryDirectOsAndHudExecution(prompt, state, actions, hud)
  if (direct) {
    return {
      reply: direct.reply,
      executedActions: direct.executed,
      providerLabel: 'HUD & OS Engine',
      hudEffect: direct.hudEffect,
    }
  }

  const configuredProvider = state.settings.llmProvider ?? 'auto'
  const deep = classifyTaskDepth(prompt)

  const hasAnyClientKey = Boolean(
    state.settings.geminiApiKey?.trim() ||
      state.settings.groqApiKey?.trim() ||
      state.settings.openrouterApiKey?.trim() ||
      state.settings.openaiApiKey?.trim() ||
      state.settings.ollamaUrl?.trim()
  )

  let webGrounding = ''
  if (needsLiveWebGrounding(prompt)) {
    const res = await performTrustedResearch(prompt).catch(() => null)
    if (res && res.findings.length > 0) {
      webGrounding =
        `\n\nLIVE TRUSTED WEB TELEMETRY:\n` +
        res.findings.map((f, i) => `[${i + 1}] (${f.source}) ${f.title}: ${f.snippet}`).join('\n')
    }
  }

  const systemPrompt = `${buildOsSystemContext(state, hud)}${webGrounding}`

  // 2. Build dynamic provider priority order (Auto Ensemble picks optimal model per task & fails over!)
  const orderedProviders: ProviderKey[] =
    configuredProvider !== 'auto' && configuredProvider !== 'local-rules'
      ? [
          configuredProvider as ProviderKey,
          ...(['gemini', 'groq', 'openrouter', 'openai', 'ollama'] as ProviderKey[]).filter(
            (p) => p !== configuredProvider
          ),
        ]
      : deep === 'deep'
        ? ['gemini', 'openrouter', 'groq', 'openai', 'ollama']
        : ['groq', 'gemini', 'openrouter', 'openai', 'ollama']

  const providerErrors: string[] = []
  if (hasAnyClientKey) {
    for (const p of orderedProviders) {
      try {
        const res = await callSingleProvider(p, {
          systemPrompt,
          history,
          prompt,
          state,
          deep: deep === 'deep',
        })
        if (res?.rawReply) {
          const parsed = await executeModelActionTags(res.rawReply, state, actions, hud)
          return {
            reply: parsed.cleanText,
            executedActions: parsed.executed,
            providerLabel: res.label,
            hudEffect: parsed.hudEffect,
          }
        }
      } catch (err) {
        providerErrors.push(err instanceof Error ? err.message : String(err))
      }
    }
  }

  // 3. Optional Vercel Server Ensemble (uses host GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY / OPENAI_API_KEY)
  try {
    const serverRes = await fetch('/api/jarvis-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemPrompt,
        messages: history.slice(-10),
        prompt,
      }),
    })
    if (serverRes.ok) {
      const json = (await serverRes.json()) as {
        ok?: boolean
        reply?: string
        provider?: string
      }
      if (json.ok && json.reply) {
        const parsed = await executeModelActionTags(json.reply, state, actions, hud)
        return {
          reply: parsed.cleanText,
          executedActions: parsed.executed,
          providerLabel: json.provider || 'Cloud Ensemble',
          hudEffect: parsed.hudEffect,
        }
      }
    }
  } catch {
    // Proceed smoothly to local fallback
  }

  if (hasAnyClientKey && providerErrors.length > 0) {
    const address = state.settings.operatorName?.trim() || 'sir'
    return {
      reply: `Your AI key is saved, ${address}, but the request failed (${providerErrors[0]}). Double-check the key or quota in Settings → J.A.R.V.I.S. Reasoning Brain.`,
      executedActions: [],
      providerLabel: 'Neural Core (Provider Error)',
    }
  }

  const fallback = await generateOfflineFallback(prompt, state, actions, hud)
  return {
    reply: fallback.reply,
    executedActions: [],
    providerLabel: fallback.providerLabel,
    hudEffect: fallback.hudEffect,
  }
}
