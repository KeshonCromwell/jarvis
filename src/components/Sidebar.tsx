import {
  Activity,
  Bot,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Home,
  NotebookPen,
  Settings,
  Utensils,
  Wallet,
} from 'lucide-react'
import { NAV_ITEMS } from '../data/sampleData'
import { useJarvis } from '../store/useJarvis'
import type { NavSectionId } from '../types/jarvis'

const SECTION_ICONS: Record<NavSectionId, typeof Home> = {
  home: Home,
  finances: Wallet,
  calendar: CalendarDays,
  projects: FolderKanban,
  notes: NotebookPen,
  tasks: CheckSquare,
  fitness: Activity,
  nutrition: Utensils,
  assistant: Bot,
  settings: Settings,
}

export default function Sidebar() {
  const { state, setActiveSection, updateSettings } = useJarvis()
  const collapsed = state.settings.sidebarCollapsed

  const groups: Array<{ key: 'core' | 'life' | 'system'; label: string }> = [
    { key: 'core', label: 'Core Workspace' },
    { key: 'life', label: 'Growth & Health' },
    { key: 'system', label: 'System' },
  ]

  function toggleCollapse() {
    updateSettings({ sidebarCollapsed: !collapsed })
  }

  return (
    <aside className={`os-rail ${collapsed ? 'collapsed' : ''}`} aria-label="Primary Navigation">
      <div className="rail-header">
        <button
          type="button"
          className="brand-lockup"
          onClick={() => setActiveSection('home')}
          title="JARVIS Command Center"
        >
          <div className="brand-squircle" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
              <circle
                cx="16"
                cy="16"
                r="11.5"
                stroke="url(#jarvisArcGrad)"
                strokeWidth="1.4"
                strokeDasharray="18 6 10 5"
                strokeLinecap="round"
              />
              <circle
                cx="16"
                cy="16"
                r="7.5"
                stroke="rgba(255,255,255,0.34)"
                strokeWidth="1"
                strokeDasharray="8 4"
              />
              <circle cx="16" cy="16" r="3" fill="url(#jarvisCoreGrad)" />
              <defs>
                <linearGradient id="jarvisArcGrad" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#FFFFFF" />
                  <stop offset="0.55" stopColor="#D4D4D8" />
                  <stop offset="1" stopColor="#71717A" />
                </linearGradient>
                <radialGradient id="jarvisCoreGrad" cx="50%" cy="50%" r="50%">
                  <stop stopColor="#FFFFFF" />
                  <stop offset="1" stopColor="#A1A1AA" />
                </radialGradient>
              </defs>
            </svg>
          </div>
          {!collapsed && (
            <div className="brand-meta">
              <strong>J.A.R.V.I.S.</strong>
              <span>{state.settings.systemTitle}</span>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            className="rail-collapse-btn"
            onClick={toggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <ChevronLeft size={15} />
          </button>
        )}
      </div>

      {collapsed && (
        <button
          type="button"
          className="rail-collapse-btn rail-collapse-floating"
          onClick={toggleCollapse}
          aria-label="Expand sidebar"
          title="Expand sidebar"
        >
          <ChevronRight size={15} />
        </button>
      )}

      <div className="rail-scroll">
        {groups.map((group) => {
          const items = NAV_ITEMS.filter((item) => item.group === group.key)
          return (
            <div key={group.key}>
              {!collapsed && <div className="rail-group-label">{group.label}</div>}
              <nav className="rail-nav">
                {items.map((item) => {
                  const Icon = SECTION_ICONS[item.id]
                  const isActive = state.activeSection === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`rail-item ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveSection(item.id)}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <span className="rail-icon-wrap">
                        <Icon size={17} strokeWidth={1.85} />
                      </span>
                      {!collapsed && <span className="rail-item-label">{item.label}</span>}
                    </button>
                  )
                })}
              </nav>
            </div>
          )
        })}
      </div>

      <div className="rail-footer">
        <div className="rail-status-card" title="Local-first desktop architecture">
          <span className="status-pulse" />
          {!collapsed && (
            <div className="rail-status-copy">
              <strong>Local Storage Active</strong>
              <span>TAURI-READY · BUILD 01</span>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
