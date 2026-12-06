import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Plus, RotateCcw, Trash2 } from 'lucide-react'
import AssistantCoreWidget from '../components/widgets/AssistantCoreWidget'
import ExecutionBriefWidget from '../components/widgets/ExecutionBriefWidget'
import FinancialOverviewWidget from '../components/widgets/FinancialOverviewWidget'
import FitnessWeeklyWidget from '../components/widgets/FitnessWeeklyWidget'
import NotesQuickWidget from '../components/widgets/NotesQuickWidget'
import NutritionRecipesWidget from '../components/widgets/NutritionRecipesWidget'
import ProjectsPulseWidget from '../components/widgets/ProjectsPulseWidget'
import SavingsGoalsWidget from '../components/widgets/SavingsGoalsWidget'
import TopPrioritiesWidget from '../components/widgets/TopPrioritiesWidget'
import UpcomingResponsibilitiesWidget from '../components/widgets/UpcomingResponsibilitiesWidget'
import { DASHBOARD_WIDGET_CATALOG } from '../data/sampleData'
import { useJarvis } from '../store/useJarvis'
import type { WidgetId } from '../types/jarvis'

interface HomeDashboardProps {
  isCustomizing: boolean
  onCloseCustomize: () => void
}

function renderWidget(id: WidgetId) {
  switch (id) {
    case 'financial-overview':
      return <FinancialOverviewWidget />
    case 'top-priorities':
      return <TopPrioritiesWidget />
    case 'savings-goals':
      return <SavingsGoalsWidget />
    case 'upcoming-responsibilities':
      return <UpcomingResponsibilitiesWidget />
    case 'fitness-weekly':
      return <FitnessWeeklyWidget />
    case 'projects-pulse':
      return <ProjectsPulseWidget />
    case 'nutrition-recipes':
      return <NutritionRecipesWidget />
    case 'notes-quick':
      return <NotesQuickWidget />
    case 'ai-command':
      return <AssistantCoreWidget />
    case 'execution-brief':
      return <ExecutionBriefWidget />
  }
}

