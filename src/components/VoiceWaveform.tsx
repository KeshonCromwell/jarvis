import { useEffect, useRef } from 'react'

export type VoiceWaveState = 'idle' | 'typing' | 'listening' | 'thinking' | 'speaking'

interface VoiceWaveformProps {
  state: VoiceWaveState
  micLevelRef?: React.MutableRefObject<number>
  ttsLevelRef?: React.MutableRefObject<number>
  onLedIntensity?: (intensity: number) => void
}

/**
 * High-precision 60fps flatline -> acoustic glow oscilloscope.
 * Flatlines calmly when dormant; blooms into multi-harmonic electric-blue
 * ribbons when listening, thinking, or speaking — also driving chamber LED intensity.
 */
export default function VoiceWaveform({
  state,
  micLevelRef,
  ttsLevelRef,
  onLedIntensity,
}: VoiceWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef<VoiceWaveState>(state)
  const callbackRef = useRef(onLedIntensity)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    callbackRef.current = onLedIntensity
  }, [onLedIntensity])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId = 0
    let active = true
    let smoothAmp = 0.015
    let phase = 0

    function resize() {
      if (!canvas) return
      const parent = canvas.parentElement
      if (!parent) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = parent.clientWidth
      const h = parent.clientHeight
      if (!w || !h) return
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const ro = new ResizeObserver(resize)
    if (canvas.parentElement) ro.observe(canvas.parentElement)
    window.addEventListener('resize', resize)

    const ribbons = [
      { freq: 1.0, speed: 1.0, ampScale: 1.0, width: 1.75, color: 'rgba(250, 250, 250, 0.92)', glow: 'rgba(255, 255, 255, 0.45)', blur: 10 },
      { freq: 1.55, speed: -1.35, ampScale: 0.7, width: 1.15, color: 'rgba(212, 212, 216, 0.56)', glow: 'rgba(212, 212, 216, 0.25)', blur: 8 },
      { freq: 2.2, speed: 1.85, ampScale: 0.45, width: 0.9, color: 'rgba(161, 161, 170, 0.34)', glow: 'rgba(161, 161, 170, 0.16)', blur: 6 },
    ]

    function render(nowMs: number) {
      if (!active || !canvas || !ctx) return
      animId = requestAnimationFrame(render)

      const t = nowMs * 0.001
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (!w || !h) return

      ctx.clearRect(0, 0, w, h)

      const cur = stateRef.current
      const liveMic = micLevelRef?.current ?? 0
      const liveTts = ttsLevelRef?.current ?? 0

      // Target amplitude: gentle living micro-breath when dormant, silky rise on voice/speech
      let targetAmp = 0.032 + 0.018 * Math.sin(t * 1.45)
      if (cur === 'speaking') {
        if (liveTts > 0.02) {
          targetAmp = Math.max(0.14, Math.min(0.92, liveTts))
        } else {
          const syllable =
            0.44 +
            0.22 * Math.sin(t * 3.1) +
            0.14 * Math.sin(t * 5.2 + 1.1) * Math.cos(t * 2.1)
          targetAmp = Math.max(0.2, Math.min(0.85, syllable))
        }
      } else if (cur === 'listening') {
        targetAmp = Math.max(0.12, Math.min(0.88, liveMic > 0.02 ? liveMic : 0.18 + Math.sin(t * 2.2) * 0.05))
      } else if (cur === 'thinking') {
        targetAmp = 0.22 + Math.sin(t * 2.8) * 0.07
      } else if (cur === 'typing') {
        targetAmp = 0.1 + Math.sin(t * 2.4) * 0.03
      }

      const lerpRate = cur === 'listening' ? 0.09 : 0.055
      smoothAmp += (targetAmp - smoothAmp) * lerpRate
      phase += 0.018 + smoothAmp * 0.028

      // Notify parent chamber CSS variable for synced room LED glow
      callbackRef.current?.(smoothAmp)

      const midY = h / 2
      const maxWaveH = h * 0.42

      // Draw faint flat baseline always anchored across the room
      ctx.save()
      const baseGrad = ctx.createLinearGradient(0, 0, w, 0)
      baseGrad.addColorStop(0, 'rgba(255, 255, 255, 0)')
      baseGrad.addColorStop(0.2, `rgba(255, 255, 255, ${0.12 + smoothAmp * 0.2})`)
      baseGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.24 + smoothAmp * 0.36})`)
      baseGrad.addColorStop(0.8, `rgba(255, 255, 255, ${0.12 + smoothAmp * 0.2})`)
      baseGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.strokeStyle = baseGrad
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, midY)
      ctx.lineTo(w, midY)
      ctx.stroke()
      ctx.restore()

      // Draw harmonic acoustic glow ribbons emerging from the flatline
      const step = 4
      for (const rb of ribbons) {
        ctx.save()
        ctx.strokeStyle = rb.color
        ctx.lineWidth = rb.width
        ctx.shadowColor = rb.glow
        ctx.shadowBlur = rb.blur * (0.35 + smoothAmp * 1.15)
        ctx.beginPath()

        for (let x = 0; x <= w; x += step) {
          const nx = x / w // 0..1
          // Hanning-like taper so ends cleanly flatline into darkness
          const envelope = Math.pow(Math.sin(nx * Math.PI), 1.6)
          const wave =
            Math.sin(nx * 14 * rb.freq + phase * rb.speed) * 0.65 +
            Math.sin(nx * 27 * rb.freq - phase * rb.speed * 1.4) * 0.35
          const y = midY + wave * maxWaveH * smoothAmp * rb.ampScale * envelope
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.restore()
      }
    }

    animId = requestAnimationFrame(render)

    return () => {
      active = false
      cancelAnimationFrame(animId)
      ro.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [micLevelRef, ttsLevelRef])

  return (
    <div className="voice-wave-wrap" aria-hidden="true">
      <canvas ref={canvasRef} className="voice-wave-canvas" />
    </div>
  )
}
