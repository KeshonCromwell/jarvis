import { useState } from 'react'
import {
  Activity,
  Bot,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Home,
  LayoutGrid,
  NotebookPen,
  Settings,
  Utensils,
  Wallet,
  X,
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

const PRIMARY_MOBILE_TABS: NavSectionId[] = ['home', 'tasks', 'calendar', 'fitness']

export default function Sidebar() {
  const { state, setActiveSection, updateSettings } = useJarvis()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const collapsed = state.settings.sidebarCollapsed

  const moreItems = NAV_ITEMS.filter((item) => !PRIMARY_MOBILE_TABS.includes(item.id))
  const isMoreActive = moreItems.some((item) => item.id === state.activeSection)

  function handleMobileNav(section: NavSectionId) {
    setActiveSection(section)
    setMobileMenuOpen(false)
  }

  const groups: Array<{ key: 'core' | 'life' | 'system'; label: string }> = [
    { key: 'core', label: 'Core Workspace' },
    { key: 'life', label: 'Growth & Health' },
    { key: 'system', label: 'System' },
  ]

  function toggleCollapse() {
    updateSettings({ sidebarCollapsed: !collapsed })
  }

  return (
    <>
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
              {state.settings.systemTitle.trim() && (
                <span>{state.settings.systemTitle}</span>
              )}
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

      {/* Mobile Bottom Tab Bar & More Sheet (shown <= 820px only) */}
      <nav className="mobile-tabbar" aria-label="Mobile Navigation">
        {PRIMARY_MOBILE_TABS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)
          if (!item) return null
          const Icon = SECTION_ICONS[id]
          const isActive = state.activeSection === id
          return (
            <button
              key={id}
              type="button"
              className={`mobile-tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => handleMobileNav(id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={19} strokeWidth={isActive ? 2.1 : 1.75} />
              <span>{item.shortLabel}</span>
            </button>
          )
        })}

        <button
          type="button"
          className={`mobile-tab-btn ${mobileMenuOpen || isMoreActive ? 'active' : ''}`}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="Open all sections"
        >
          <LayoutGrid size={19} strokeWidth={mobileMenuOpen || isMoreActive ? 2.1 : 1.75} />
          <span>More</span>
        </button>
      </nav>

      {mobileMenuOpen && (
        <div
          className="mobile-sheet-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-label="All OS Sections"
        >
          <div className="mobile-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '13.5px', letterSpacing: '0.16em' }}>J.A.R.V.I.S.</strong>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)' }}>
                  ALL MODULES
                </span>
              </div>
              <button
                type="button"
                className="os-icon-btn"
                style={{ width: '30px', height: '30px' }}
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mobile-sheet-grid">
              {moreItems.map((item) => {
                const Icon = SECTION_ICONS[item.id]
                const isActive = state.activeSection === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`mobile-sheet-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleMobileNav(item.id)}
                  >
                    <Icon size={18} strokeWidth={1.85} />
                    <div style={{ minWidth: 0, textAlign: 'left' }}>
                      <div style={{ fontSize: '13px', fontWeight: 550, color: 'var(--text-primary)' }}>
                        {item.label}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
