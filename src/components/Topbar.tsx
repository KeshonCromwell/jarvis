import { useState } from 'react'
import { Bell, Cloud, RefreshCw, Search, SlidersHorizontal } from 'lucide-react'
import { NAV_ITEMS } from '../data/sampleData'
import { useJarvis } from '../store/useJarvis'
import { useAppUpdater } from '../utils/appUpdater'
import { AvatarBadge } from './AvatarBadge'

interface TopbarProps {
  isCustomizing: boolean
  onToggleCustomize: () => void
}

export default function Topbar({ isCustomizing, onToggleCustomize }: TopbarProps) {
  const { state, setActiveSection, cloudSync } = useJarvis()
  const { updateAvailable, applyUpdate } = useAppUpdater()
  const [query, setQuery] = useState('')

  const activeNav = NAV_ITEMS.find((item) => item.id === state.activeSection) ?? NAV_ITEMS[0]
  const urgentCount =
    state.responsibilities.filter((r) => r.status !== 'reviewed').length +
    state.bills.length

  const matchingNav =
    query.trim().length > 0
      ? NAV_ITEMS.filter((item) =>
          item.label.toLowerCase().includes(query.trim().toLowerCase())
        )
      : []

  const displayName = state.settings.operatorName.trim()

  return (
    <header className="os-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="operator-pill"
          onClick={() => setActiveSection('settings')}
          title="Customize your name & profile avatar in Settings"
          style={{ cursor: 'pointer' }}
        >
          <span className="operator-avatar">
            <AvatarBadge
              avatar={state.settings.operatorAvatar}
              name={displayName}
              size={26}
            />
          </span>
          <span className="operator-name">
            {displayName || 'Profile'}
          </span>
        </button>

        <span className="topbar-divider" />

        <div className="topbar-section-meta">
          <span>{activeNav.label}</span>
          <span style={{ color: 'var(--text-dim)' }}>/</span>
          <span style={{ color: 'var(--text-muted)' }}>{activeNav.subtitle}</span>
        </div>
      </div>

      <div className="topbar-actions">
        <div className="topbar-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to section..."
            aria-label="Jump to section"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matchingNav.length > 0) {
                setActiveSection(matchingNav[0].id)
                setQuery('')
              }
            }}
          />
          {matchingNav.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '40px',
                left: 0,
                right: 0,
                borderRadius: '12px',
                border: '1px solid var(--border-medium)',
                background: 'var(--bg-panel-elevated)',
                boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
                padding: '6px',
                zIndex: 40,
              }}
            >
              {matchingNav.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id)
                    setQuery('')
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: 0,
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {updateAvailable && (
          <button
            type="button"
            className="os-btn os-btn-primary"
            style={{ height: '32px', padding: '0 11px', fontSize: '11.5px', gap: '6px' }}
            onClick={() => void applyUpdate()}
            title="A new JARVIS update is ready — click to apply immediately"
          >
            <RefreshCw size={13} />
            <span>Update</span>
          </button>
        )}

        {cloudSync.configured && (
          <button
            type="button"
            className="os-btn"
            style={{ height: '32px', padding: '0 10px', fontSize: '11.5px', gap: '6px' }}
            onClick={() => setActiveSection('settings')}
            title={
              cloudSync.userEmail
                ? `Cloud synced as ${cloudSync.userEmail}`
                : 'Sign in to sync PC and phone'
            }
          >
            <Cloud
              size={13}
              style={{
                color:
                  cloudSync.status === 'synced' || cloudSync.status === 'syncing'
                    ? 'var(--emerald)'
                    : cloudSync.status === 'error'
                      ? 'var(--rose)'
                      : 'var(--text-muted)',
              }}
            />
            <span>
              {cloudSync.userId
                ? cloudSync.status === 'syncing'
                  ? 'Syncing'
                  : 'Synced'
                : 'Sign In'}
            </span>
          </button>
        )}

        {state.activeSection === 'home' && (
          <button
            type="button"
            className={`os-btn ${isCustomizing ? 'os-btn-primary' : ''}`}
            onClick={onToggleCustomize}
          >
            <SlidersHorizontal size={13} />
            {isCustomizing ? 'Done' : 'Customize'}
          </button>
        )}

        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('calendar')}
          title={
            urgentCount > 0
              ? `${urgentCount} upcoming responsibilities`
              : 'Open Calendar'
          }
          aria-label="Open Calendar"
        >
          <Bell size={15} />
        </button>
      </div>
    </header>
  )
}
