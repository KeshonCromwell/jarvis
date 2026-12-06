import { useRef, useState } from 'react'
import { Check, RotateCcw, X, ZoomIn } from 'lucide-react'

interface AvatarCropModalProps {
  imageSrc: string
  onCancel: () => void
  onSave: (croppedDataUrl: string) => void
}

const VIEWPORT_SIZE = 240
const OUTPUT_SIZE = 256

export function AvatarCropModal({ imageSrc, onCancel, onSave }: AvatarCropModalProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const dragStartRef = useRef<{ ptrX: number; ptrY: number; startX: number; startY: number } | null>(
    null
  )

  const baseScale = naturalSize
    ? VIEWPORT_SIZE / Math.max(1, Math.min(naturalSize.w, naturalSize.h))
    : 1
  const drawW = naturalSize ? naturalSize.w * baseScale * zoom : VIEWPORT_SIZE
  const drawH = naturalSize ? naturalSize.h * baseScale * zoom : VIEWPORT_SIZE

  function clampOffset(x: number, y: number, w: number, h: number) {
    const maxX = Math.max(0, (w - VIEWPORT_SIZE) / 2)
    const maxY = Math.max(0, (h - VIEWPORT_SIZE) / 2)
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    }
  }

  function handleZoomChange(nextZoom: number) {
    setZoom(nextZoom)
    if (!naturalSize) return
    const nextW = naturalSize.w * baseScale * nextZoom
    const nextH = naturalSize.h * baseScale * nextZoom
    setOffset((prev) => clampOffset(prev.x, prev.y, nextW, nextH))
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    dragStartRef.current = {
      ptrX: e.clientX,
      ptrY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !dragStartRef.current) return
    const dx = e.clientX - dragStartRef.current.ptrX
    const dy = e.clientY - dragStartRef.current.ptrY
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, drawW, drawH))
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setDragging(false)
    dragStartRef.current = null
  }

  function handleSaveCrop() {
    const img = imgRef.current
    if (!img || !naturalSize) return

    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const ratio = OUTPUT_SIZE / VIEWPORT_SIZE
    const targetW = drawW * ratio
    const targetH = drawH * ratio
    const targetX = (OUTPUT_SIZE - targetW) / 2 + offset.x * ratio
    const targetY = (OUTPUT_SIZE - targetH) / 2 + offset.y * ratio

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, targetX, targetY, targetW, targetH)

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
    onSave(dataUrl)
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crop profile picture"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="os-panel avatar-crop-modal">
        <div className="os-panel-header" style={{ marginBottom: '12px' }}>
          <div>
            <h2 className="os-panel-title">Frame Your Profile Photo</h2>
            <p className="os-panel-subtitle">
              Auto-centered inside the circle — drag or zoom to adjust
            </p>
          </div>
          <button
            type="button"
            className="os-icon-btn"
            onClick={onCancel}
            aria-label="Close photo cropper"
          >
            <X size={15} />
          </button>
        </div>

        <div
          className="avatar-crop-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            draggable={false}
            onLoad={(e) => {
              const el = e.currentTarget
              setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight })
            }}
            style={{
              position: 'absolute',
              width: `${drawW}px`,
              height: `${drawH}px`,
              left: `${(VIEWPORT_SIZE - drawW) / 2 + offset.x}px`,
              top: `${(VIEWPORT_SIZE - drawH) / 2 + offset.y}px`,
              maxWidth: 'none',
              maxHeight: 'none',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          />
          <div className="avatar-crop-ring" aria-hidden="true" />
        </div>

        <div className="avatar-crop-controls">
          <ZoomIn size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            aria-label="Zoom profile photo"
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            style={{ flex: 1, accentColor: '#f4f4f5' }}
          />
          <button
            type="button"
            className="mini-ctrl-btn"
            onClick={() => {
              setZoom(1)
              setOffset({ x: 0, y: 0 })
            }}
          >
            <RotateCcw size={11} />
            Center
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
          <button type="button" className="os-btn os-btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="os-btn os-btn-primary"
            disabled={!naturalSize}
            onClick={handleSaveCrop}
          >
            <Check size={14} />
            Save Photo
          </button>
        </div>
      </div>
    </div>
  )
}
