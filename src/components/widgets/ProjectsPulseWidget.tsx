import { ArrowUpRight, FolderKanban } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'

export default function ProjectsPulseWidget() {
  const { state, setActiveSection } = useJarvis()
  const activeProjects = state.projects.slice(0, 3)

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Active Projects</h2>
          <p className="os-panel-subtitle">
            {state.projects.length === 0
              ? 'No project workspaces yet'
              : `${state.projects.length} active ${state.projects.length === 1 ? 'workspace' : 'workspaces'}`}
          </p>
        </div>
        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('projects')}
          title="Open Projects"
          aria-label="Open Projects"
        >
          <ArrowUpRight size={15} />
        </button>
      </div>

      {activeProjects.length === 0 ? (
        <div
          className="os-subcard"
          style={{
            borderStyle: 'dashed',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: 'auto',
            marginBottom: 'auto',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: 550 }}>
            <FolderKanban size={15} style={{ color: 'var(--accent-bright)' }} />
            Start a project workspace
          </div>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Create boards, Notion-style docs, and milestones inside Projects.
          </p>
          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() => setActiveSection('projects')}
          >
            Open Projects
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {activeProjects.map((proj) => {
            const totalItems = proj.boardTasks.length + proj.milestones.length
            const doneItems =
              proj.boardTasks.filter((t) => t.column === 'done').length +
              proj.milestones.filter((m) => m.completed).length
            const pct = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : proj.progress
            return (
              <button
                key={proj.id}
                type="button"
                className="os-subcard"
                onClick={() => setActiveSection('projects')}
                style={{ textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '6px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', width: '100%' }}>
                  <strong style={{ fontSize: '13px', fontWeight: 550, color: 'var(--text-primary)' }}>
                    {proj.name}
                  </strong>
                  <span className="tabular" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    {pct}%
                  </span>
                </div>
                <div className="pillar-bar">
                  <div className="pillar-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)', width: '100%' }}>
                  <span>{proj.domain}</span>
                  <span>{proj.boardTasks.length} cards · {proj.projectNotes.length} docs</span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </article>
  )
}
