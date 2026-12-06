import type React from 'react'

export type StickyListMode = 'bullet' | 'checklist' | null

/** Count whitespace-delimited words in a freeform document. */
export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

/** Insert a markdown/list snippet at the active textarea cursor position. */
export function insertDocSnippet(
  currentText: string,
  snippet: string,
  apply: (next: string) => void,
  textarea: HTMLTextAreaElement | null
): void {
  const start = textarea?.selectionStart ?? currentText.length
  const end = textarea?.selectionEnd ?? currentText.length
  const before = currentText.slice(0, start)
  const after = currentText.slice(end)
  const needsNewline = before.length > 0 && !before.endsWith('\n')
  const inserted = `${needsNewline ? '\n' : ''}${snippet}`
  const next = `${before}${inserted}${after}`
  const cursorPos = before.length + inserted.length
  apply(next)
  setTimeout(() => {
    if (textarea) {
      textarea.focus()
      textarea.selectionStart = cursorPos
      textarea.selectionEnd = cursorPos
    }
  }, 0)
}

/** Toggle sticky bullet or checklist mode and seed the active line if needed. */
export function toggleStickyListMode(
  mode: Exclude<StickyListMode, null>,
  currentMode: StickyListMode,
  setMode: (m: StickyListMode) => void,
  currentText: string,
  apply: (next: string) => void,
  textarea: HTMLTextAreaElement | null
): void {
  if (currentMode === mode) {
    setMode(null)
    setTimeout(() => textarea?.focus(), 0)
    return
  }
  setMode(mode)
  const prefix = mode === 'bullet' ? '• ' : '[ ] '
  const start = textarea?.selectionStart ?? currentText.length
  const lineStart = currentText.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const currentLine = currentText.slice(lineStart, start)
  if (!currentLine.startsWith(prefix)) {
    insertDocSnippet(currentText, prefix, apply, textarea)
  } else {
    setTimeout(() => textarea?.focus(), 0)
  }
}

/** Continue active bullet or checklist prefixes on Enter. */
export function handleStickyListKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  mode: StickyListMode,
  currentText: string,
  apply: (next: string) => void
): void {
  if (e.key !== 'Enter' || e.shiftKey || !mode) return
  e.preventDefault()
  const el = e.currentTarget
  const start = el.selectionStart ?? currentText.length
  const end = el.selectionEnd ?? currentText.length
  const prefix = mode === 'bullet' ? '• ' : '[ ] '
  const inserted = `\n${prefix}`
  const next = `${currentText.slice(0, start)}${inserted}${currentText.slice(end)}`
  const cursorPos = start + inserted.length
  apply(next)
  setTimeout(() => {
    el.selectionStart = cursorPos
    el.selectionEnd = cursorPos
  }, 0)
}
