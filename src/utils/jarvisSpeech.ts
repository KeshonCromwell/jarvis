import type { JarvisSettings } from '../types/jarvis'

export const ELEVENLABS_JARVIS_PRESETS = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', label: 'George — Warm British Butler (Recommended)' },
  { id: 'onwK4e9ZLuTAKqWW03F9', label: 'Daniel — Crisp British Intelligence' },
  { id: 'nPczCjzI2devNBz1zQrb', label: 'Brian — Deep Calm Authority' },
  { id: 'custom', label: 'Custom Voice ID...' },
] as const

export const OPENAI_TTS_VOICES = [
  { id: 'onyx', label: 'Onyx — Deep Cinematic' },
  { id: 'fable', label: 'Fable — British Expressive' },
  { id: 'echo', label: 'Echo — Crisp Balanced' },
] as const

export function rankJarvisVoice(voice: SpeechSynthesisVoice): number {
  const n = voice.name.toLowerCase()
  const lang = voice.lang.toLowerCase()
  let score = 0
  if (lang === 'en-gb') score += 60
  else if (lang.startsWith('en')) score += 10
  else return -100

  if (n.includes('ryan') && n.includes('natural')) score += 130
  if (n.includes('ryan') && n.includes('online')) score += 115
  if (n.includes('thomas') && n.includes('natural')) score += 115
  if (n.includes('thomas') && n.includes('online')) score += 100
  if (n.includes('google uk english male')) score += 88
  if (n.includes('daniel')) score += 82
  if (n.includes('george')) score += 78
  if (n.includes('arthur') || n.includes('oliver') || n.includes('alfie')) score += 72
  if (n.includes('natural')) score += 25
  if (/(female|hazel|libby|sonia|maisie|kate|serena|zira|susan|heera)/i.test(n)) score -= 55
  return score
}

