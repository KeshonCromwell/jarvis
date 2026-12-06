import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Edit3,
  Layers,
  Plus,
  RotateCcw,
  Star,
  Target,
  Trash2,
} from 'lucide-react'
import ActionMenu from '../components/ActionMenu'
import { useJarvis } from '../store/useJarvis'
import type { PriorityItem } from '../types/jarvis'
import {
  addDaysIso,
  formatDayHeading,
  getDaysInWeek,
  getQuarterBounds,
  getQuarterKey,
  getQuarterWeeks,
  getTodayIso,
  getWeekQuarterKey,
  getWeekStartIso,
  shiftQuarterKey,
} from '../utils/taskDates'

type TasksViewMode = 'daily' | 'weekly' | 'quarterly'

const DOMAINS: PriorityItem['domain'][] = ['Project', 'Finance', 'Health', 'Career', 'Personal']

export default function TasksPage() {
  const { state, togglePriority, addPriority, updatePriority, deletePriority } = useJarvis()

  const todayIso = getTodayIso()
  const currentWeekStartIso = getWeekStartIso(todayIso)
  const currentQuarterKey = getWeekQuarterKey(currentWeekStartIso)

  const [mode, setMode] = useState<TasksViewMode>('daily')
  const [selectedQuarterKey, setSelectedQuarterKey] = useState<string>(currentQuarterKey)
  const [activeDayIso, setActiveDayIso] = useState<string>(todayIso)
  const [activeWeekStartIso, setActiveWeekStartIso] = useState<string>(currentWeekStartIso)

  // Daily form state
  const [dailyTitle, setDailyTitle] = useState('')
  const [dailyDomain, setDailyDomain] = useState<PriorityItem['domain']>('Project')
  const [dailyAsMajor, setDailyAsMajor] = useState(true)
  const [dailyLinkedWeekId, setDailyLinkedWeekId] = useState('')

  // Weekly form state
  const [weeklyTitle, setWeeklyTitle] = useState('')
  const [weeklyDomain, setWeeklyDomain] = useState<PriorityItem['domain']>('Project')
  const [weeklyAsMajor, setWeeklyAsMajor] = useState(true)
  const [weeklyLinkedQuarterId, setWeeklyLinkedQuarterId] = useState('')

  // Quarterly form state
  const [quarterTitle, setQuarterTitle] = useState('')
  const [quarterDomain, setQuarterDomain] = useState<PriorityItem['domain']>('Project')
  const [quarterAsMajor, setQuarterAsMajor] = useState(true)

  // Inline edit modal/state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDomain, setEditDomain] = useState<PriorityItem['domain']>('Project')
  const [editDateIso, setEditDateIso] = useState('')

  const quarterBounds = useMemo(() => getQuarterBounds(selectedQuarterKey), [selectedQuarterKey])
  const quarterWeeks = useMemo(() => getQuarterWeeks(selectedQuarterKey), [selectedQuarterKey])

  // Helpers to read tasks cleanly across scopes (preserving legacy items without dates)
  const getDailyTasksFor = (iso: string) =>
    state.priorities.filter(
      (p) => p.scope === 'daily' && (p.dateIso === iso || (!p.dateIso && iso === todayIso))
    )

  const getWeeklyTasksFor = (weekStartIso: string) =>
    state.priorities.filter(
      (p) =>
        p.scope === 'weekly' &&
        (p.weekStartIso === weekStartIso || (!p.weekStartIso && weekStartIso === currentWeekStartIso))
    )

  const getQuarterlyTasksFor = (qKey: string) =>
    state.priorities.filter(
      (p) =>
        p.scope === 'quarterly' &&
        (p.quarterKey === qKey || (!p.quarterKey && qKey === currentQuarterKey))
    )

  // Active Day derived slices
  const yesterdayIso = addDaysIso(todayIso, -1)
  const tomorrowIso = addDaysIso(todayIso, 1)

  const activeDayHeading = formatDayHeading(activeDayIso, todayIso)
  const activeDayTasks = getDailyTasksFor(activeDayIso)
  const activeDayMajor = activeDayTasks.filter((p) => p.isMajor)
  const activeDayBacklog = activeDayTasks.filter((p) => !p.isMajor)

  const activeDayWeekStart = getWeekStartIso(activeDayIso)
  const activeDayWeekTasks = getWeeklyTasksFor(activeDayWeekStart)
  const activeDayWeekMajor = activeDayWeekTasks.filter((p) => p.isMajor)

  // Yesterday carry-over candidates (incomplete daily tasks from yesterday)
  const yesterdayIncomplete = getDailyTasksFor(yesterdayIso).filter((p) => !p.completed)

  // Multi-day runway strip: Yesterday + Today + Tomorrow + next 5 days (8 days)
  const runwayDays = useMemo(() => {
    return Array.from({ length: 8 }, (_, idx) => {
      const iso = addDaysIso(todayIso, idx - 1)
      const info = formatDayHeading(iso, todayIso)
      const items = state.priorities.filter(
        (p) => p.scope === 'daily' && (p.dateIso === iso || (!p.dateIso && iso === todayIso))
      )
      const major = items.filter((p) => p.isMajor)
      const majorDone = major.filter((p) => p.completed).length
      const parts = info.primary.split(', ')
      const dayShort = parts[0] ?? ''
      const dateRest = parts[1] ?? ''
      return {
        iso,
        dayShort,
        dateRest,
        badge: info.badge,
        majorCount: major.length,
        majorDone,
        totalCount: items.length,
        majorItems: major,
      }
    })
  }, [state.priorities, todayIso])

  // Lookahead upcoming 7 days starting after activeDayIso
  const lookaheadDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysIso(activeDayIso, i + 1)
      const heading = formatDayHeading(iso, todayIso)
      const items = state.priorities.filter(
        (p) => p.scope === 'daily' && (p.dateIso === iso || (!p.dateIso && iso === todayIso))
      )
      return {
        iso,
        heading,
        items,
        major: items.filter((p) => p.isMajor),
        extra: items.filter((p) => !p.isMajor),
      }
    })
  }, [activeDayIso, state.priorities, todayIso])

  // Active Week derived slices
  const effectiveWeekStartIso = quarterWeeks.some((w) => w.weekStartIso === activeWeekStartIso)
    ? activeWeekStartIso
    : quarterWeeks.some((w) => w.weekStartIso === currentWeekStartIso)
      ? currentWeekStartIso
      : quarterWeeks[0]?.weekStartIso ?? currentWeekStartIso

  const selectedWeekInfo =
    quarterWeeks.find((w) => w.weekStartIso === effectiveWeekStartIso) ?? quarterWeeks[0]
  const activeWeekTasks = getWeeklyTasksFor(effectiveWeekStartIso)
  const activeWeekMajor = activeWeekTasks.filter((p) => p.isMajor)
  const activeWeekBacklog = activeWeekTasks.filter((p) => !p.isMajor)
  const activeWeekDays = useMemo(
    () => getDaysInWeek(effectiveWeekStartIso),
    [effectiveWeekStartIso]
  )

  // Active Quarter derived slices
  const quarterlyObjectives = getQuarterlyTasksFor(selectedQuarterKey)
  const quarterlyMajor = quarterlyObjectives.filter((p) => p.isMajor)
  const quarterlySupport = quarterlyObjectives.filter((p) => !p.isMajor)

  // Global KPI stats
  const todayTasks = getDailyTasksFor(todayIso)
  const todayBig3 = todayTasks.filter((p) => p.isMajor)
  const todayBig3Done = todayBig3.filter((p) => p.completed).length
  const tomorrowBig3 = getDailyTasksFor(tomorrowIso).filter((p) => p.isMajor)
  const currentWeekBig3 = getWeeklyTasksFor(currentWeekStartIso).filter((p) => p.isMajor)
  const currentWeekBig3Done = currentWeekBig3.filter((p) => p.completed).length
  const currentQuarterWeekIdx =
    quarterWeeks.findIndex((w) => w.weekStartIso === currentWeekStartIso) + 1

  const quarterDoneCount = quarterlyObjectives.filter((p) => p.completed).length

  // Lookup maps for linked parent badges
  const priorityById = useMemo(() => {
    const map = new Map<string, PriorityItem>()
    for (const p of state.priorities) {
      map.set(p.id, p)
    }
    return map
  }, [state.priorities])

  function handleQuarterStep(delta: number) {
    const nextQ = shiftQuarterKey(selectedQuarterKey, delta)
    setSelectedQuarterKey(nextQ)
    const nextWeeks = getQuarterWeeks(nextQ)
    if (nextWeeks.some((w) => w.weekStartIso === currentWeekStartIso)) {
      setActiveWeekStartIso(currentWeekStartIso)
    } else if (nextWeeks[0]) {
      setActiveWeekStartIso(nextWeeks[0].weekStartIso)
    }
  }

  function jumpToCurrentPeriod() {
    setSelectedQuarterKey(currentQuarterKey)
    setActiveWeekStartIso(currentWeekStartIso)
    setActiveDayIso(todayIso)
  }

  function handleAddDaily(e: React.FormEvent) {
    e.preventDefault()
    if (!dailyTitle.trim()) return
    const wantMajor = dailyAsMajor && activeDayMajor.length < 3
    addPriority(dailyTitle, dailyDomain, 'daily', wantMajor, activeDayIso, {
      weekStartIso: activeDayWeekStart,
      quarterKey: getWeekQuarterKey(activeDayWeekStart),
      linkedWeekId: dailyLinkedWeekId || undefined,
    })
    setDailyTitle('')
  }

  function handleAddWeekly(e: React.FormEvent) {
    e.preventDefault()
    if (!weeklyTitle.trim()) return
    const wantMajor = weeklyAsMajor && activeWeekMajor.length < 3
    addPriority(weeklyTitle, weeklyDomain, 'weekly', wantMajor, undefined, {
      weekStartIso: effectiveWeekStartIso,
      quarterKey: selectedQuarterKey,
      linkedQuarterId: weeklyLinkedQuarterId || undefined,
    })
    setWeeklyTitle('')
  }

  function handleAddQuarterly(e: React.FormEvent) {
    e.preventDefault()
    if (!quarterTitle.trim()) return
    const wantMajor = quarterAsMajor && quarterlyMajor.length < 3
    addPriority(quarterTitle, quarterDomain, 'quarterly', wantMajor, undefined, {
      quarterKey: selectedQuarterKey,
    })
    setQuarterTitle('')
  }

  function pushWeeklyToDay(weeklyItem: PriorityItem, targetIso: string) {
    const existingMajor = getDailyTasksFor(targetIso).filter((p) => p.isMajor)
    const weekIso = getWeekStartIso(targetIso)
    addPriority(weeklyItem.title, weeklyItem.domain, 'daily', existingMajor.length < 3, targetIso, {
      weekStartIso: weekIso,
      quarterKey: getWeekQuarterKey(weekIso),
      linkedWeekId: weeklyItem.id,
    })
  }

  function carryOverTaskToDay(task: PriorityItem, targetIso: string) {
    const existingMajor = getDailyTasksFor(targetIso).filter((p) => p.isMajor)
    const willBeMajor = task.isMajor && existingMajor.length < 3
    updatePriority(task.id, {
      dateIso: targetIso,
      isMajor: willBeMajor,
      quarterKey: getQuarterKey(targetIso),
    })
  }

  function toggleMajorStatus(task: PriorityItem, currentMajorCount: number) {
    if (!task.isMajor && currentMajorCount >= 3) {
      return
    }
    updatePriority(task.id, { isMajor: !task.isMajor })
  }

  function startEdit(task: PriorityItem) {
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditDomain(task.domain)
    setEditDateIso(task.dateIso ?? todayIso)
  }

  function saveEdit(task: PriorityItem) {
    if (!editTitle.trim()) return
    updatePriority(task.id, {
      title: editTitle.trim(),
      domain: editDomain,
      ...(task.scope === 'daily' ? { dateIso: editDateIso || task.dateIso } : {}),
    })
    setEditingId(null)
  }

  function renderPriorityCard(
    item: PriorityItem,
    options: {
      slotNumber?: number
      majorCountInGroup: number
      showMoveToTomorrow?: boolean
      showPushToToday?: boolean
      pushToDayIso?: string
    }
  ) {
    const isEditing = editingId === item.id
    const parentWeek = item.linkedWeekId ? priorityById.get(item.linkedWeekId) : undefined
    const parentQuarter = item.linkedQuarterId
      ? priorityById.get(item.linkedQuarterId)
      : undefined

    if (isEditing) {
      return (
        <div key={item.id} className="priority-major-card task-edit-card">
          <div className="task-edit-row">
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Priority title..."
              autoFocus
            />
            <select
              value={editDomain}
              onChange={(e) => setEditDomain(e.target.value as PriorityItem['domain'])}
              aria-label="Domain"
            >
              {DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            {item.scope === 'daily' && (
              <input
                type="date"
                value={editDateIso}
                onChange={(e) => setEditDateIso(e.target.value)}
                onClick={(e) => e.currentTarget.showPicker?.()}
                aria-label="Scheduled date"
              />
            )}
            <button
              type="button"
              className="os-btn os-btn-primary"
              onClick={() => saveEdit(item)}
            >
              Save
            </button>
            <button
              type="button"
              className="os-btn"
              onClick={() => setEditingId(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )
    }

    const menuItems = [
      {
        label: item.completed ? 'Mark incomplete' : 'Mark complete',
        icon: <Check size={13} />,
        onClick: () => togglePriority(item.id),
      },
      {
        label: 'Edit',
        icon: <Edit3 size={13} />,
        onClick: () => startEdit(item),
      },
      ...(item.isMajor || options.majorCountInGroup < 3
        ? [
            {
              label: item.isMajor ? 'Move to supporting list' : 'Promote to Top 3',
              icon: <Star size={13} />,
              onClick: () => toggleMajorStatus(item, options.majorCountInGroup),
            },
          ]
        : []),
      ...(options.showMoveToTomorrow && item.scope === 'daily'
        ? [
            {
              label: activeDayIso === todayIso ? 'Move to Tomorrow' : 'Move to Today',
              icon: <ArrowRight size={13} />,
              onClick: () =>
                carryOverTaskToDay(item, activeDayIso === todayIso ? tomorrowIso : todayIso),
            },
          ]
        : []),
      ...(options.pushToDayIso
        ? [
            {
              label: `Add to ${options.pushToDayIso === todayIso ? 'Today' : 'Active Day'}`,
              icon: <Plus size={13} />,
              onClick: () => pushWeeklyToDay(item, options.pushToDayIso!),
            },
          ]
        : []),
      ...(options.showPushToToday && item.scope === 'daily' && item.dateIso !== todayIso
        ? [
            {
              label: 'Pull to Today',
              icon: <ArrowRight size={13} />,
              onClick: () => carryOverTaskToDay(item, todayIso),
            },
          ]
        : []),
      {
        label: 'Delete',
        icon: <Trash2 size={13} />,
        danger: true,
        onClick: () => deletePriority(item.id),
      },
    ]

    return (
      <div
        key={item.id}
        className={`${item.isMajor ? 'priority-major-card' : 'priority-row'} ${
          item.completed ? 'completed' : ''
        }`}
      >
        <button
          type="button"
          className={`priority-check ${item.completed ? 'checked' : ''}`}
          onClick={() => togglePriority(item.id)}
          aria-label={`Toggle ${item.title}`}
        >
          {item.completed && <Check size={13} strokeWidth={2.5} />}
        </button>

        <div className="priority-text-wrap">
          <div className="priority-title">{item.title}</div>
          <div className="priority-meta">
            {options.slotNumber !== undefined && (
              <>
                <span className="task-slot-tag">
                  {item.scope === 'weekly'
                    ? `W${options.slotNumber}`
                    : item.scope === 'quarterly'
                      ? `Q${options.slotNumber}`
                      : `P${options.slotNumber}`}
                </span>
                <span>·</span>
              </>
            )}
            <span>{item.domain}</span>
            {parentWeek && (
              <>
                <span>·</span>
                <span className="task-link-tag">↳ {parentWeek.title}</span>
              </>
            )}
            {parentQuarter && (
              <>
                <span>·</span>
                <span className="task-link-tag">↳ {parentQuarter.title}</span>
              </>
            )}
          </div>
        </div>

        <ActionMenu ariaLabel="Priority actions" items={menuItems} />
      </div>
    )
  }

  return (
    <section className="tasks-workspace">
      {/* Header + Quarter Control + View Mode */}
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">
            EXECUTION SYSTEM · {quarterBounds.label}
          </div>
          <h1>Tasks</h1>
          <p>
            Quarterly direction broken into Weekly Top 3 sprints and Daily Big 3 execution.
          </p>
        </div>

        <div className="tasks-header-controls">
          <div className="quarter-switcher">
            <button
              type="button"
              className="os-icon-btn"
              onClick={() => handleQuarterStep(-1)}
              aria-label="Previous quarter"
              title="Previous quarter"
            >
              <ChevronLeft size={14} />
            </button>
            <div className="quarter-switcher-label">
              <span className="tabular">{quarterBounds.label}</span>
              <span className="quarter-months-sub">{quarterBounds.monthsLabel}</span>
            </div>
            <button
              type="button"
              className="os-icon-btn"
              onClick={() => handleQuarterStep(1)}
              aria-label="Next quarter"
              title="Next quarter"
            >
              <ChevronRight size={14} />
            </button>
            {(selectedQuarterKey !== currentQuarterKey ||
              activeDayIso !== todayIso ||
              effectiveWeekStartIso !== currentWeekStartIso) && (
              <button
                type="button"
                className="os-btn task-today-jump"
                onClick={jumpToCurrentPeriod}
                title="Jump to Today"
              >
                <RotateCcw size={12} />
                Today
              </button>
            )}
          </div>

          <div className="pill-tabs" role="tablist" aria-label="Tasks hierarchy views">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'daily'}
              className={`pill-tab ${mode === 'daily' ? 'active' : ''}`}
              onClick={() => setMode('daily')}
            >
              Daily Focus
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'weekly'}
              className={`pill-tab ${mode === 'weekly' ? 'active' : ''}`}
              onClick={() => setMode('weekly')}
            >
              Weekly View
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'quarterly'}
              className={`pill-tab ${mode === 'quarterly' ? 'active' : ''}`}
              onClick={() => setMode('quarterly')}
            >
              Quarterly Goals
            </button>
          </div>
        </div>
      </div>

      {/* Momentum Strip */}
      <div className="tasks-kpi-strip">
        <button
          type="button"
          className="os-subcard tasks-kpi-card"
          onClick={() => {
            setActiveDayIso(todayIso)
            setMode('daily')
          }}
        >
          <span className="tasks-kpi-label">TODAY&apos;S BIG 3</span>
          <span className="tasks-kpi-value tabular">
            {todayBig3Done} / {todayBig3.length || 3}
          </span>
          <span className="tasks-kpi-sub">
            {todayBig3.length === 0
              ? 'Set 3 priorities for today'
              : todayBig3Done === 3
                ? 'All 3 executed today'
                : `${3 - todayBig3.length > 0 ? `${3 - todayBig3.length} slot open` : 'In progress'}`}
          </span>
        </button>

        <button
          type="button"
          className="os-subcard tasks-kpi-card"
          onClick={() => {
            setActiveDayIso(tomorrowIso)
            setMode('daily')
          }}
        >
          <span className="tasks-kpi-label">TOMORROW PLANNED</span>
          <span className="tasks-kpi-value tabular">{tomorrowBig3.length} / 3</span>
          <span className="tasks-kpi-sub">
            {tomorrowBig3.length === 3
              ? 'Ready before bed'
              : 'Click to lock in tomorrow'}
          </span>
        </button>

        <button
          type="button"
          className="os-subcard tasks-kpi-card"
          onClick={() => {
            setSelectedQuarterKey(currentQuarterKey)
            setActiveWeekStartIso(currentWeekStartIso)
            setMode('weekly')
          }}
        >
          <span className="tasks-kpi-label">
            THIS WEEK&apos;S TOP 3{currentQuarterWeekIdx > 0 ? ` · W${currentQuarterWeekIdx}` : ''}
          </span>
          <span className="tasks-kpi-value tabular">
            {currentWeekBig3Done} / {currentWeekBig3.length || 3}
          </span>
          <span className="tasks-kpi-sub">
            {currentWeekBig3.length === 0
              ? 'Define this week’s top 3'
              : `${currentWeekBig3Done} completed this week`}
          </span>
        </button>

        <button
          type="button"
          className="os-subcard tasks-kpi-card"
          onClick={() => setMode('quarterly')}
        >
          <span className="tasks-kpi-label">{quarterBounds.label} OBJECTIVES</span>
          <span className="tasks-kpi-value tabular">
            {quarterDoneCount} / {quarterlyObjectives.length || 3}
          </span>
          <span className="tasks-kpi-sub">
            {quarterWeeks.length} weeks mapped in {quarterBounds.label}
          </span>
        </button>
      </div>

      {/* =====================================================================
          MODE 1: DAILY FOCUS + MULTI-DAY AHEAD RUNWAY
         ===================================================================== */}
      {mode === 'daily' && (
        <>
          {/* 8-Day Planning Runway Strip */}
          <div className="os-panel tasks-runway-panel">
            <div className="tasks-runway-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar size={14} style={{ color: 'var(--accent-bright)' }} />
                <span className="tasks-eyebrow">
                  MULTI-DAY PLANNING RUNWAY · PLAN TONIGHT FOR TOMORROW OR THE WEEK AHEAD
                </span>
              </div>
              <label className="tasks-date-jump">
                <span>Jump date</span>
                <input
                  type="date"
                  value={activeDayIso}
                  onChange={(e) => {
                    if (e.target.value) setActiveDayIso(e.target.value)
                  }}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                />
              </label>
            </div>

            <div className="tasks-day-strip">
              {runwayDays.map((day) => {
                const isSelected = day.iso === activeDayIso
                const isToday = day.iso === todayIso
                const isYesterday = day.iso === yesterdayIso
                return (
                  <button
                    key={day.iso}
                    type="button"
                    className={`tasks-day-pill ${isSelected ? 'active' : ''} ${
                      isToday ? 'is-today' : ''
                    } ${isYesterday ? 'is-yesterday' : ''}`}
                    onClick={() => setActiveDayIso(day.iso)}
                  >
                    <div className="tasks-day-pill-top">
                      <span className="tasks-day-short">{day.dayShort}</span>
                      {day.badge && <span className="tasks-day-tag">{day.badge}</span>}
                    </div>
                    <div className="tasks-day-date">{day.dateRest}</div>
                    <div className="tasks-day-dots" title={`${day.majorCount}/3 Big 3 planned`}>
                      {[0, 1, 2].map((slot) => {
                        const p = day.majorItems[slot]
                        return (
                          <span
                            key={slot}
                            className={`tasks-day-dot ${
                              p ? (p.completed ? 'done' : 'planned') : 'empty'
                            }`}
                          />
                        )
                      })}
                      <span className="tasks-day-count tabular">{day.majorCount}/3</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="tasks-cockpit-grid">
            {/* LEFT: Active Day Big 3 + Quick Add + Additional Tasks */}
            <article className="os-panel tasks-panel-fill">
              <div className="os-panel-header">
                <div>
                  <h2 className="os-panel-title">
                    {activeDayHeading.primary}
                    {activeDayHeading.badge && (
                      <span className="tasks-inline-badge">{activeDayHeading.badge}</span>
                    )}
                  </h2>
                  <p className="os-panel-subtitle">
                    {activeDayMajor.length < 3
                      ? `Lock in your Top 3 priorities (${activeDayMajor.length}/3 set)`
                      : `${activeDayMajor.filter((p) => p.completed).length} of 3 Big Priorities completed`}
                  </p>
                </div>

                {activeDayIso === todayIso && yesterdayIncomplete.length > 0 && (
                  <button
                    type="button"
                    className="os-btn"
                    onClick={() => yesterdayIncomplete.forEach((t) => carryOverTaskToDay(t, todayIso))}
                    title="Move unfinished tasks from yesterday into Today"
                  >
                    <RotateCcw size={13} />
                    Carry {yesterdayIncomplete.length} from Yesterday
                  </button>
                )}
              </div>

              {/* Daily Big 3 Slots */}
              <div>
                <div className="tasks-section-label">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Star size={12} />
                    DAILY TOP 3 PRIORITIES
                  </span>
                  <span className="tabular">{activeDayMajor.length} / 3</span>
                </div>

                <div className="priority-major-list">
                  {[0, 1, 2].map((slotIdx) => {
                    const item = activeDayMajor[slotIdx]
                    if (!item) {
                      return (
                        <div key={`daily-slot-${slotIdx}`} className="tasks-empty-slot">
                          <span>
                            Priority {slotIdx + 1} —{' '}
                            {activeDayIso === tomorrowIso
                              ? 'Set tomorrow’s focus tonight'
                              : 'Empty Top 3 slot'}
                          </span>
                          {activeDayWeekMajor[slotIdx] && (
                            <button
                              type="button"
                              className="tasks-slot-pull-btn"
                              onClick={() => pushWeeklyToDay(activeDayWeekMajor[slotIdx], activeDayIso)}
                              title={`Pull weekly priority: ${activeDayWeekMajor[slotIdx].title}`}
                            >
                              + Pull W{slotIdx + 1}
                            </button>
                          )}
                        </div>
                      )
                    }
                    return renderPriorityCard(item, {
                      slotNumber: slotIdx + 1,
                      majorCountInGroup: activeDayMajor.length,
                      showMoveToTomorrow: true,
                    })
                  })}
                </div>
              </div>

              {/* Add Daily Priority Form */}
              <form className="tasks-add-stack" onSubmit={handleAddDaily}>
                <div className="priority-add-form" style={{ marginTop: 0 }}>
                  <input
                    value={dailyTitle}
                    onChange={(e) => setDailyTitle(e.target.value)}
                    placeholder={
                      activeDayMajor.length < 3 && dailyAsMajor
                        ? `Add Big 3 priority ${activeDayMajor.length + 1} for ${
                            activeDayHeading.badge ?? activeDayHeading.primary
                          }...`
                        : `Add supporting task for ${activeDayHeading.badge ?? activeDayHeading.primary}...`
                    }
                  />
                  <select
                    value={dailyDomain}
                    onChange={(e) => setDailyDomain(e.target.value as PriorityItem['domain'])}
                    aria-label="Daily task domain"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="os-btn os-btn-primary">
                    <Plus size={14} />
                    Add
                  </button>
                </div>

                <div className="tasks-add-options">
                  <button
                    type="button"
                    className={`tasks-toggle-chip ${
                      dailyAsMajor && activeDayMajor.length < 3 ? 'active' : ''
                    }`}
                    disabled={activeDayMajor.length >= 3}
                    onClick={() => setDailyAsMajor((v) => !v)}
                  >
                    <Star size={11} />
                    {activeDayMajor.length >= 3
                      ? 'Big 3 Full (adds as task)'
                      : dailyAsMajor
                        ? 'Slot as Top 3 Priority'
                        : 'Add as Supporting Task'}
                  </button>

                  {activeDayWeekMajor.length > 0 && (
                    <select
                      className="tasks-link-select"
                      value={dailyLinkedWeekId}
                      onChange={(e) => setDailyLinkedWeekId(e.target.value)}
                      aria-label="Link to weekly priority"
                    >
                      <option value="">Optional: Link to Weekly Top 3...</option>
                      {activeDayWeekMajor.map((wp, idx) => (
                        <option key={wp.id} value={wp.id}>
                          W{idx + 1}: {wp.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </form>

              {/* Supporting Daily Tasks (Scrollable) */}
              <div className="tasks-backlog-wrap">
                <div className="tasks-section-label muted">
                  <span>SUPPORTING TASKS ({activeDayBacklog.length})</span>
                  <span>Secondary queue</span>
                </div>
                <div className="tasks-scroll-box">
                  {activeDayBacklog.length === 0 ? (
                    <div className="tasks-empty-hint">
                      Keep secondary tasks separate from your Big 3 so you always know what wins the day.
                    </div>
                  ) : (
                    activeDayBacklog.map((task) =>
                      renderPriorityCard(task, {
                        majorCountInGroup: activeDayMajor.length,
                        showMoveToTomorrow: true,
                      })
                    )
                  )}
                </div>
              </div>
            </article>

            {/* RIGHT: Weekly North Star Bridge + Upcoming 7-Day Lookahead */}
            <div className="tasks-right-stack">
              {/* Active Week's Top 3 Bridge */}
              <article className="os-panel">
                <div className="os-panel-header">
                  <div>
                    <h2 className="os-panel-title">Week&apos;s North Star</h2>
                    <p className="os-panel-subtitle">
                      Weekly Top 3 guiding {activeDayHeading.badge ?? activeDayHeading.primary}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="os-btn"
                    onClick={() => {
                      setSelectedQuarterKey(getWeekQuarterKey(activeDayWeekStart))
                      setActiveWeekStartIso(activeDayWeekStart)
                      setMode('weekly')
                    }}
                  >
                    Open Week
                  </button>
                </div>

                {activeDayWeekMajor.length === 0 ? (
                  <div className="tasks-empty-hint">
                    No Weekly Top 3 set for this week yet. Switch to Weekly View to define the week&apos;s top 3 targets.
                  </div>
                ) : (
                  <div className="priority-major-list">
                    {activeDayWeekMajor.map((wp, idx) => (
                      <div
                        key={wp.id}
                        className={`priority-row ${wp.completed ? 'completed' : ''}`}
                      >
                        <button
                          type="button"
                          className={`priority-check ${wp.completed ? 'checked' : ''}`}
                          onClick={() => togglePriority(wp.id)}
                          aria-label={`Toggle ${wp.title}`}
                        >
                          {wp.completed && <Check size={12} strokeWidth={2.5} />}
                        </button>
                        <div className="priority-text-wrap">
                          <div className="priority-title">{wp.title}</div>
                          <div className="priority-meta">
                            <span className="task-slot-tag">W{idx + 1}</span>
                            <span>·</span>
                            <span>{wp.domain}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tasks-slot-pull-btn"
                          onClick={() => pushWeeklyToDay(wp, activeDayIso)}
                          title={`Schedule onto ${activeDayHeading.badge ?? activeDayHeading.primary}`}
                        >
                          <Plus size={11} />
                          Daily
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </article>

              {/* Multi-Day Lookahead (Scrollable) */}
              <article className="os-panel tasks-panel-fill">
                <div className="os-panel-header">
                  <div>
                    <h2 className="os-panel-title">Upcoming Days Queue</h2>
                    <p className="os-panel-subtitle">
                      Scroll next 7 days planned after {activeDayHeading.badge ?? activeDayHeading.primary}
                    </p>
                  </div>
                </div>

                <div className="tasks-scroll-box tall">
                  {lookaheadDays.map((day) => (
                    <div key={day.iso} className="tasks-lookahead-day">
                      <div className="tasks-lookahead-day-head">
                        <button
                          type="button"
                          className="tasks-lookahead-day-btn"
                          onClick={() => setActiveDayIso(day.iso)}
                        >
                          <span>{day.heading.primary}</span>
                          {day.heading.badge && (
                            <span className="tasks-day-tag">{day.heading.badge}</span>
                          )}
                        </button>
                        <span className="tasks-lookahead-count tabular">
                          {day.major.length}/3 Big 3
                          {day.extra.length > 0 ? ` · +${day.extra.length}` : ''}
                        </span>
                      </div>

                      {day.items.length === 0 ? (
                        <button
                          type="button"
                          className="tasks-lookahead-empty"
                          onClick={() => setActiveDayIso(day.iso)}
                        >
                          + Plan tasks for {day.heading.badge ?? day.heading.primary}
                        </button>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {day.items.map((item) =>
                            renderPriorityCard(item, {
                              slotNumber: item.isMajor
                                ? day.major.indexOf(item) + 1
                                : undefined,
                              majorCountInGroup: day.major.length,
                              showPushToToday: true,
                            })
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </div>
        </>
      )}

      {/* =====================================================================
          MODE 2: WEEKLY VIEW (SCROLLABLE QUARTER WEEKS + WEEKLY TOP 3)
         ===================================================================== */}
      {mode === 'weekly' && (
        <div className="tasks-weekly-grid">
          {/* Left Rail: Scrollable Weeks of the Quarter */}
          <article className="os-panel tasks-panel-fill">
            <div className="os-panel-header">
              <div>
                <h2 className="os-panel-title">{quarterBounds.label} Weeks</h2>
                <p className="os-panel-subtitle">
                  Scroll through every week to inspect & plan Weekly Top 3
                </p>
              </div>
              <span className="badge-delta positive tabular">{quarterWeeks.length} weeks</span>
            </div>

            <div className="tasks-week-rail-scroll">
              {quarterWeeks.map((week) => {
                const wTasks = getWeeklyTasksFor(week.weekStartIso)
                const wMajor = wTasks.filter((p) => p.isMajor)
                const wMajorDone = wMajor.filter((p) => p.completed).length
                const wDailyCount = state.priorities.filter(
                  (p) =>
                    p.scope === 'daily' &&
                    p.dateIso &&
                    p.dateIso >= week.weekStartIso &&
                    p.dateIso <= week.weekEndIso
                ).length
                const isSelected = week.weekStartIso === effectiveWeekStartIso
                const isCurrentWeek = week.weekStartIso === currentWeekStartIso

                return (
                  <button
                    key={week.weekStartIso}
                    type="button"
                    className={`tasks-week-card ${isSelected ? 'active' : ''} ${
                      isCurrentWeek ? 'current' : ''
                    }`}
                    onClick={() => setActiveWeekStartIso(week.weekStartIso)}
                  >
                    <div className="tasks-week-card-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <span className="tasks-week-code">{week.code}</span>
                        <span className="tasks-week-range">{week.rangeLabel}</span>
                      </div>
                      {isCurrentWeek && <span className="tasks-current-pill">THIS WEEK</span>}
                    </div>

                    {wMajor.length > 0 ? (
                      <ul className="tasks-week-preview-list">
                        {wMajor.map((wp) => (
                          <li key={wp.id} className={wp.completed ? 'done' : ''}>
                            <span className="tasks-preview-bullet" />
                            <span>{wp.title}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="tasks-week-empty-line">No Weekly Top 3 set yet</div>
                    )}

                    <div className="tasks-week-card-foot tabular">
                      <span>
                        Top 3: {wMajorDone}/{wMajor.length || 3}
                      </span>
                      <span>{wDailyCount} daily tasks</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </article>

          {/* Right Workspace: Selected Week Top 3 + Supporting + 7-Day Grid */}
          <article className="os-panel tasks-panel-fill">
            <div className="os-panel-header">
              <div>
                <h2 className="os-panel-title">
                  {selectedWeekInfo?.code} · {selectedWeekInfo?.rangeLabel}
                  {effectiveWeekStartIso === currentWeekStartIso && (
                    <span className="tasks-inline-badge">Current Week</span>
                  )}
                </h2>
                <p className="os-panel-subtitle">
                  Set the 3 outcomes that define success for this week, then break them into daily Big 3.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={14} style={{ color: 'var(--accent-bright)' }} />
                <span className="tabular" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {activeWeekMajor.filter((p) => p.completed).length} / 3 Top Priorities
                </span>
              </div>
            </div>

            {/* Weekly Top 3 Slots */}
            <div>
              <div className="tasks-section-label">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Star size={12} />
                  WEEKLY TOP 3 PRIORITIES
                </span>
                <span className="tabular">{activeWeekMajor.length} / 3</span>
              </div>

              <div className="priority-major-list">
                {[0, 1, 2].map((slotIdx) => {
                  const item = activeWeekMajor[slotIdx]
                  if (!item) {
                    return (
                      <div key={`week-slot-${slotIdx}`} className="tasks-empty-slot">
                        <span>Weekly Priority {slotIdx + 1} — Empty slot</span>
                      </div>
                    )
                  }
                  return renderPriorityCard(item, {
                    slotNumber: slotIdx + 1,
                    majorCountInGroup: activeWeekMajor.length,
                    pushToDayIso: activeDayIso,
                  })
                })}
              </div>
            </div>

            {/* Add Weekly Priority Form */}
            <form className="tasks-add-stack" onSubmit={handleAddWeekly}>
              <div className="priority-add-form" style={{ marginTop: 0 }}>
                <input
                  value={weeklyTitle}
                  onChange={(e) => setWeeklyTitle(e.target.value)}
                  placeholder={
                    activeWeekMajor.length < 3 && weeklyAsMajor
                      ? `Add Weekly Top ${activeWeekMajor.length + 1} of 3 for ${selectedWeekInfo?.code}...`
                      : `Add weekly task for ${selectedWeekInfo?.code}...`
                  }
                />
                <select
                  value={weeklyDomain}
                  onChange={(e) => setWeeklyDomain(e.target.value as PriorityItem['domain'])}
                  aria-label="Weekly priority domain"
                >
                  {DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <button type="submit" className="os-btn os-btn-primary">
                  <Plus size={14} />
                  Add
                </button>
              </div>

              <div className="tasks-add-options">
                <button
                  type="button"
                  className={`tasks-toggle-chip ${
                    weeklyAsMajor && activeWeekMajor.length < 3 ? 'active' : ''
                  }`}
                  disabled={activeWeekMajor.length >= 3}
                  onClick={() => setWeeklyAsMajor((v) => !v)}
                >
                  <Star size={11} />
                  {activeWeekMajor.length >= 3
                    ? 'Weekly Top 3 Full (adds to backlog)'
                    : weeklyAsMajor
                      ? 'Slot as Weekly Top 3'
                      : 'Add as Weekly Backlog'}
                </button>

                {quarterlyObjectives.length > 0 && (
                  <select
                    className="tasks-link-select"
                    value={weeklyLinkedQuarterId}
                    onChange={(e) => setWeeklyLinkedQuarterId(e.target.value)}
                    aria-label="Link to quarterly objective"
                  >
                    <option value="">Optional: Link to {quarterBounds.label} Objective...</option>
                    {quarterlyObjectives.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </form>

            {/* Supporting Weekly Backlog + 7-Day Week Breakdown */}
            <div className="tasks-week-bottom-split">
              <div>
                <div className="tasks-section-label muted">
                  <span>WEEKLY BACKLOG ({activeWeekBacklog.length})</span>
                </div>
                <div className="tasks-scroll-box">
                  {activeWeekBacklog.length === 0 ? (
                    <div className="tasks-empty-hint">
                      No overflow weekly tasks for {selectedWeekInfo?.code}.
                    </div>
                  ) : (
                    activeWeekBacklog.map((task) =>
                      renderPriorityCard(task, {
                        majorCountInGroup: activeWeekMajor.length,
                        pushToDayIso: activeDayIso,
                      })
                    )
                  )}
                </div>
              </div>

              <div>
                <div className="tasks-section-label muted">
                  <span>MON – SUN DAILY SNAPSHOT ({selectedWeekInfo?.code})</span>
                  <span>Click any day to plan</span>
                </div>
                <div className="tasks-scroll-box">
                  {activeWeekDays.map((d) => {
                    const dTasks = getDailyTasksFor(d.iso)
                    const dMajor = dTasks.filter((p) => p.isMajor)
                    const dDone = dMajor.filter((p) => p.completed).length
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        className={`tasks-week-day-row ${d.iso === todayIso ? 'today' : ''}`}
                        onClick={() => {
                          setActiveDayIso(d.iso)
                          setMode('daily')
                        }}
                      >
                        <div className="tasks-week-day-left">
                          <span className="tasks-week-day-name">{d.fullLabel}</span>
                          {d.iso === todayIso && <span className="tasks-day-tag">Today</span>}
                        </div>
                        <div className="tasks-week-day-right">
                          {dMajor.length > 0 ? (
                            <span className="tasks-week-day-summary">
                              {dMajor.map((m) => m.title).join(' · ')}
                            </span>
                          ) : (
                            <span className="tasks-week-day-empty">Click to set Big 3</span>
                          )}
                          <span className="tasks-day-count tabular">
                            {dDone}/{dMajor.length || 3}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </article>
        </div>
      )}

      {/* =====================================================================
          MODE 3: QUARTERLY GOALS (90-DAY BREAKDOWN + WEEKLY ROLL-UP)
         ===================================================================== */}
      {mode === 'quarterly' && (
        <div className="tasks-cockpit-grid">
          <article className="os-panel tasks-panel-fill">
            <div className="os-panel-header">
              <div>
                <h2 className="os-panel-title">{quarterBounds.label} Objectives</h2>
                <p className="os-panel-subtitle">
                  {quarterBounds.monthsLabel} · Lock in your 3 major 90-day outcomes
                </p>
              </div>
              <span className="badge-delta positive tabular">
                {quarterDoneCount} / {quarterlyObjectives.length} complete
              </span>
            </div>

            <div>
              <div className="tasks-section-label">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Compass size={12} />
                  QUARTERLY TOP 3 OBJECTIVES
                </span>
                <span className="tabular">{quarterlyMajor.length} / 3</span>
              </div>

              <div className="priority-major-list">
                {[0, 1, 2].map((slotIdx) => {
                  const item = quarterlyMajor[slotIdx]
                  if (!item) {
                    return (
                      <div key={`q-slot-${slotIdx}`} className="tasks-empty-slot">
                        <span>Quarterly Objective {slotIdx + 1} — Define a 90-day milestone</span>
                      </div>
                    )
                  }
                  const linkedWeeks = state.priorities.filter(
                    (p) => p.scope === 'weekly' && p.linkedQuarterId === item.id
                  )
                  const linkedDone = linkedWeeks.filter((p) => p.completed).length
                  return (
                    <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {renderPriorityCard(item, {
                        slotNumber: slotIdx + 1,
                        majorCountInGroup: quarterlyMajor.length,
                      })}
                      {linkedWeeks.length > 0 && (
                        <div className="tasks-quarter-rollup">
                          <span>
                            Linked weekly priorities: {linkedDone}/{linkedWeeks.length} completed
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <form className="tasks-add-stack" onSubmit={handleAddQuarterly}>
              <div className="priority-add-form" style={{ marginTop: 0 }}>
                <input
                  value={quarterTitle}
                  onChange={(e) => setQuarterTitle(e.target.value)}
                  placeholder={`Add a ${quarterBounds.label} objective or milestone...`}
                />
                <select
                  value={quarterDomain}
                  onChange={(e) => setQuarterDomain(e.target.value as PriorityItem['domain'])}
                  aria-label="Quarterly domain"
                >
                  {DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <button type="submit" className="os-btn os-btn-primary">
                  <Plus size={14} />
                  Add
                </button>
              </div>

              <div className="tasks-add-options">
                <button
                  type="button"
                  className={`tasks-toggle-chip ${
                    quarterAsMajor && quarterlyMajor.length < 3 ? 'active' : ''
                  }`}
                  disabled={quarterlyMajor.length >= 3}
                  onClick={() => setQuarterAsMajor((v) => !v)}
                >
                  <Star size={11} />
                  {quarterlyMajor.length >= 3
                    ? 'Quarterly Top 3 Full (adds as milestone)'
                    : quarterAsMajor
                      ? 'Slot as Quarterly Top 3'
                      : 'Add as Supporting Milestone'}
                </button>
              </div>
            </form>

            {quarterlySupport.length > 0 && (
              <div className="tasks-backlog-wrap">
                <div className="tasks-section-label muted">
                  <span>ADDITIONAL {quarterBounds.label} MILESTONES ({quarterlySupport.length})</span>
                </div>
                <div className="tasks-scroll-box">
                  {quarterlySupport.map((task) =>
                    renderPriorityCard(task, {
                      majorCountInGroup: quarterlyMajor.length,
                    })
                  )}
                </div>
              </div>
            )}
          </article>

          {/* Right Panel: Scrollable 13-Week Quarter Execution Map */}
          <article className="os-panel tasks-panel-fill">
            <div className="os-panel-header">
              <div>
                <h2 className="os-panel-title">Quarter Execution Timeline</h2>
                <p className="os-panel-subtitle">
                  How your {quarterWeeks.length} weeks translate {quarterBounds.label} objectives into action
                </p>
              </div>
              <Target size={16} style={{ color: 'var(--accent-bright)' }} />
            </div>

            <div className="tasks-scroll-box tall">
              {quarterWeeks.map((week) => {
                const wTasks = getWeeklyTasksFor(week.weekStartIso)
                const wMajor = wTasks.filter((p) => p.isMajor)
                const isCurrent = week.weekStartIso === currentWeekStartIso
                return (
                  <div
                    key={week.weekStartIso}
                    className={`tasks-quarter-week-row ${isCurrent ? 'current' : ''}`}
                  >
                    <div className="tasks-quarter-week-head">
                      <div>
                        <span className="tasks-week-code">{week.code}</span>{' '}
                        <span className="tasks-week-range">{week.rangeLabel}</span>
                        {isCurrent && <span className="tasks-current-pill" style={{ marginLeft: '8px' }}>NOW</span>}
                      </div>
                      <button
                        type="button"
                        className="os-btn"
                        style={{ padding: '4px 10px', fontSize: '11.5px' }}
                        onClick={() => {
                          setActiveWeekStartIso(week.weekStartIso)
                          setMode('weekly')
                        }}
                      >
                        Manage {week.code}
                      </button>
                    </div>

                    {wMajor.length === 0 ? (
                      <div className="tasks-week-empty-line">No Weekly Top 3 assigned</div>
                    ) : (
                      <div className="tasks-quarter-week-chips">
                        {wMajor.map((wp) => (
                          <span
                            key={wp.id}
                            className={`tasks-quarter-week-chip ${wp.completed ? 'done' : ''}`}
                          >
                            {wp.completed ? '✓ ' : ''}
                            {wp.title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </article>
        </div>
      )}
    </section>
  )
}
