import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react'

interface RichNoteEditorProps {
  noteId: string
  initialBody: string
  initialHtml?: string
  onChange: (html: string, plainText: string) => void
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function plainTextToInitialHtml(text: string): string {
  if (!text.trim()) return ''
  return text
    .split('\n')
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p><br></p>'))
    .join('')
}

export default function RichNoteEditor({
  noteId,
  initialBody,
  initialHtml,
  onChange,
}: RichNoteEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const savedRangeRef = useRef<Range | null>(null)
  const [linkBarOpen, setLinkBarOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    ul: false,
    ol: false,
    block: 'p',
  })

  // Initialize DOM only when switching to a different noteId
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    el.innerHTML =
      initialHtml && initialHtml.trim().length > 0
        ? initialHtml
        : plainTextToInitialHtml(initialBody)
  }, [noteId]) // eslint-disable-line react-hooks/exhaustive-deps

  const refreshToolbarState = useCallback(() => {
    try {
      const blockVal = (document.queryCommandValue('formatBlock') || 'p')
        .toLowerCase()
        .replace(/[<>]/g, '')
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
        block: blockVal,
      })
    } catch {
      // Ignore queryCommand errors when selection is outside editor
    }
  }, [])

  useEffect(() => {
    function handleSelChange() {
      const sel = window.getSelection()
      if (!sel || sel.rangeCount === 0) return
      const anchor = sel.anchorNode
      if (anchor && editorRef.current?.contains(anchor)) {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange()
        refreshToolbarState()
      }
    }
    document.addEventListener('selectionchange', handleSelChange)
    return () => document.removeEventListener('selectionchange', handleSelChange)
  }, [refreshToolbarState])

  function syncOut() {
    const el = editorRef.current
    if (!el) return
    const html = el.innerHTML
    const text = el.innerText.replace(/\u00a0/g, ' ').trimEnd()
    onChange(html, text)
  }

  function exec(command: string, value?: string) {
    editorRef.current?.focus()
    document.execCommand(command, false, value)
    syncOut()
    refreshToolbarState()
  }

  function toggleBlock(tag: 'h1' | 'h2' | 'blockquote' | 'pre') {
    const target = activeFormats.block === tag ? 'p' : tag
    exec('formatBlock', target)
  }

  function toggleHighlight() {
    editorRef.current?.focus()
    const currentBg = document.queryCommandValue('hiliteColor')
    const hasHighlight =
      currentBg &&
      currentBg !== 'transparent' &&
      currentBg !== 'rgba(0, 0, 0, 0)' &&
      currentBg !== 'rgb(0, 0, 0)'
    document.execCommand(
      'hiliteColor',
      false,
      hasHighlight ? 'transparent' : 'rgba(255, 255, 255, 0.16)'
    )
    syncOut()
  }

  function insertChecklistRow() {
    const el = editorRef.current
    if (!el) return
    el.focus()

    const row = document.createElement('div')
    row.className = 'note-todo-row'

    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.className = 'note-todo-cb'

    const span = document.createElement('span')
    span.className = 'note-todo-text'
    span.appendChild(document.createElement('br'))

    row.appendChild(cb)
    row.appendChild(span)

    const sel = window.getSelection()
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0)
      range.collapse(false)
      let container: Node | null = range.startContainer
      while (container && container.parentNode !== el) {
        container = container.parentNode
      }
      if (container && container.parentNode === el) {
        container.parentNode.insertBefore(row, container.nextSibling)
      } else {
        el.appendChild(row)
      }
    } else {
      el.appendChild(row)
    }

    const nextRange = document.createRange()
    nextRange.selectNodeContents(span)
    nextRange.collapse(true)
    sel?.removeAllRanges()
    sel?.addRange(nextRange)

    syncOut()
  }

  function handleApplyLink(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      setLinkBarOpen(false)
      return
    }
    const safeUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const el = editorRef.current
    if (!el) return
    el.focus()

    const sel = window.getSelection()
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges()
      sel.addRange(savedRangeRef.current)
    }

    if (sel && sel.isCollapsed) {
      const anchor = document.createElement('a')
      anchor.href = safeUrl
      anchor.target = '_blank'
      anchor.rel = 'noreferrer'
      anchor.textContent = trimmed
      const r = sel.rangeCount > 0 ? sel.getRangeAt(0) : null
      if (r) {
        r.insertNode(anchor)
        r.setStartAfter(anchor)
        r.collapse(true)
      } else {
        el.appendChild(anchor)
      }
    } else {
      document.execCommand('createLink', false, safeUrl)
      el.querySelectorAll('a').forEach((a) => {
        a.target = '_blank'
        a.rel = 'noreferrer'
      })
    }

    setLinkUrl('')
    setLinkBarOpen(false)
    syncOut()
  }

  function handleSurfaceKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Enter' || e.shiftKey) return
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    let node: Node | null = sel.anchorNode
    let todoRow: HTMLElement | null = null
    while (node && node !== editorRef.current) {
      if (node instanceof HTMLElement && node.classList.contains('note-todo-row')) {
        todoRow = node
        break
      }
      node = node.parentNode
    }

    if (!todoRow) return
    e.preventDefault()

    const textEl = todoRow.querySelector('.note-todo-text')
    const currentText = textEl?.textContent?.trim() ?? ''

    if (!currentText) {
      // Exit checklist on empty line
      const p = document.createElement('p')
      p.appendChild(document.createElement('br'))
      todoRow.replaceWith(p)
      const r = document.createRange()
      r.selectNodeContents(p)
      r.collapse(true)
      sel.removeAllRanges()
      sel.addRange(r)
      syncOut()
      return
    }

    const nextRow = document.createElement('div')
    nextRow.className = 'note-todo-row'
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.className = 'note-todo-cb'
    const span = document.createElement('span')
    span.className = 'note-todo-text'
    span.appendChild(document.createElement('br'))
    nextRow.appendChild(cb)
    nextRow.appendChild(span)

    todoRow.parentNode?.insertBefore(nextRow, todoRow.nextSibling)
    const r = document.createRange()
    r.selectNodeContents(span)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
    syncOut()
  }

  function handleSurfaceClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      if (target.checked) {
        target.setAttribute('checked', 'checked')
        target.closest('.note-todo-row')?.classList.add('done')
      } else {
        target.removeAttribute('checked')
        target.closest('.note-todo-row')?.classList.remove('done')
      }
      syncOut()
    } else if (target instanceof HTMLAnchorElement) {
      window.open(target.href, '_blank', 'noreferrer')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '10px' }}>
      <div className="rich-editor-toolbar">
        <div className="rich-toolbar-group">
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.block === 'h1' ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlock('h1')}
            title="Heading 1"
          >
            <Heading1 size={13} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.block === 'h2' ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlock('h2')}
            title="Heading 2"
          >
            <Heading2 size={13} />
          </button>
        </div>

        <span className="rich-toolbar-sep" />

        <div className="rich-toolbar-group">
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.bold ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('bold')}
            title="Bold (Ctrl+B)"
          >
            <Bold size={12} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.italic ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('italic')}
            title="Italic (Ctrl+I)"
          >
            <Italic size={12} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.underline ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('underline')}
            title="Underline (Ctrl+U)"
          >
            <Underline size={12} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.strike ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('strikeThrough')}
            title="Strikethrough"
          >
            <Strikethrough size={12} />
          </button>
          <button
            type="button"
            className="mini-ctrl-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleHighlight}
            title="Highlight"
          >
            <Highlighter size={12} />
          </button>
        </div>

        <span className="rich-toolbar-sep" />

        <div className="rich-toolbar-group">
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.ul ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertUnorderedList')}
            title="Bullet List"
          >
            <List size={13} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.ol ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertOrderedList')}
            title="Numbered List"
          >
            <ListOrdered size={13} />
          </button>
          <button
            type="button"
            className="mini-ctrl-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={insertChecklistRow}
            title="Interactive Checklist"
          >
            <ListChecks size={13} />
          </button>
        </div>

        <span className="rich-toolbar-sep" />

        <div className="rich-toolbar-group">
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.block === 'blockquote' ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlock('blockquote')}
            title="Quote / Callout"
          >
            <Quote size={12} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${activeFormats.block === 'pre' ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlock('pre')}
            title="Code Block"
          >
            <Code size={12} />
          </button>
          <button
            type="button"
            className={`mini-ctrl-btn ${linkBarOpen ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setLinkBarOpen((v) => !v)}
            title="Insert Link"
          >
            <Link2 size={12} />
          </button>
          <button
            type="button"
            className="mini-ctrl-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertHorizontalRule')}
            title="Divider"
          >
            <Minus size={12} />
          </button>
        </div>

        <span className="rich-toolbar-sep" />

        <div className="rich-toolbar-group">
          <button
            type="button"
            className="mini-ctrl-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('undo')}
            title="Undo"
          >
            <Undo2 size={12} />
          </button>
          <button
            type="button"
            className="mini-ctrl-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('redo')}
            title="Redo"
          >
            <Redo2 size={12} />
          </button>
        </div>
      </div>

      {linkBarOpen && (
        <form
          onSubmit={handleApplyLink}
          style={{ display: 'flex', gap: '6px', alignItems: 'center' }}
        >
          <input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Paste URL (e.g., https://...)"
            autoFocus
            style={{
              flex: 1,
              height: '32px',
              padding: '0 10px',
              borderRadius: '8px',
              border: '1px solid var(--border-accent)',
              background: 'var(--bg-input)',
              fontSize: '12px',
              outline: 'none',
            }}
          />
          <button type="submit" className="os-btn os-btn-primary" style={{ height: '32px' }}>
            Insert Link
          </button>
          <button
            type="button"
            className="os-btn os-btn-ghost"
            style={{ height: '32px' }}
            onClick={() => setLinkBarOpen(false)}
          >
            Cancel
          </button>
        </form>
      )}

      <div
        key={noteId}
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={syncOut}
        onKeyDown={handleSurfaceKeyDown}
        onClick={handleSurfaceClick}
        data-placeholder="Start writing freely... Use headings, bold, highlights, lists, interactive checklists, callouts, and links."
        className="rich-editor-surface"
      />
    </div>
  )
}