export default function HomeDashboard({
  isCustomizing,
  onCloseCustomize,
}: HomeDashboardProps) {
  const {
    state,
    updateSettings,
    toggleWidgetVisibility,
    setWidgetSize,
    moveWidget,
    addDashboardWidget,
    removeDashboardWidget,
    resetWidgetLayout,
  } = useJarvis()

  const [nameDraft, setNameDraft] = useState('')

  const sortedWidgets = [...state.widgets].sort((a, b) => a.order - b.order)
  const visibleWidgets = sortedWidgets.filter((w) => w.visible)
  const activeWidgetIds = new Set(state.widgets.map((w) => w.id))
  const availableToInsert = DASHBOARD_WIDGET_CATALOG.filter(
    (item) => !activeWidgetIds.has(item.id)
  )

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(new Date())

  const operatorName = state.settings.operatorName.trim()

  function handleSaveName(e: React.FormEvent) {
    e.preventDefault()
    if (!nameDraft.trim()) return
    updateSettings({ operatorName: nameDraft.trim() })
    setNameDraft('')
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">{todayFormatted.toUpperCase()}</div>
          <h1>{operatorName ? `Welcome back, ${operatorName}.` : 'Command Center'}</h1>
          {!operatorName && (
            <p>A fresh canvas ready for your finances, priorities, goals, and schedule.</p>
          )}
        </div>

        {!operatorName && (
          <form
            onSubmit={handleSaveName}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Enter your name..."
              aria-label="Enter your name"
              style={{
                height: '34px',
                width: '175px',
                padding: '0 12px',
                borderRadius: '999px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                fontSize: '12.5px',
                outline: 'none',
              }}
            />
            <button type="submit" className="os-btn os-btn-primary">
              <Check size={13} />
              Set Name
            </button>
          </form>
        )}
      </div>

      {isCustomizing && (
        <section className="customize-banner" aria-label="Customize Dashboard Layout">
          <div className="customize-banner-top">
            <div>
              <strong style={{ fontSize: '14px', fontWeight: 550 }}>
                Dashboard Layout
              </strong>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Reorder, resize, hide, remove, or add widgets from across your OS.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="os-btn" onClick={resetWidgetLayout}>
                <RotateCcw size={13} />
                Reset Default
              </button>
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={onCloseCustomize}
              >
                Done
              </button>
            </div>
          </div>

          {/* Active Dashboard Widgets */}
          {sortedWidgets.length > 0 && (
            <div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  letterSpacing: '0.08em',
                  color: 'var(--text-muted)',
                  marginBottom: '8px',
                }}
              >
                ON YOUR DASHBOARD ({sortedWidgets.length})
              </div>
              <div className="customize-widget-list">
                {sortedWidgets.map((widget, index) => (
                  <div key={widget.id} className="customize-widget-row">
                    <div className="customize-widget-top">
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 550,
                            color: widget.visible ? 'var(--text-primary)' : 'var(--text-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {widget.title}
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '10px',
                            color: 'var(--text-muted)',
                            marginTop: '2px',
                          }}
                        >
                          {widget.visible ? `Visible · ${widget.size}` : 'Hidden'}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="mini-ctrl-btn"
                          disabled={index === 0}
                          onClick={() => moveWidget(widget.id, 'up')}
                          title="Move earlier"
                          aria-label={`Move ${widget.title} up`}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-ctrl-btn"
                          disabled={index === sortedWidgets.length - 1}
                          onClick={() => moveWidget(widget.id, 'down')}
                          title="Move later"
                          aria-label={`Move ${widget.title} down`}
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          className={`mini-ctrl-btn ${widget.visible ? 'active' : ''}`}
                          onClick={() => toggleWidgetVisibility(widget.id)}
                          title={widget.visible ? 'Hide widget' : 'Show widget'}
                          aria-label={widget.visible ? `Hide ${widget.title}` : `Show ${widget.title}`}
                        >
                          {widget.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                        </button>
                        <button
                          type="button"
                          className="mini-ctrl-btn"
                          onClick={() => removeDashboardWidget(widget.id)}
                          title="Remove from dashboard"
                          aria-label={`Remove ${widget.title} from dashboard`}
                          style={{ color: '#fca5a5' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="customize-widget-controls">
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10px',
                          color: 'var(--text-muted)',
                        }}
                      >
                        WIDTH
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {(['compact', 'standard', 'wide', 'full'] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            className={`mini-ctrl-btn ${widget.size === sz ? 'active' : ''}`}
                            onClick={() => setWidgetSize(widget.id, sz)}
                            title={`${sz} width`}
                          >
                            {sz === 'compact' ? 'S' : sz === 'standard' ? 'M' : sz === 'wide' ? 'L' : 'XL'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Insertable Widgets from Across the Website */}
          {availableToInsert.length > 0 && (
            <div style={{ paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  letterSpacing: '0.08em',
                  color: 'var(--text-muted)',
                  marginBottom: '8px',
                }}
              >
                ADD WIDGETS FROM YOUR OS ({availableToInsert.length})
              </div>
              <div className="customize-catalog-grid">
                {availableToInsert.map((item) => (
                  <div key={item.id} className="customize-catalog-card">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ fontSize: '12.5px', fontWeight: 550, color: 'var(--text-primary)' }}>
                          {item.title}
                        </strong>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '9.5px',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {item.category}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {item.description}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="mini-ctrl-btn active"
                      style={{ flexShrink: 0 }}
                      onClick={() => addDashboardWidget(item.id)}
                    >
                      <Plus size={12} />
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {visibleWidgets.length === 0 ? (
        <div className="os-panel" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <h2 className="os-panel-title">No visible dashboard widgets</h2>
          <p className="os-panel-subtitle" style={{ marginBottom: '16px' }}>
            Use Customize to add widgets from your OS or restore the default 4-card layout.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              className="os-btn os-btn-primary"
              onClick={resetWidgetLayout}
            >
              Restore Default Layout
            </button>
          </div>
        </div>
      ) : (
        <div className="dashboard-grid dense-auto">
          {visibleWidgets.map((widget) => (
            <div
              key={widget.id}
              className={`widget-span-${widget.size}`}
              style={{ display: 'flex', flexDirection: 'column' }}
            >
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                {renderWidget(widget.id)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