export function toSpokenText(rawText: string, settings: JarvisSettings): string {
  let out = rawText
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[•·|*_`#]/g, ' ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()

  const opName = settings.operatorName?.trim()
  const phonetic = settings.phoneticOperatorName?.trim()
  if (opName && phonetic) {
    const escaped = opName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), phonetic)
  }

  out = out.replace(/\bkeshon\b/gi, 'Keyshawn')
  return out
}

export interface SpeechHandle {
  stop: () => void
}

export function speakWithJarvisEngine(opts: {
  text: string
  settings: JarvisSettings
  voiceEnabled: boolean
  selectedVoiceURI?: string
  voices?: SpeechSynthesisVoice[]
  onAmp?: (amp: number) => void
  onStart?: () => void
  onEnd?: () => void
}): SpeechHandle {
  const { text, settings, voiceEnabled, selectedVoiceURI, voices = [], onAmp, onStart, onEnd } = opts
  const spoken = toSpokenText(text, settings)
  const fallbackMs = Math.min(18000, Math.max(2200, spoken.length * 64))

  let cancelled = false
  let activeAudio: HTMLAudioElement | null = null
  let activeCtx: AudioContext | null = null
  let activeUrl: string | null = null
  let rafId = 0
  let safetyTimer = 0
  let synthPulseRaf = 0

  const cleanup = () => {
    cancelled = true
    cancelAnimationFrame(rafId)
    cancelAnimationFrame(synthPulseRaf)
    window.clearTimeout(safetyTimer)
    onAmp?.(0)
    if (activeAudio) {
      activeAudio.pause()
      activeAudio.src = ''
      activeAudio = null
    }
    if (activeUrl) {
      URL.revokeObjectURL(activeUrl)
      activeUrl = null
    }
    if (activeCtx) {
      activeCtx.close().catch(() => {})
      activeCtx = null
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  onStart?.()

  const finishOnce = () => {
    if (cancelled) return
    cancelled = true
    cancelAnimationFrame(rafId)
    cancelAnimationFrame(synthPulseRaf)
    window.clearTimeout(safetyTimer)
    onAmp?.(0)
    if (activeUrl) {
      URL.revokeObjectURL(activeUrl)
      activeUrl = null
    }
    if (activeCtx) {
      activeCtx.close().catch(() => {})
      activeCtx = null
    }
    onEnd?.()
  }

  function speakBrowserFallback() {
    if (cancelled) return
    if (voiceEnabled && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
        const utter = new SpeechSynthesisUtterance(spoken)
        utter.rate = 0.99
        utter.pitch = 0.86
        utter.volume = 0.98

        const available = voices.length > 0 ? voices : window.speechSynthesis.getVoices()
        const chosen =
          (selectedVoiceURI
            ? available.find((v) => v.voiceURI === selectedVoiceURI)
            : undefined) ??
          [...available].sort((a, b) => rankJarvisVoice(b) - rankJarvisVoice(a))[0]
        if (chosen) utter.voice = chosen

        // Drive live waveform & orb amplitude smoothly even during native speechSynthesis
        let boundaryEnergy = 0.45
        const pumpSynth = () => {
          if (cancelled) return
          const t = performance.now() * 0.008
          const organic = 0.28 + Math.abs(Math.sin(t) * Math.cos(t * 0.63)) * 0.44
          boundaryEnergy += (organic - boundaryEnergy) * 0.22
          onAmp?.(Math.min(0.86, boundaryEnergy))
          synthPulseRaf = requestAnimationFrame(pumpSynth)
        }
        utter.onboundary = () => {
          boundaryEnergy = Math.min(0.88, boundaryEnergy + 0.28)
        }
        utter.onstart = () => {
          synthPulseRaf = requestAnimationFrame(pumpSynth)
        }
        utter.onend = finishOnce
        utter.onerror = finishOnce
        window.speechSynthesis.speak(utter)
        synthPulseRaf = requestAnimationFrame(pumpSynth)
        safetyTimer = window.setTimeout(finishOnce, fallbackMs + 4500)
        return
      } catch {
        // Silent timer fallback below
      }
    }
    safetyTimer = window.setTimeout(finishOnce, fallbackMs)
  }

  async function playAudioBlob(blob: Blob) {
    if (cancelled) return
    const url = URL.createObjectURL(blob)
    activeUrl = url
    const audio = new Audio(url)
    activeAudio = audio

    try {
      const ctx = new AudioContext()
      activeCtx = ctx
      const source = ctx.createMediaElementSource(audio)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      analyser.connect(ctx.destination)
      const data = new Uint8Array(analyser.frequencyBinCount)

      let smoothLevel = 0
      const pump = () => {
        if (cancelled || audio.paused || audio.ended) return
        analyser.getByteTimeDomainData(data)
        let sumSq = 0
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128
          sumSq += norm * norm
        }
        const rms = Math.sqrt(sumSq / data.length)
        const raw = Math.min(0.92, Math.pow(rms * 3.2, 0.85))
        smoothLevel += (raw - smoothLevel) * (raw > smoothLevel ? 0.14 : 0.05)
        onAmp?.(smoothLevel)
        rafId = requestAnimationFrame(pump)
      }

      audio.onplay = () => {
        rafId = requestAnimationFrame(pump)
      }
      audio.onended = finishOnce
      audio.onerror = finishOnce
      await audio.play()
    } catch {
      speakBrowserFallback()
    }
  }

  if (
    voiceEnabled &&
    settings.voiceProvider === 'elevenlabs' &&
    settings.elevenLabsApiKey?.trim()
  ) {
    const voiceId = settings.elevenLabsVoiceId?.trim() || ELEVENLABS_JARVIS_PRESETS[0].id
    fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': settings.elevenLabsApiKey.trim(),
      },
      body: JSON.stringify({
        text: spoken,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.72, similarity_boost: 0.86, style: 0.18 },
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.blob()
      })
      .then((blob) => playAudioBlob(blob))
      .catch(() => speakBrowserFallback())

    return { stop: cleanup }
  }

  if (
    voiceEnabled &&
    settings.voiceProvider === 'openai-tts' &&
    settings.openaiApiKey?.trim()
  ) {
    const voice = settings.openaiTtsVoice?.trim() || 'onyx'
    fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.openaiApiKey.trim()}`,
      },
      body: JSON.stringify({
        model: 'tts-1',
        voice,
        input: spoken,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.blob()
      })
      .then((blob) => playAudioBlob(blob))
      .catch(() => speakBrowserFallback())

    return { stop: cleanup }
  }

  if (voiceEnabled && settings.voiceProvider === 'local-tts' && settings.localTtsEndpoint?.trim()) {
    fetch(settings.localTtsEndpoint.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: spoken }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.blob()
      })
      .then((blob) => playAudioBlob(blob))
      .catch(() => speakBrowserFallback())

    return { stop: cleanup }
  }

  speakBrowserFallback()
  return { stop: cleanup }
}
