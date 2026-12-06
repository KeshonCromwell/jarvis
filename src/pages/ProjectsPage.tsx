import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderKanban,
  Lightbulb,
  Link2,
  ListChecks,
  NotebookPen,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react'
import ActionMenu from '../components/ActionMenu'
import { useJarvis } from '../store/useJarvis'
import type { ProjectTaskColumn, ProjectWorkspace } from '../types/jarvis'
import {
  countWords,
  handleStickyListKeyDown,
  insertDocSnippet,
  toggleStickyListMode,
} from '../utils/docEditor'

const BOARD_COLUMNS: Array<{
  key: ProjectTaskColumn
  label: string
  accent: string
}> = [
  { key: 'ideas', label: 'Ideas & Brainstorm', accent: 'var(--accent-bright)' },
  { key: 'todo', label: 'To Do', accent: '#bae6fd' },
  { key: 'in_progress', label: 'In Progress', accent: '#f6cb85' },
  { key: 'done', label: 'Done', accent: 'var(--emerald)' },
]

export default function ProjectsPage() {
  const {
    state,
    addProject,
    updateProject,
    deleteProject,
    addProjectTask,
    updateProjectTask,
    moveProjectTask,
    deleteProjectTask,
    addProjectMilestone,
    toggleProjectMilestone,
    dismissProjectMilestone,
    deleteProjectMilestone,
    addProjectNote,
    updateProjectNote,
    deleteProjectNote,
    addProjectLink,
    deleteProjectLink,
  } = useJarvis()

  const [openProjectId, setOpenProjectId] = useState<string | null>(null)
  const [workspaceTab, setWorkspaceTab] = useState<'board' | 'notes' | 'milestones'>('board')
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)

  // New project form state
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<ProjectWorkspace['status']>('Active')

  // Board task inputs per column
  const [columnDrafts, setColumnDrafts] = useState<Record<ProjectTaskColumn, string>>({
    ideas: '',
    todo: '',
    in_progress: '',
    done: '',
  })

  // Notion-style Document selection
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null)
  const [docListMode, setDocListMode] = useState<'bullet' | 'checklist' | null>(null)
  const [modalListMode, setModalListMode] = useState<'bullet' | 'checklist' | null>(null)
  const docTextareaRef = useRef<HTMLTextAreaElement>(null)
  const modalTextareaRef = useRef<HTMLTextAreaElement>(null)

  // Milestones & Links state
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [milestoneDate, setMilestoneDate] = useState('')
  const [linkLabel, setLinkLabel] = useState('')
  const [linkUrl, setLinkUrl] = useState('')

  const [radarIndex, setRadarIndex] = useState(0)
  const [radarPaused, setRadarPaused] = useState(false)

  const activeProject = state.projects.find((p) => p.id === openProjectId) ?? null

  // Build round-robin queue of unaddressed ideas, tasks, and milestones across all projects
  type RadarItem =
    | {
        kind: 'task'
        id: string
        projectId: string
        projectName: string
        projectDomain: string
        title: string
        preview?: string
        column: ProjectTaskColumn
      }
    | {
        kind: 'milestone'
        id: string
        projectId: string
        projectName: string
        projectDomain: string
        title: string
        targetDate?: string
      }

  const perProjectQueues: RadarItem[][] = state.projects.map((proj) => {
    const columnOrder: ProjectTaskColumn[] = ['ideas', 'todo', 'in_progress']
    const tasks: RadarItem[] = columnOrder.flatMap((col) =>
      proj.boardTasks
        .filter((t) => t.column === col && !t.radarDismissed)
        .map((t) => ({
          kind: 'task' as const,
          id: t.id,
          projectId: proj.id,
          projectName: proj.name,
          projectDomain: proj.domain,
          title: t.title,
          preview: t.notes?.trim() || undefined,
          column: t.column,
        }))
    )
    const milestones: RadarItem[] = proj.milestones
      .filter((m) => !m.completed && !m.radarDismissed)
      .map((m) => ({
        kind: 'milestone' as const,
        id: m.id,
        projectId: proj.id,
        projectName: proj.name,
        projectDomain: proj.domain,
        title: m.title,
        targetDate: m.targetDate,
      }))
    return [...tasks, ...milestones]
  })

  const radarItems: RadarItem[] = []
  const maxQueueLen = perProjectQueues.reduce((max, q) => Math.max(max, q.length), 0)
  for (let i = 0; i < maxQueueLen; i++) {
    for (const queue of perProjectQueues) {
      if (queue[i]) radarItems.push(queue[i])
    }
  }

  useEffect(() => {
    if (radarItems.length <= 1 || radarPaused || activeProject) return
    const timer = window.setInterval(() => {
      setRadarIndex((prev) => prev + 1)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [radarItems.length, radarPaused, activeProject])

  const safeRadarIndex = radarItems.length > 0 ? radarIndex % radarItems.length : 0
  const currentRadarItem = radarItems[safeRadarIndex] ?? null

  function handleCreateProject(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const createdId = addProject({
      name: name.trim(),
      domain: domain.trim() || 'Personal Venture',
      description: description.trim(),
      status,
      progress: 0,
      nextMilestone: 'Define initial steps on planning board',
    })
    setName('')
    setDomain('')
    setDescription('')
    setOpenProjectId(createdId)
    setWorkspaceTab('board')
  }

  function handleAddColumnTask(e: React.FormEvent, col: ProjectTaskColumn) {
    e.preventDefault()
    if (!activeProject) return
    const text = columnDrafts[col].trim()
    if (!text) return
    addProjectTask(activeProject.id, text, col)
    setColumnDrafts((prev) => ({ ...prev, [col]: '' }))
  }

  function shiftTaskColumn(taskId: string, currentCol: ProjectTaskColumn, delta: -1 | 1) {
    if (!activeProject) return
    const idx = BOARD_COLUMNS.findIndex((c) => c.key === currentCol)
    const next = BOARD_COLUMNS[idx + delta]
    if (!next) return
    moveProjectTask(activeProject.id, taskId, next.key)
  }

  function handleCreateDocPage() {
    if (!activeProject) return
    const newId = addProjectNote(activeProject.id, 'Untitled Page', '')
    setActiveNoteId(newId)
  }

  function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault()
    if (!activeProject || !milestoneTitle.trim()) return
    addProjectMilestone(activeProject.id, milestoneTitle, milestoneDate)
    setMilestoneTitle('')
    setMilestoneDate('')
  }

  function handleAddLink(e: React.FormEvent) {
    e.preventDefault()
    if (!activeProject || !linkLabel.trim() || !linkUrl.trim()) return
    addProjectLink(activeProject.id, linkLabel, linkUrl)
    setLinkLabel('')
    setLinkUrl('')
  }

  function computeAutoProgress(project: ProjectWorkspace): number {
    const totalItems = project.boardTasks.length + project.milestones.length
    if (totalItems === 0) return project.progress
    const doneTasks = project.boardTasks.filter((t) => t.column === 'done').length
    const doneMilestones = project.milestones.filter((m) => m.completed).length
    return Math.round(((doneTasks + doneMilestones) / totalItems) * 100)
  }

  // ============================================================================
  // OPENED PROJECT WORKSPACE VIEW
  // ============================================================================
  if (activeProject) {
    const computedProgress = computeAutoProgress(activeProject)
    const selectedNote =
      activeProject.projectNotes.find((n) => n.id === activeNoteId) ??
      activeProject.projectNotes[0] ??
      null

    const openedCard =
      activeProject.boardTasks.find((t) => t.id === openTaskId) ?? null

    return (
      <section>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '16px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="os-btn"
            onClick={() => {
              setOpenProjectId(null)
              setActiveNoteId(null)
              setOpenTaskId(null)
            }}
          >
            <ArrowLeft size={14} />
            All Projects
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <select
              value={activeProject.status}
              aria-label="Project status"
              onChange={(e) =>
                updateProject(activeProject.id, {
                  status: e.target.value as ProjectWorkspace['status'],
                })
              }
              style={{
                height: '34px',
                padding: '0 10px',
                borderRadius: '999px',
                border: '1px solid var(--border-medium)',
                background: 'rgba(255, 255, 255, 0.04)',
                fontSize: '12px',
              }}
            >
              <option value="Active">Active</option>
              <option value="Planning">Planning</option>
              <option value="Paused">Paused</option>
              <option value="Completed">Completed</option>
            </select>

            <ActionMenu
              ariaLabel="Project options"
              items={[
                {
                  label: 'New doc page',
                  icon: <NotebookPen size={13} />,
                  onClick: () => {
                    setWorkspaceTab('notes')
                    handleCreateDocPage()
                  },
                },
                {
                  label: 'Delete project',
                  icon: <Trash2 size={13} />,
                  danger: true,
                  onClick: () => {
                    deleteProject(activeProject.id)
                    setOpenProjectId(null)
                  },
                },
              ]}
            />
          </div>
        </div>

        {/* Workspace Header Card */}
        <article className="os-panel" style={{ marginBottom: '16px', padding: '20px 22px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '16px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--accent-bright)',
                  letterSpacing: '0.1em',
                  marginBottom: '6px',
                }}
              >
                {activeProject.domain.toUpperCase()} · WORKSPACE
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: '24px',
                  fontWeight: 500,
                  letterSpacing: '-0.02em',
                  overflowWrap: 'anywhere',
                }}
              >
                {activeProject.name}
              </h1>
              <input
                value={activeProject.description ?? ''}
                onChange={(e) =>
                  updateProject(activeProject.id, { description: e.target.value })
                }
                placeholder="Add a brief vision or goal for this project..."
                style={{
                  width: '100%',
                  marginTop: '8px',
                  border: 0,
                  borderBottom: '1px solid var(--border-subtle)',
                  background: 'transparent',
                  padding: '4px 0',
                  fontSize: '13px',
                  color: 'var(--text-secondary)',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Workspace Progress</span>
                <span className="tabular" style={{ color: 'var(--accent-bright)' }}>
                  {computedProgress}%
                </span>
              </div>
              <div className="pillar-bar" style={{ height: '6px' }}>
                <div className="pillar-bar-fill" style={{ width: `${computedProgress}%` }} />
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {activeProject.boardTasks.length} cards · {activeProject.projectNotes.length} docs ·{' '}
                {activeProject.milestones.length} milestones
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: '16px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div className="pill-tabs">
              <button
                type="button"
                className={`pill-tab ${workspaceTab === 'board' ? 'active' : ''}`}
                onClick={() => setWorkspaceTab('board')}
              >
                Planning Board ({activeProject.boardTasks.length})
              </button>
              <button
                type="button"
                className={`pill-tab ${workspaceTab === 'notes' ? 'active' : ''}`}
                onClick={() => setWorkspaceTab('notes')}
              >
                Docs & Notes ({activeProject.projectNotes.length})
              </button>
              <button
                type="button"
                className={`pill-tab ${workspaceTab === 'milestones' ? 'active' : ''}`}
                onClick={() => setWorkspaceTab('milestones')}
              >
                Milestones & Links ({activeProject.milestones.length + activeProject.links.length})
              </button>
            </div>

            {workspaceTab === 'board' && (
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Click any card to open its full note page
              </span>
            )}
          </div>
        </article>

        {/* Tab 1: 4-Column Planning Board */}
        {workspaceTab === 'board' && (
          <div className="project-board-grid">
            {BOARD_COLUMNS.map((col, colIdx) => {
              const items = activeProject.boardTasks.filter((t) => t.column === col.key)
              return (
                <div key={col.key} className="board-column">
                  <div className="board-column-header">
                    <span style={{ color: col.accent }}>{col.label}</span>
                    <span
                      className="tabular"
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10.5px',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {items.length}
                    </span>
                  </div>

                  <div className="board-column-scroll">
                    {items.map((task) => {
                      const hasNotes = Boolean(task.notes && task.notes.trim().length > 0)
                      return (
                        <div
                          key={task.id}
                          className="board-card"
                          onClick={() => setOpenTaskId(task.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setOpenTaskId(task.id)
                            }
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <div className="board-card-title">{task.title}</div>

                          {hasNotes && (
                            <div className="board-card-preview">{task.notes}</div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '6px',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                type="button"
                                className="mini-ctrl-btn"
                                disabled={colIdx === 0}
                                onClick={() => shiftTaskColumn(task.id, col.key, -1)}
                                title="Move left"
                              >
                                <ArrowLeft size={11} />
                              </button>
                              <button
                                type="button"
                                className="mini-ctrl-btn"
                                disabled={colIdx === BOARD_COLUMNS.length - 1}
                                onClick={() => shiftTaskColumn(task.id, col.key, 1)}
                                title="Move right"
                              >
                                <ArrowRight size={11} />
                              </button>
                              {hasNotes && (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '10px',
                                    color: 'var(--accent-bright)',
                                    marginLeft: '3px',
                                  }}
                                  title="Contains notes"
                                >
                                  <FileText size={10} />
                                </span>
                              )}
                            </div>

                            <ActionMenu
                              ariaLabel="Card actions"
                              items={[
                                {
                                  label: 'Open note page',
                                  icon: <FileText size={13} />,
                                  onClick: () => setOpenTaskId(task.id),
                                },
                                {
                                  label: 'Move left',
                                  icon: <ArrowLeft size={13} />,
                                  disabled: colIdx === 0,
                                  onClick: () => shiftTaskColumn(task.id, col.key, -1),
                                },
                                {
                                  label: 'Move right',
                                  icon: <ArrowRight size={13} />,
                                  disabled: colIdx === BOARD_COLUMNS.length - 1,
                                  onClick: () => shiftTaskColumn(task.id, col.key, 1),
                                },
                                {
                                  label: 'Delete card',
                                  icon: <Trash2 size={13} />,
                                  danger: true,
                                  onClick: () => deleteProjectTask(activeProject.id, task.id),
                                },
                              ]}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <form
                    onSubmit={(e) => handleAddColumnTask(e, col.key)}
                    style={{ display: 'flex', gap: '6px', marginTop: '4px' }}
                  >
                    <input
                      value={columnDrafts[col.key]}
                      onChange={(e) =>
                        setColumnDrafts((prev) => ({ ...prev, [col.key]: e.target.value }))
                      }
                      placeholder={`+ Add to ${col.label.split(' ')[0]}...`}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: '32px',
                        padding: '0 9px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-input)',
                        fontSize: '12px',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="submit"
                      className="mini-ctrl-btn active"
                      style={{ height: '32px', padding: '0 9px' }}
                      aria-label={`Add card to ${col.label}`}
                    >
                      <Plus size={13} />
                    </button>
                  </form>
                </div>
              )
            })}
          </div>
        )}

        {/* Tab 2: Notion-Style Open Document & Notes Workspace */}
        {workspaceTab === 'notes' && (
          <div className="notion-workspace">
            <aside className="notion-pages-rail">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '8px',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    letterSpacing: '0.08em',
                    color: 'var(--text-muted)',
                  }}
                >
                  WORKSPACE PAGES
                </span>
                <button
                  type="button"
                  className="mini-ctrl-btn active"
                  onClick={handleCreateDocPage}
                  title="Create new document page"
                >
                  <Plus size={12} />
                  New Page
                </button>
              </div>

              {activeProject.projectNotes.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '8px 4px', lineHeight: 1.5 }}>
                  No pages yet. Click <strong>New Page</strong> to create a full workspace document for this project.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' }}>
                  {activeProject.projectNotes.map((n) => {
                    const isSelected = selectedNote?.id === n.id
                    return (
                      <button
                        key={n.id}
                        type="button"
                        className={`notion-page-item ${isSelected ? 'active' : ''}`}
                        onClick={() => setActiveNoteId(n.id)}
                      >
                        <FileText size={14} style={{ flexShrink: 0, opacity: 0.8 }} />
                        <span className="notion-page-item-title">
                          {n.title || 'Untitled Page'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </aside>

            <div className="notion-doc-canvas">
              {!selectedNote ? (
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    gap: '12px',
                    padding: '40px 20px',
                  }}
                >
                  <span className="os-icon-tile" style={{ width: '44px', height: '44px' }}>
                    <NotebookPen size={20} />
                  </span>
                  <div>
                    <h2 className="os-panel-title">Open Document Workspace</h2>
                    <p className="os-panel-subtitle" style={{ maxWidth: '420px', margin: '6px auto 0' }}>
                      Write long-form specs, brainstorms, scripts, supplier lists, or full plans for{' '}
                      {activeProject.name}—like Notion or a Word doc inside Jarvis.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    onClick={handleCreateDocPage}
                  >
                    <Plus size={14} />
                    Create First Page
                  </button>
                </div>
              ) : (
                <>
                  <div className="notion-toolbar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="mini-ctrl-btn"
                        onClick={() =>
                          insertDocSnippet(
                            selectedNote.content,
                            '# ',
                            (next) =>
                              updateProjectNote(activeProject.id, selectedNote.id, {
                                content: next,
                              }),
                            docTextareaRef.current
                          )
                        }
                      >
                        + Heading
                      </button>
                      <button
                        type="button"
                        className={`mini-ctrl-btn ${docListMode === 'bullet' ? 'active' : ''}`}
                        onClick={() =>
                          toggleStickyListMode(
                            'bullet',
                            docListMode,
                            setDocListMode,
                            selectedNote.content,
                            (next) =>
                              updateProjectNote(activeProject.id, selectedNote.id, {
                                content: next,
                              }),
                            docTextareaRef.current
                          )
                        }
                        title="Toggle continuous bullet list"
                      >
                        • Bullet
                      </button>
                      <button
                        type="button"
                        className={`mini-ctrl-btn ${docListMode === 'checklist' ? 'active' : ''}`}
                        onClick={() =>
                          toggleStickyListMode(
                            'checklist',
                            docListMode,
                            setDocListMode,
                            selectedNote.content,
                            (next) =>
                              updateProjectNote(activeProject.id, selectedNote.id, {
                                content: next,
                              }),
                            docTextareaRef.current
                          )
                        }
                        title="Toggle continuous checklist"
                      >
                        <ListChecks size={11} />
                        Checklist
                      </button>
                      <button
                        type="button"
                        className="mini-ctrl-btn"
                        onClick={() =>
                          insertDocSnippet(
                            selectedNote.content,
                            '────────────────────────\n',
                            (next) =>
                              updateProjectNote(activeProject.id, selectedNote.id, {
                                content: next,
                              }),
                            docTextareaRef.current
                          )
                        }
                      >
                        Divider
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span
                        className="tabular"
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10.5px',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {countWords(selectedNote.content)} words · {selectedNote.updatedAt}
                      </span>
                      <ActionMenu
                        ariaLabel="Page actions"
                        items={[
                          {
                            label: 'New page',
                            icon: <Plus size={13} />,
                            onClick: handleCreateDocPage,
                          },
                          {
                            label: 'Delete page',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => {
                              deleteProjectNote(activeProject.id, selectedNote.id)
                              setActiveNoteId(null)
                            },
                          },
                        ]}
                      />
                    </div>
                  </div>

                  <input
                    className="notion-title-input"
                    value={selectedNote.title}
                    onChange={(e) =>
                      updateProjectNote(activeProject.id, selectedNote.id, {
                        title: e.target.value,
                      })
                    }
                    placeholder="Untitled Page"
                  />

                  <textarea
                    ref={docTextareaRef}
                    className="notion-body-textarea"
                    value={selectedNote.content}
                    onChange={(e) =>
                      updateProjectNote(activeProject.id, selectedNote.id, {
                        content: e.target.value,
                      })
                    }
                    onKeyDown={(e) =>
                      handleStickyListKeyDown(e, docListMode, selectedNote.content, (next) =>
                        updateProjectNote(activeProject.id, selectedNote.id, {
                          content: next,
                        })
                      )
                    }
                    placeholder="Start writing freely... Document your entire idea, strategy, outline, or research here."
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Milestones & Links */}
        {workspaceTab === 'milestones' && (
          <div className="workspace-grid-2">
            <article className="os-panel">
              <div className="os-panel-header">
                <div>
                  <h2 className="os-panel-title">Milestones</h2>
                  <p className="os-panel-subtitle">Major checkpoints for {activeProject.name}</p>
                </div>
                <span className="os-icon-tile">
                  <Target size={15} />
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                {activeProject.milestones.length === 0 ? (
                  <div
                    className="os-subcard"
                    style={{ borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: '12.5px' }}
                  >
                    No milestones added yet.
                  </div>
                ) : (
                  activeProject.milestones.map((m) => (
                    <div key={m.id} className={`priority-row ${m.completed ? 'completed' : ''}`}>
                      <button
                        type="button"
                        className={`priority-check ${m.completed ? 'checked' : ''}`}
                        onClick={() => toggleProjectMilestone(activeProject.id, m.id)}
                        style={{ width: '18px', height: '18px', borderRadius: '5px' }}
                      >
                        {m.completed && <Check size={12} strokeWidth={2.5} />}
                      </button>
                      <div className="priority-text-wrap">
                        <div className="priority-title">{m.title}</div>
                        {m.targetDate && (
                          <div className="priority-meta">Target: {m.targetDate}</div>
                        )}
                      </div>
                      <ActionMenu
                        ariaLabel="Milestone actions"
                        items={[
                          {
                            label: m.completed ? 'Mark incomplete' : 'Mark complete',
                            icon: <Check size={13} />,
                            onClick: () => toggleProjectMilestone(activeProject.id, m.id),
                          },
                          {
                            label: 'Delete milestone',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => deleteProjectMilestone(activeProject.id, m.id),
                          },
                        ]}
                      />
                    </div>
                  ))
                )}
              </div>

              <form className="form-stack" onSubmit={handleAddMilestone}>
                <div className="field-row-2">
                  <input
                    value={milestoneTitle}
                    onChange={(e) => setMilestoneTitle(e.target.value)}
                    placeholder="Milestone title (e.g., Launch MVP)"
                    style={{
                      padding: '9px 11px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      fontSize: '12.5px',
                    }}
                  />
                  <input
                    value={milestoneDate}
                    onChange={(e) => setMilestoneDate(e.target.value)}
                    placeholder="Target date (optional)"
                    style={{
                      padding: '9px 11px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      fontSize: '12.5px',
                    }}
                  />
                </div>
                <button type="submit" className="os-btn os-btn-primary" style={{ alignSelf: 'flex-start' }}>
                  <Plus size={14} />
                  Add Milestone
                </button>
              </form>
            </article>

            <article className="os-panel">
              <div className="os-panel-header">
                <div>
                  <h2 className="os-panel-title">Links & Resources</h2>
                  <p className="os-panel-subtitle">Store docs, suppliers, repos, or inspiration URLs</p>
                </div>
                <span className="os-icon-tile">
                  <Link2 size={15} />
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                {activeProject.links.length === 0 ? (
                  <div
                    className="os-subcard"
                    style={{ borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: '12.5px' }}
                  >
                    No resource links saved for this project yet.
                  </div>
                ) : (
                  activeProject.links.map((lk) => (
                    <div
                      key={lk.id}
                      className="os-subcard"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}
                    >
                      <a
                        href={lk.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          color: 'var(--accent-bright)',
                          textDecoration: 'none',
                          fontSize: '13px',
                        }}
                      >
                        <ExternalLink size={13} />
                        {lk.label}
                      </a>
                      <ActionMenu
                        ariaLabel="Link actions"
                        items={[
                          {
                            label: 'Open link',
                            icon: <ExternalLink size={13} />,
                            onClick: () => window.open(lk.url, '_blank', 'noreferrer'),
                          },
                          {
                            label: 'Delete link',
                            icon: <Trash2 size={13} />,
                            danger: true,
                            onClick: () => deleteProjectLink(activeProject.id, lk.id),
                          },
                        ]}
                      />
                    </div>
                  ))
                )}
              </div>

              <form className="form-stack" onSubmit={handleAddLink}>
                <div className="field-row-2">
                  <input
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder="Label (e.g., Supplier Sheet, Studio Docs)"
                    style={{
                      padding: '9px 11px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      fontSize: '12.5px',
                    }}
                  />
                  <input
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    style={{
                      padding: '9px 11px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      fontSize: '12.5px',
                    }}
                  />
                </div>
                <button type="submit" className="os-btn os-btn-primary" style={{ alignSelf: 'flex-start' }}>
                  <Plus size={14} />
                  Save Link
                </button>
              </form>
            </article>
          </div>
        )}

        {/* Notion-Style Card Document Modal (opens when clicking any card on the board) */}
        {openedCard && (
          <div className="modal-backdrop" onClick={() => setOpenTaskId(null)}>
            <div className="notion-modal-card" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div className="pill-tabs">
                  {BOARD_COLUMNS.map((col) => (
                    <button
                      key={col.key}
                      type="button"
                      className={`pill-tab ${openedCard.column === col.key ? 'active' : ''}`}
                      onClick={() => moveProjectTask(activeProject.id, openedCard.id, col.key)}
                    >
                      {col.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="os-icon-btn"
                  onClick={() => setOpenTaskId(null)}
                  aria-label="Close card document"
                >
                  <X size={15} />
                </button>
              </div>

              <input
                className="notion-title-input"
                style={{ fontSize: '22px' }}
                value={openedCard.title}
                onChange={(e) =>
                  updateProjectTask(activeProject.id, openedCard.id, {
                    title: e.target.value,
                  })
                }
                placeholder="Card title"
              />

              <div className="notion-toolbar" style={{ paddingBottom: '10px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="mini-ctrl-btn"
                    onClick={() =>
                      insertDocSnippet(
                        openedCard.notes ?? '',
                        '# ',
                        (next) =>
                          updateProjectTask(activeProject.id, openedCard.id, { notes: next }),
                        modalTextareaRef.current
                      )
                    }
                  >
                    + Heading
                  </button>
                  <button
                    type="button"
                    className={`mini-ctrl-btn ${modalListMode === 'bullet' ? 'active' : ''}`}
                    onClick={() =>
                      toggleStickyListMode(
                        'bullet',
                        modalListMode,
                        setModalListMode,
                        openedCard.notes ?? '',
                        (next) =>
                          updateProjectTask(activeProject.id, openedCard.id, { notes: next }),
                        modalTextareaRef.current
                      )
                    }
                    title="Toggle continuous bullet list"
                  >
                    • Bullet
                  </button>
                  <button
                    type="button"
                    className={`mini-ctrl-btn ${modalListMode === 'checklist' ? 'active' : ''}`}
                    onClick={() =>
                      toggleStickyListMode(
                        'checklist',
                        modalListMode,
                        setModalListMode,
                        openedCard.notes ?? '',
                        (next) =>
                          updateProjectTask(activeProject.id, openedCard.id, { notes: next }),
                        modalTextareaRef.current
                      )
                    }
                    title="Toggle continuous checklist"
                  >
                    <ListChecks size={11} />
                    Checklist
                  </button>
                </div>

                <span
                  className="tabular"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)' }}
                >
                  {countWords(openedCard.notes ?? '')} words · auto-saved
                </span>
              </div>

              <textarea
                ref={modalTextareaRef}
                className="notion-body-textarea"
                style={{ minHeight: '280px' }}
                value={openedCard.notes ?? ''}
                onChange={(e) =>
                  updateProjectTask(activeProject.id, openedCard.id, {
                    notes: e.target.value,
                  })
                }
                onKeyDown={(e) =>
                  handleStickyListKeyDown(
                    e,
                    modalListMode,
                    openedCard.notes ?? '',
                    (next) =>
                      updateProjectTask(activeProject.id, openedCard.id, { notes: next })
                  )
                }
                placeholder="Write all your brainstorm details, steps, links, or full notes for this item..."
                autoFocus
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="os-btn"
                  style={{ color: 'var(--rose)', borderColor: 'rgba(248, 113, 113, 0.28)' }}
                  onClick={() => {
                    deleteProjectTask(activeProject.id, openedCard.id)
                    setOpenTaskId(null)
                  }}
                >
                  <Trash2 size={13} />
                  Delete Card
                </button>
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  onClick={() => setOpenTaskId(null)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    )
  }

  // ============================================================================
  // PROJECTS DIRECTORY (ALL OPEN VENTURES & IDEAS)
  // ============================================================================
  return (
    <section>
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">PROJECTS · VENTURE WORKSPACES</div>
          <h1>Projects</h1>
          <p>
            Create a dedicated Notion-style workspace for any venture or idea, then click to open its board and documents.
          </p>
        </div>
      </div>

      <div className="workspace-grid-2" style={{ marginBottom: '16px' }}>
        <article className="os-panel">
          <div className="os-panel-header">
            <div>
              <h2 className="os-panel-title">Create New Project</h2>
              <p className="os-panel-subtitle">Opens directly into your planning workspace</p>
            </div>
            <span className="os-icon-tile">
              <FolderKanban size={15} />
            </span>
          </div>

          <form className="form-stack" onSubmit={handleCreateProject}>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="proj-name">Project Name</label>
                <input
                  id="proj-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter project name..."
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="proj-domain">Category</label>
                <input
                  id="proj-domain"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="Enter category..."
                />
              </div>
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="proj-desc">Brief Vision (optional)</label>
                <input
                  id="proj-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What are you building or testing?"
                />
              </div>
              <div className="field-group">
                <label htmlFor="proj-status">Status</label>
                <select
                  id="proj-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectWorkspace['status'])}
                >
                  <option value="Active">Active</option>
                  <option value="Planning">Planning</option>
                  <option value="Paused">Paused</option>
                </select>
              </div>
            </div>

            <button type="submit" className="os-btn os-btn-primary" style={{ alignSelf: 'flex-start' }}>
              <Plus size={14} />
              Create & Open Workspace
            </button>
          </form>
        </article>

        <article
          className="os-panel"
          onMouseEnter={() => setRadarPaused(true)}
          onMouseLeave={() => setRadarPaused(false)}
          style={{ justifyContent: 'space-between' }}
        >
          <div className="os-panel-header" style={{ marginBottom: '10px' }}>
            <div>
              <h2 className="os-panel-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                Action Radar
                {radarItems.length > 0 && (
                  <span className="badge-delta accent tabular" style={{ fontSize: '10px' }}>
                    {safeRadarIndex + 1} / {radarItems.length}
                  </span>
                )}
              </h2>
              <p className="os-panel-subtitle">
                {state.projects.length} open {state.projects.length === 1 ? 'workspace' : 'workspaces'} · cycles through unaddressed ideas &amp; tasks
              </p>
            </div>

            {radarItems.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  className="os-icon-btn"
                  style={{ width: '30px', height: '30px' }}
                  onClick={() =>
                    setRadarIndex((prev) => (prev - 1 + radarItems.length) % radarItems.length)
                  }
                  title="Previous item"
                  aria-label="Previous action item"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  className="os-icon-btn"
                  style={{ width: '30px', height: '30px' }}
                  onClick={() => setRadarIndex((prev) => (prev + 1) % radarItems.length)}
                  title="Next item"
                  aria-label="Next action item"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>

          {!currentRadarItem ? (
            <div
              className="os-subcard"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                borderStyle: 'dashed',
                gap: '6px',
              }}
            >
              <div style={{ fontSize: '13.5px', fontWeight: 500, color: 'var(--text-primary)' }}>
                {state.projects.length === 0
                  ? 'No project items to surface yet'
                  : 'All project ideas & tasks are caught up'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {state.projects.length === 0
                  ? 'Create a project on the left and drop ideas into its board—unaddressed items will rotate here automatically.'
                  : 'Add new ideas or tasks inside any workspace and they will cycle here so nothing gets forgotten.'}
              </div>
            </div>
          ) : (
            <div
              className="os-subcard"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
                borderColor: 'rgba(255, 255, 255, 0.14)',
                background: '#141418',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    marginBottom: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      color: 'var(--accent-bright)',
                    }}
                  >
                    <Lightbulb size={12} />
                    {currentRadarItem.projectName.toUpperCase()} ·{' '}
                    {currentRadarItem.kind === 'milestone'
                      ? 'MILESTONE'
                      : currentRadarItem.column === 'ideas'
                      ? 'UNADDRESSED IDEA'
                      : currentRadarItem.column === 'todo'
                      ? 'TO DO'
                      : 'IN PROGRESS'}
                  </span>

                  <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    {radarPaused ? 'Paused' : 'Auto-cycling'}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 500,
                    color: 'var(--text-primary)',
                    lineHeight: 1.4,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {currentRadarItem.title}
                </div>

                {currentRadarItem.kind === 'task' && currentRadarItem.preview && (
                  <p
                    className="board-card-preview"
                    style={{ margin: '6px 0 0', fontSize: '12px' }}
                  >
                    {currentRadarItem.preview}
                  </p>
                )}

                {currentRadarItem.kind === 'milestone' && currentRadarItem.targetDate && (
                  <div style={{ marginTop: '6px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Target: {currentRadarItem.targetDate}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                  paddingTop: '8px',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {currentRadarItem.kind === 'task' ? (
                    <button
                      type="button"
                      className="os-btn os-btn-primary"
                      style={{ height: '30px', padding: '0 11px', fontSize: '11.5px' }}
                      onClick={() => {
                        const nextCol: ProjectTaskColumn =
                          currentRadarItem.column === 'ideas'
                            ? 'todo'
                            : currentRadarItem.column === 'todo'
                            ? 'in_progress'
                            : 'done'
                        moveProjectTask(currentRadarItem.projectId, currentRadarItem.id, nextCol)
                      }}
                    >
                      <Check size={12} />
                      {currentRadarItem.column === 'ideas'
                        ? 'Move to To Do'
                        : currentRadarItem.column === 'todo'
                        ? 'Start Task'
                        : 'Mark Done'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="os-btn os-btn-primary"
                      style={{ height: '30px', padding: '0 11px', fontSize: '11.5px' }}
                      onClick={() =>
                        toggleProjectMilestone(currentRadarItem.projectId, currentRadarItem.id)
                      }
                    >
                      <Check size={12} />
                      Complete
                    </button>
                  )}

                  <button
                    type="button"
                    className="os-btn"
                    style={{ height: '30px', padding: '0 10px', fontSize: '11.5px' }}
                    onClick={() => {
                      setOpenProjectId(currentRadarItem.projectId)
                      if (currentRadarItem.kind === 'task') {
                        setWorkspaceTab('board')
                        setOpenTaskId(currentRadarItem.id)
                      } else {
                        setWorkspaceTab('milestones')
                      }
                    }}
                  >
                    Open
                    <ArrowUpRight size={12} />
                  </button>
                </div>

                <button
                  type="button"
                  className="os-btn os-btn-ghost"
                  style={{ height: '30px', padding: '0 9px', fontSize: '11.5px' }}
                  onClick={() => {
                    if (currentRadarItem.kind === 'task') {
                      updateProjectTask(currentRadarItem.projectId, currentRadarItem.id, {
                        radarDismissed: true,
                      })
                    } else {
                      dismissProjectMilestone(currentRadarItem.projectId, currentRadarItem.id)
                    }
                  }}
                  title="Dismiss from Action Radar without deleting from your project"
                >
                  <X size={12} />
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </article>
      </div>

      {state.projects.length > 0 && (
        <div className="workspace-grid-3">
          {state.projects.map((proj) => {
            const pct = computeAutoProgress(proj)
            return (
              <article
                key={proj.id}
                className="os-panel project-card-btn"
                onClick={() => {
                  setOpenProjectId(proj.id)
                  setWorkspaceTab('board')
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setOpenProjectId(proj.id)
                    setWorkspaceTab('board')
                  }
                }}
              >
                <div className="os-panel-header">
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        color: 'var(--accent-bright)',
                        marginBottom: '4px',
                      }}
                    >
                      {proj.domain.toUpperCase()}
                    </div>
                    <h2 className="os-panel-title" style={{ overflowWrap: 'anywhere' }}>
                      {proj.name}
                    </h2>
                  </div>
                  <span className="os-icon-btn" aria-hidden="true">
                    <ArrowUpRight size={15} />
                  </span>
                </div>

                {proj.description && (
                  <p
                    style={{
                      margin: '0 0 12px',
                      fontSize: '12.5px',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.45,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {proj.description}
                  </p>
                )}

                <div className="os-subcard" style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Progress</span>
                    <span className="tabular">{pct}%</span>
                  </div>
                  <div className="pillar-bar">
                    <div className="pillar-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 'auto',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <span className="badge-delta accent">{proj.status}</span>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {proj.boardTasks.length} cards · {proj.projectNotes.length} docs
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
