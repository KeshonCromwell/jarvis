import { useState } from 'react'
import { ArrowUpRight, NotebookPen, Pin, Plus } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'

export default function NotesQuickWidget() {
  const { state, setActiveSection, addNote } = useJarvis()
  const [draft, setDraft] = useState('')

  const recentNotes = [...state.notes]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .slice(0, 3)

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    addNote({
      title: draft.trim().slice(0, 48),
      category: 'Quick Note',
      body: draft.trim(),
    })
    setDraft('')
  }

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Notes &amp; Ideas</h2>
          <p className="os-panel-subtitle">
            {state.notes.length === 0
              ? 'Capture quick notes & ideas'
              : `${state.notes.length} saved notes`}
          </p>
        </div>
        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('notes')}
          title="Open Notes & Ideas"
          aria-label="Open Notes & Ideas"
        >
          <ArrowUpRight size={15} />
        </button>
      </div>

      {recentNotes.length === 0 ? (
        <div
          className="os-subcard"
          style={{
            borderStyle: 'dashed',
            padding: '16px',
            marginBottom: '10px',
            fontSize: '12px',
            color: 'var(--text-muted)',
          }}
        >
          No notes saved yet. Capture a quick thought or study below.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '10px' }}>
          {recentNotes.map((note) => (
            <button
              key={note.id}
              type="button"
              className="os-subcard"
              onClick={() => setActiveSection('notes')}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                padding: '9px 11px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {note.pinned ? (
                    <Pin size={11} style={{ color: 'var(--accent-bright)', flexShrink: 0 }} />
                  ) : (
                    <NotebookPen size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  )}
                  <strong style={{ fontSize: '12.5px', fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {note.title}
                  </strong>
                </div>
              </div>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', flexShrink: 0 }}>
                {note.category}
              </span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleQuickAdd} className="priority-add-form" style={{ marginTop: 'auto' }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Quick note or idea..."
          aria-label="Quick note"
        />
        <button type="submit" className="os-btn os-btn-primary">
          <Plus size={14} />
          Save
        </button>
      </form>
    </article>
  )
}
