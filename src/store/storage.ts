import {
  DASHBOARD_WIDGET_CATALOG,
  FRESH_JARVIS_STATE,
  NAV_ITEMS,
} from '../data/sampleData'
import type { DashboardWidgetConfig, JarvisState } from '../types/jarvis'

const STORAGE_KEY = 'jarvis_personal_os_v3'

/**
 * Local-first storage adapter.
 * Structured so Tauri SQLite / filesystem persistence can replace localStorage later
 * without changing any UI components.
 */
export function normalizeJarvisState(parsed: Partial<JarvisState> | null | undefined): JarvisState {
  if (!parsed || typeof parsed !== 'object') {
    return FRESH_JARVIS_STATE
  }

  const validSection = NAV_ITEMS.find((item) => item.id === parsed.activeSection)?.id

  return {
    ...FRESH_JARVIS_STATE,
    ...parsed,
    version: FRESH_JARVIS_STATE.version,
    activeSection: validSection ?? FRESH_JARVIS_STATE.activeSection,
    settings: {
      ...FRESH_JARVIS_STATE.settings,
      ...(parsed.settings ?? {}),
      systemTitle:
        parsed.settings?.systemTitle === 'PERSONAL OS'
          ? ''
          : parsed.settings?.systemTitle ?? '',
    },
    widgets: (() => {
      if (!Array.isArray(parsed.widgets)) return FRESH_JARVIS_STATE.widgets
      const hasLegacy = parsed.widgets.some((w) => {
        const rawId = w.id as string
        return rawId === 'living-tree' || rawId === 'progression-system'
      })
      if (hasLegacy) return FRESH_JARVIS_STATE.widgets
      const validIds = new Set<string>(DASHBOARD_WIDGET_CATALOG.map((c) => c.id))
      return parsed.widgets.filter((w): w is DashboardWidgetConfig =>
        Boolean(w && typeof w.id === 'string' && validIds.has(w.id))
      )
    })(),
    nutritionTargets: {
      ...FRESH_JARVIS_STATE.nutritionTargets,
      ...(parsed.nutritionTargets ?? {}),
    },
    accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    bills: Array.isArray(parsed.bills)
      ? parsed.bills.map((b) => ({
          ...b,
          isRecurring: b.isRecurring ?? b.frequency !== 'One-Time',
          isVariableAmount: Boolean(b.isVariableAmount),
          monthlyAmounts: b.monthlyAmounts ?? {},
          paidAmounts: b.paidAmounts ?? {},
          paidMonths: b.paidMonths ?? {},
        }))
      : [],
    savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
    priorities: Array.isArray(parsed.priorities) ? parsed.priorities : [],
    responsibilities: Array.isArray(parsed.responsibilities) ? parsed.responsibilities : [],
    notes: Array.isArray(parsed.notes)
      ? parsed.notes.map((n) => ({
          ...n,
          tags: Array.isArray(n.tags) ? n.tags : [],
          pinned: Boolean(n.pinned),
        }))
      : [],
    equipment: Array.isArray(parsed.equipment) ? parsed.equipment : [],
    fitnessProfile: {
      ...FRESH_JARVIS_STATE.fitnessProfile,
      ...(parsed.fitnessProfile ?? {}),
    },
    weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : [],
    workouts:
      Array.isArray(parsed.workouts) &&
      parsed.workouts.length === 7 &&
      parsed.workouts.some((w) => Array.isArray(w.muscleTargets))
        ? parsed.workouts
        : FRESH_JARVIS_STATE.workouts,
    workoutLogs: Array.isArray(parsed.workoutLogs) ? parsed.workoutLogs : [],
    meals: Array.isArray(parsed.meals) ? parsed.meals : [],
    projects: Array.isArray(parsed.projects)
      ? parsed.projects.map((p) => ({
          ...p,
          description: p.description ?? '',
          boardTasks: Array.isArray(p.boardTasks)
            ? p.boardTasks.map((t) => ({ ...t, notes: t.notes ?? '' }))
            : [],
          milestones: Array.isArray(p.milestones) ? p.milestones : [],
          projectNotes: Array.isArray(p.projectNotes) ? p.projectNotes : [],
          links: Array.isArray(p.links) ? p.links : [],
        }))
      : [],
    aiMemories: Array.isArray(parsed.aiMemories) ? parsed.aiMemories : [],
  }
}

export function loadJarvisState(): JarvisState {
  try {
    // Wipe legacy v2 test data once so users begin with a completely clean v3 slate
    if (window.localStorage.getItem('jarvis_personal_os_v2')) {
      window.localStorage.removeItem('jarvis_personal_os_v2')
    }
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return FRESH_JARVIS_STATE

    const parsed = JSON.parse(raw) as Partial<JarvisState>
    const normalized = normalizeJarvisState(parsed)
    return {
      ...normalized,
      activeSection: 'home',
    }
  } catch {
    return FRESH_JARVIS_STATE
  }
}

export function saveJarvisState(state: JarvisState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export function clearJarvisState(): JarvisState {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore
  }
  return FRESH_JARVIS_STATE
}

export function estimateStorageBytes(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? new Blob([raw]).size : 0
  } catch {
    return 0
  }
}
