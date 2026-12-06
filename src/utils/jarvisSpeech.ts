import type { JarvisSettings } from '../types/jarvis'

export function rankJarvisVoice(voice: SpeechSynthesisVoice): number {
  const n = voice.name.toLowerCase()
  const lang = voice.lang.toLowerCase()
  let score = 0
  if (lang === 'en-gb') score += 50
  else if (lang.startsWith('en')) score += 10
  else return -100

  if (n.includes('ryan') && n.includes('online')) score += 100
  if (n.includes('thomas') && n.includes('online')) score += 90
  if (n.includes('google uk english male')) score += 85
  if (n.includes('george')) score += 75
  if (n.includes('daniel')) score += 70
  if (n.includes('arthur') || n.includes('oliver') || n.includes('alfie')) score += 65
  if (n.includes('natural')) score += 20
  if (/(female|hazel|libby|sonia|maisie|kate|serena|zira|susan)/i.test(n)) score -= 45
  return score
}

export function toSpokenText(rawText: string, settings: JarvisSettings): string {
  let out = rawText
    .replace(/[•·|]/g, ', ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()

  // Custom phonetic name override if provided in Settings
  const opName = settings.operatorName?.trim()
  const phonetic = settings.phoneticOperatorName?.trim()
  if (opName && phonetic) {
    const escaped = opName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), phonetic)
  }

  // Always pronounce "Keshon" phonetically as "Keyshawn"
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
  const fallbackMs = Math.min(12000, Math.max(2400, spoken.length * 58))

  let cancelled = false
  let activeAudio: HTMLAudioElement | null = null
  let activeCtx: AudioContext | null = null
  let activeUrl: string | null = null
  let rafId = 0
  let safetyTimer = 0

  const cleanup = () => {
    cancelled = true
    cancelAnimationFrame(rafId)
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
        utter.rate = 1.09
        utter.pitch = 0.91
        utter.volume = 0.96

        const available = voices.length > 0 ? voices : window.speechSynthesis.getVoices()
        const chosen =
          (selectedVoiceURI
            ? available.find((v) => v.voiceURI === selectedVoiceURI)
            : undefined) ??
          [...available].sort((a, b) => rankJarvisVoice(b) - rankJarvisVoice(a))[0]
        if (chosen) utter.voice = chosen

        utter.onend = finishOnce
        utter.onerror = finishOnce
        window.speechSynthesis.speak(utter)
        safetyTimer = window.setTimeout(finishOnce, fallbackMs + 4000)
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
    settings.elevenLabsApiKey?.trim() &&
    settings.elevenLabsVoiceId?.trim()
  ) {
    const voiceId = settings.elevenLabsVoiceId.trim()
    fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': settings.elevenLabsApiKey.trim(),
      },
      body: JSON.stringify({
        text: spoken,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.65, similarity_boost: 0.85 },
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
