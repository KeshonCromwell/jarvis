import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MoreVertical } from 'lucide-react'

export interface ActionMenuItem {
  label: string
  icon?: ReactNode
  onClick: () => void
  danger?: boolean
  disabled?: boolean
}

interface ActionMenuProps {
  items: ActionMenuItem[]
  ariaLabel?: string
  size?: number
}

interface MenuCoords {
  top?: number
  bottom?: number
  right: number
}

export default function ActionMenu({
  items,
  ariaLabel = 'More actions',
  size = 14,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<MenuCoords>({ top: 0, right: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  function openMenu(e: React.MouseEvent) {
    e.stopPropagation()
    if (open) {
      setOpen(false)
      return
    }
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) {
      const flipUp = rect.bottom + 150 > window.innerHeight
      setCoords(
        flipUp
          ? {
              bottom: window.innerHeight - rect.top + 6,
              right: Math.max(8, window.innerWidth - rect.right),
            }
          : {
              top: rect.bottom + 6,
              right: Math.max(8, window.innerWidth - rect.right),
            }
      )
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return

    function handleOutside(event: MouseEvent) {
      const target = event.target as Node
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return
      }
      setOpen(false)
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    function handleScroll() {
      setOpen(false)
    }

    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    window.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="os-menu-trigger"
        onClick={openMenu}
        aria-label={ariaLabel}
        aria-expanded={open}
        title={ariaLabel}
      >
        <MoreVertical size={size} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="os-action-menu"
            style={{
              top: coords.top,
              bottom: coords.bottom,
              right: coords.right,
            }}
            onClick={(e) => e.stopPropagation()}
            role="menu"
          >
            {items.map((item, idx) => (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={`os-action-menu-item ${item.danger ? 'danger' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  setOpen(false)
                  item.onClick()
                }}
              >
                {item.icon && <span className="os-action-menu-icon">{item.icon}</span>}
                <span>{item.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  )
}
