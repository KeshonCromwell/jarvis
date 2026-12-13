import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowUp,
  Brain,
  CheckCircle2,
  CloudSun,
  Compass,
  Globe,
  Map as MapIcon,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react'
import HolographicMapHud from '../components/HolographicMapHud'
import type { HudSpatialMode } from '../components/HolographicMapHud'
import IntelligenceCore from '../components/IntelligenceCore'
import type { CoreActivityMode } from '../components/IntelligenceCore'
import VoiceWaveform from '../components/VoiceWaveform'
import type { VoiceWaveState } from '../components/VoiceWaveform'
import { useJarvis } from '../store/useJarvis'
import { runJarvisCommand } from '../utils/assistantEngine'
import { getBillRemainingForMonth, getCurrentMonthKey } from '../utils/bills'
import { rankJarvisVoice, speakWithJarvisEngine } from '../utils/jarvisSpeech'
import type { SpeechHandle } from '../utils/jarvisSpeech'
import { computeJarvisTelemetry } from '../utils/jarvisTelemetry'
import {
  computeNavigationRoute,
  fetchWeatherForCoords,
  geocodeLocation,
  type GeoPlace,
  type RouteResult,
  type WeatherTelemetry,
} from '../utils/liveIntel'
import { getTodayIso } from '../utils/taskDates'

interface NeuralMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
  actions?: string[]
  provider?: string
}

interface SpeechRecLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

const DEFAULT_PLACE: GeoPlace = {
  name: 'Seattle',
  displayName: 'Seattle, Washington, United States',
  lat: 47.6062,
  lon: -122.3321,
}

function formatTimeNow(): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date())
}

export default function AssistantPage() {
  const {
    state,
    setActiveSection,
    addPriority,
    togglePriority,
    addNote,
    addEquipment,
    setWorkoutsSplit,
    addTransaction,
    addResponsibility,
    addBill,
    logBillPayment,
    addProject,
    addAiMemory,
    deleteAiMemory,
  } = useJarvis()

  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<NeuralMessage[]>([])
  const [isThinking, setIsThinking] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [handsFreeLoop, setHandsFreeLoop] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [memoryDraft, setMemoryDraft] = useState('')
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('')
  const [micNote, setMicNote] = useState<string | null>(null)

  const [spatialMode, setSpatialMode] = useState<HudSpatialMode>('core')
  const [focusPlace, setFocusPlace] = useState<GeoPlace>(DEFAULT_PLACE)
  const [route, setRoute] = useState<RouteResult | null>(null)
  const [weather, setWeather] = useState<WeatherTelemetry | null>(null)
  const [hudClock, setHudClock] = useState(() =>
    new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date())
  )
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>('NEURAL CORE')

  const chamberRef = useRef<HTMLElement>(null)
  const voiceAmpRef = useRef<number>(0)
  const micLevelRef = useRef<number>(0)
  const ttsLevelRef = useRef<number>(0)
  const speechHandleRef = useRef<SpeechHandle | null>(null)
  const streamEndRef = useRef<HTMLDivElement>(null)
  const msgSeqRef = useRef(1)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const micRafRef = useRef<number>(0)
  const recognitionRef = useRef<SpeechRecLike | null>(null)
  const silenceSubmitTimerRef = useRef<number | null>(null)
  const transcriptBufferRef = useRef<string>('')
  const handsFreeRef = useRef(handsFreeLoop)
  useEffect(() => {
    handsFreeRef.current = handsFreeLoop
  }, [handsFreeLoop])

  // Live HUD second clock
  useEffect(() => {
    const id = window.setInterval(() => {
      setHudClock(
        new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date())
      )
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  // Bootstrap live weather immediately (default sector, upgraded silently if browser GPS resolves)
  useEffect(() => {
    let active = true
    const loadInitialWeather = async (lat: number, lon: number, label: string) => {
      const wx = await fetchWeatherForCoords(lat, lon, label, true)
      if (active && wx) setWeather(wx)
    }

    void loadInitialWeather(DEFAULT_PLACE.lat, DEFAULT_PLACE.lon, DEFAULT_PLACE.displayName)

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!active) return
          const coordsPlace: GeoPlace = {
            name: 'Local Sector',
            displayName: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          }
          setFocusPlace(coordsPlace)
          void loadInitialWeather(pos.coords.latitude, pos.coords.longitude, 'Local Sector')
        },
        () => {},
        { timeout: 4000, maximumAge: 600000 }
      )
    }

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isThinking])

  const stopMicResources = useCallback(() => {
    if (silenceSubmitTimerRef.current !== null) {
      window.clearTimeout(silenceSubmitTimerRef.current)
      silenceSubmitTimerRef.current = null
    }
    cancelAnimationFrame(micRafRef.current)
    micLevelRef.current = 0
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop())
      micStreamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Ignore
      }
      recognitionRef.current = null
    }
    setIsListening(false)
  }, [])

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices()
      if (list.length === 0) return
      const sorted = [...list]
        .filter((v) => v.lang.toLowerCase().startsWith('en'))
        .sort((a, b) => rankJarvisVoice(b) - rankJarvisVoice(a))
      setVoices(sorted.length > 0 ? sorted : list)
      setSelectedVoiceURI((prev) => prev || (sorted[0]?.voiceURI ?? list[0]?.voiceURI ?? ''))
    }
    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
    }
  }, [])

  useEffect(() => {
    return () => {
      stopMicResources()
      speechHandleRef.current?.stop()
    }
  }, [stopMicResources])

  const handleLedIntensity = useCallback((amp: number) => {
    voiceAmpRef.current = amp
    if (chamberRef.current) {
      chamberRef.current.style.setProperty('--led-intensity', amp.toFixed(3))
    }
  }, [])

  const startMicRef = useRef<() => void>(() => {})

  const speakResponse = useCallback(
    (text: string) => {
      speechHandleRef.current?.stop()
      speechHandleRef.current = speakWithJarvisEngine({
        text,
        settings: state.settings,
        voiceEnabled,
        selectedVoiceURI,
        voices,
        onAmp: (amp) => {
          ttsLevelRef.current = amp
        },
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          ttsLevelRef.current = 0
          setIsSpeaking(false)
          if (handsFreeRef.current) {
            window.setTimeout(() => {
              if (handsFreeRef.current) startMicRef.current()
            }, 250)
          }
        },
      })
    },
    [selectedVoiceURI, state.settings, voiceEnabled, voices]
  )

  const transmitPrompt = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim()
      if (!trimmed || isThinking) return

      speechHandleRef.current?.stop()
      setIsSpeaking(false)

      const nextId = msgSeqRef.current++
      const userMsg: NeuralMessage = {
        id: `u-${nextId}`,
        role: 'user',
        text: trimmed,
        timestamp: formatTimeNow(),
      }

      const historySnapshot = [...messages, userMsg].map((m) => ({
        role: m.role,
        text: m.text,
      }))

      setMessages((prev) => [...prev, userMsg])
      setInput('')
      transcriptBufferRef.current = ''
      setIsThinking(true)
      setMicNote(null)

      void runJarvisCommand({
        prompt: trimmed,
        history: historySnapshot,
        state,
        hud: {
          spatialMode,
          focusPlace,
          weather,
          route,
        },
        actions: {
          setActiveSection,
          addPriority,
          togglePriority,
          addNote,
          addEquipment,
          setWorkoutsSplit,
          addTransaction,
          addResponsibility,
          addBill,
          logBillPayment,
          addProject,
          addAiMemory,
        },
      }).then((result) => {
        if (result.hudEffect) {
          if (result.hudEffect.spatialMode) setSpatialMode(result.hudEffect.spatialMode)
          if (result.hudEffect.focusPlace) setFocusPlace(result.hudEffect.focusPlace)
          if (result.hudEffect.route !== undefined) setRoute(result.hudEffect.route)
          if (result.hudEffect.weather !== undefined) setWeather(result.hudEffect.weather)
        }
        setActiveEngineLabel(result.providerLabel.toUpperCase())

        const aiId = msgSeqRef.current++
        const aiMsg: NeuralMessage = {
          id: `a-${aiId}`,
          role: 'assistant',
          text: result.reply,
          timestamp: formatTimeNow(),
          actions: result.executedActions,
          provider: result.providerLabel,
        }
        setMessages((prev) => [...prev, aiMsg])
        setIsThinking(false)
        speakResponse(result.reply)
      })
    },
    [
      addAiMemory,
      addBill,
      addEquipment,
      addNote,
      addPriority,
      addProject,
      addResponsibility,
      addTransaction,
      focusPlace,
      isThinking,
      logBillPayment,
      messages,
      route,
      setActiveSection,
      setWorkoutsSplit,
      spatialMode,
      speakResponse,
      state,
      togglePriority,
      weather,
    ]
  )

  const toggleMicListening = useCallback(async () => {
    if (isListening) {
      stopMicResources()
      return
    }

    speechHandleRef.current?.stop()
    setIsSpeaking(false)
    setMicNote(null)
    transcriptBufferRef.current = ''

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      micStreamRef.current = stream
      const ctx = new AudioContext()
      audioCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      setIsListening(true)

      let smoothedMic = 0
      const sampleMic = () => {
        if (!micStreamRef.current) return
        analyser.getByteTimeDomainData(data)
        let sumSq = 0
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128
          sumSq += norm * norm
        }
        const rms = Math.sqrt(sumSq / data.length)
        const rawLevel = Math.min(0.88, Math.pow(rms * 3.1, 0.85))
        const rate = rawLevel > smoothedMic ? 0.14 : 0.05
        smoothedMic += (rawLevel - smoothedMic) * rate
        micLevelRef.current = smoothedMic
        micRafRef.current = requestAnimationFrame(sampleMic)
      }
      micRafRef.current = requestAnimationFrame(sampleMic)

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike
        webkitSpeechRecognition?: new () => SpeechRecLike
      }
      const RecClass = win.SpeechRecognition || win.webkitSpeechRecognition
      if (RecClass) {
        const rec = new RecClass()
        rec.continuous = true
        rec.interimResults = true
        rec.lang = 'en-US'
        rec.onresult = (ev) => {
          let transcript = ''
          for (let i = 0; i < ev.results.length; i++) {
            transcript += ev.results[i][0]?.transcript ?? ''
          }
          const clean = transcript.trim()
          transcriptBufferRef.current = clean
          setInput(transcript)

          if (silenceSubmitTimerRef.current !== null) {
            window.clearTimeout(silenceSubmitTimerRef.current)
          }
          if (clean.length >= 2) {
            // Auto-send smoothly 1.15s after the user finishes speaking
            silenceSubmitTimerRef.current = window.setTimeout(() => {
              const spoken = transcriptBufferRef.current.trim()
              if (spoken) {
                stopMicResources()
                transmitPrompt(spoken)
              }
            }, 1150)
          }
        }
        rec.onerror = () => {
          stopMicResources()
        }
        rec.onend = () => {
          if (transcriptBufferRef.current.trim() && isListening) {
            const spoken = transcriptBufferRef.current.trim()
            stopMicResources()
            transmitPrompt(spoken)
          } else {
            stopMicResources()
          }
        }
        recognitionRef.current = rec
        rec.start()
      }
    } catch {
      setMicNote('Microphone unavailable — type below or grant mic permission for live voice.')
      stopMicResources()
    }
  }, [isListening, stopMicResources, transmitPrompt])

  useEffect(() => {
    startMicRef.current = () => {
      if (!isListening) void toggleMicListening()
    }
  }, [isListening, toggleMicListening])

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isListening) stopMicResources()
    transmitPrompt(input)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (isListening) stopMicResources()
      transmitPrompt(input)
    }
  }

  async function handleMapSearchLocation(query: string) {
    const place = await geocodeLocation(query)
    if (!place) return
    setFocusPlace(place)
    setRoute(null)
    const wx = await fetchWeatherForCoords(place.lat, place.lon, place.displayName, true)
    if (wx) setWeather(wx)
  }

  async function handleMapNavigateRoute(fromQuery: string, toQuery: string) {
    const [orig, dest] = await Promise.all([geocodeLocation(fromQuery), geocodeLocation(toQuery)])
    if (!orig || !dest) return
    const nextRoute = await computeNavigationRoute(orig, dest)
    setRoute(nextRoute)
    setFocusPlace(dest)
    const wx = await fetchWeatherForCoords(dest.lat, dest.lon, dest.displayName, true)
    if (wx) setWeather(wx)
  }

  function handleLocateUserOnMap() {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextPlace: GeoPlace = {
          name: 'My Position',
          displayName: `GPS Lock (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        }
        setFocusPlace(nextPlace)
        setRoute(null)
        const wx = await fetchWeatherForCoords(pos.coords.latitude, pos.coords.longitude, 'My Position', true)
        if (wx) setWeather(wx)
      },
      () => {}
    )
  }

  const telemetry = useMemo(() => computeJarvisTelemetry(state), [state])
  const monthKey = getCurrentMonthKey()
  const unpaidTotal = useMemo(
    () => state.bills.reduce((s, b) => s + getBillRemainingForMonth(b, monthKey), 0),
    [state.bills, monthKey]
  )
  const totalCash = useMemo(() => state.accounts.reduce((s, a) => s + a.balance, 0), [state.accounts])
  const todayIso = getTodayIso()
  const todayOpenBig3 = useMemo(
    () =>
      state.priorities.filter(
        (p) => !p.completed && p.scope === 'daily' && p.isMajor && (!p.dateIso || p.dateIso === todayIso)
      ),
    [state.priorities, todayIso]
  )

  const waveState: VoiceWaveState = isSpeaking
    ? 'speaking'
    : isListening
      ? 'listening'
      : isThinking
        ? 'thinking'
        : input.trim().length > 0
          ? 'typing'
          : 'idle'

  const coreMode: CoreActivityMode = waveState
  const hasConversation = messages.length > 0
  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant') ?? null
  const isMapView = spatialMode === 'map' || spatialMode === 'globe'

  const quickCommands = [
    { label: 'Brief me', prompt: 'Brief me' },
    { label: 'Tactical Map', prompt: `Open map of ${focusPlace.name}` },
    { label: '3D Globe', prompt: 'Open 3D globe' },
    { label: 'Bills & Cash', prompt: 'What bills do I owe?' },
    { label: 'Local Weather', prompt: `What's the weather in ${focusPlace.name}?` },
  ]

  return (
    <section
      ref={chamberRef}
      className={`assistant-chamber ${isMapView ? 'hud-map-active' : 'hud-core-active'}`}
      data-wave-state={waveState}
      aria-label="JARVIS Neural Interface"
    >
      {/* Ambient Edge LED Glow Overlay */}
      <div className="chamber-led-ambient" aria-hidden="true" />

      {/* Stark Futuristic HUD Corner Reticles */}
      <div className="hud-corner hud-tl" aria-hidden="true" />
      <div className="hud-corner hud-tr" aria-hidden="true" />
      <div className="hud-corner hud-bl" aria-hidden="true" />
      <div className="hud-corner hud-br" aria-hidden="true" />

      {/* Full-bleed Living 3D Neural Core (Core Mode) */}
      {!isMapView && (
        <div className="assistant-core-backdrop" aria-hidden="true">
          <IntelligenceCore
            mode={coreMode}
            elevated={hasConversation}
            voiceAmpRef={voiceAmpRef}
            className="assistant-core-canvas"
          />
          <div className={`hud-orbital-reticle ${coreMode}`} />
        </div>
      )}

      {/* Top Spatial HUD Header & Mode Switcher */}
      <header className="assistant-hud-top">
        <div className="assistant-hud-identity">
          <span className={`assistant-pulse-dot ${coreMode}`} />
          <span className="assistant-hud-code">J.A.R.V.I.S.</span>
          <span className="assistant-led-bus">{activeEngineLabel}</span>

          <div className="hud-mode-switch" role="tablist" aria-label="Spatial HUD mode">
            <button
              type="button"
              role="tab"
              aria-selected={spatialMode === 'core'}
              className={`hud-mode-btn ${spatialMode === 'core' ? 'active' : ''}`}
              onClick={() => setSpatialMode('core')}
            >
              <Compass size={11} />
              Core
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={spatialMode === 'map'}
              className={`hud-mode-btn ${spatialMode === 'map' ? 'active' : ''}`}
              onClick={() => setSpatialMode('map')}
            >
              <MapIcon size={11} />
              Map
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={spatialMode === 'globe'}
              className={`hud-mode-btn ${spatialMode === 'globe' ? 'active' : ''}`}
              onClick={() => setSpatialMode('globe')}
            >
              <Globe size={11} />
              3D Globe
            </button>
          </div>
        </div>

        <div className="assistant-hud-controls">
          <button
            type="button"
            className={`assistant-clear-btn ${memoryOpen ? 'active' : ''}`}
            onClick={() => setMemoryOpen((v) => !v)}
            title="View & teach persistent AI memory"
          >
            <Brain size={12} />
            Memory ({(state.aiMemories ?? []).length})
          </button>

          <button
            type="button"
            className="assistant-clear-btn"
            onClick={() => setActiveSection('settings')}
            title="Configure free AI brain (Gemini/Groq) & Voice"
          >
            <SlidersHorizontal size={12} />
            AI &amp; Voice
          </button>

          <button
            type="button"
            className="assistant-clear-btn"
            onClick={() => transmitPrompt('Brief me')}
            title="Run live executive briefing"
          >
            <Zap size={12} />
            Brief
          </button>

          <button
            type="button"
            className={`assistant-clear-btn ${handsFreeLoop ? 'active' : ''}`}
            onClick={() => {
              const next = !handsFreeLoop
              setHandsFreeLoop(next)
              if (next && !isListening) void toggleMicListening()
              if (!next && isListening) stopMicResources()
            }}
            title="Hands-free continuous conversation loop"
          >
            <Radio size={12} />
            Auto-Voice
          </button>

          {voiceEnabled && voices.length > 0 && (state.settings.voiceProvider ?? 'browser') === 'browser' && (
            <select
              className="assistant-voice-select"
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              aria-label="Select voice"
              title="Browser speech voice"
            >
              {voices.slice(0, 12).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name.replace(/Microsoft\s+|\s+-\s+English.*$/g, '')} ({v.lang})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className={`assistant-clear-btn ${voiceEnabled ? 'active' : ''}`}
            onClick={() => {
              if (voiceEnabled) {
                speechHandleRef.current?.stop()
                setIsSpeaking(false)
              }
              setVoiceEnabled((v) => !v)
            }}
            title={voiceEnabled ? 'Mute voice' : 'Enable voice'}
            aria-label={voiceEnabled ? 'Mute voice' : 'Enable voice'}
          >
            {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
          </button>

          {hasConversation && (
            <button
              type="button"
              className="assistant-clear-btn"
              onClick={() => {
                speechHandleRef.current?.stop()
                setIsSpeaking(false)
                setMessages([])
              }}
              title="Clear thread"
            >
              <RotateCcw size={12} />
              Clear
            </button>
          )}
        </div>
      </header>

      {memoryOpen && (
        <div className="hud-memory-drawer" role="dialog" aria-label="JARVIS Persistent Memory">
          <div className="hud-memory-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Brain size={14} style={{ color: '#67e8f9' }} />
              <span>NEURAL LONG-TERM MEMORY ({(state.aiMemories ?? []).length})</span>
            </div>
            <button
              type="button"
              className="assistant-clear-btn"
              onClick={() => setMemoryOpen(false)}
              aria-label="Close memory panel"
            >
              <X size={12} />
            </button>
          </div>
          <form
            className="hud-memory-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!memoryDraft.trim()) return
              addAiMemory(memoryDraft.trim(), 'fact', 'Taught directly')
              setMemoryDraft('')
            }}
          >
            <input
              value={memoryDraft}
              onChange={(e) => setMemoryDraft(e.target.value)}
              placeholder="Teach JARVIS a permanent fact or preference..."
              aria-label="Teach JARVIS a new memory"
            />
            <button type="submit" className="holo-map-btn primary">
              Learn
            </button>
          </form>
          <div className="hud-memory-list">
            {(state.aiMemories ?? []).length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                No memories stored yet. Say &ldquo;Remember that...&rdquo; or ask JARVIS to research a topic and it automatically saves insights here.
              </div>
            ) : (
              (state.aiMemories ?? []).map((m) => (
                <div key={m.id} className="hud-memory-item">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '12px', color: '#e2e8f0' }}>{m.fact}</div>
                    <div style={{ fontSize: '10px', color: '#7dd3fc', marginTop: '2px' }}>
                      {m.category.toUpperCase()} · {m.learnedAt}
                      {m.source ? ` · ${m.source}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="assistant-clear-btn"
                    onClick={() => deleteAiMemory(m.id)}
                    aria-label="Delete memory"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Center Stage: Interactive Map/Globe OR Futuristic Telemetry Wings + Conversation */}
      <div className={`assistant-stage-body ${hasConversation ? 'has-chat' : 'empty'}`}>
        {isMapView ? (
          <div className="hud-map-stage">
            <HolographicMapHud
              spatialMode={spatialMode === 'globe' ? 'globe' : 'map'}
              onSwitchMode={(m) => setSpatialMode(m)}
              focusPlace={focusPlace}
              route={route}
              weather={weather}
              onSearchLocation={(q) => void handleMapSearchLocation(q)}
              onNavigateRoute={(a, b) => void handleMapNavigateRoute(a, b)}
              onLocateUser={handleLocateUserOnMap}
              onFocusCoordinates={async (lat, lon) => {
                const pinned: GeoPlace = {
                  name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
                  displayName: `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
                  lat,
                  lon,
                }
                setFocusPlace(pinned)
                const wx = await fetchWeatherForCoords(lat, lon, pinned.name, true)
                if (wx) setWeather(wx)
              }}
            />

            {lastAssistantMsg && (
              <div className="hud-map-reply-toast">
                <span className="hud-toast-tag">J.A.R.V.I.S.</span>
                <span className="hud-toast-text">{lastAssistantMsg.text}</span>
              </div>
            )}
          </div>
        ) : !hasConversation ? (
          <div className="assistant-empty-hero hud-hero-grid">
            {/* Left Futuristic Telemetry Wing */}
            <aside className="hud-wing hud-wing-left">
              <div className="hud-card">
                <div className="hud-card-label">LOCAL CHRONOMETRY</div>
                <div className="hud-clock-readout tabular">{hudClock}</div>
                <div className="hud-card-sub">
                  {new Intl.DateTimeFormat('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  }).format(new Date())}
                </div>
              </div>

              <div className="hud-card">
                <div className="hud-card-label">
                  <CloudSun size={11} />
                  <span>ATMOSPHERIC TELEMETRY</span>
                </div>
                {weather ? (
                  <>
                    <div className="hud-wx-temp tabular">{weather.temperatureF}°F</div>
                    <div className="hud-card-sub">
                      {weather.condition} · Wind {weather.windMph} mph · {weather.precipChance}% rain
                    </div>
                    <div className="hud-card-meta">{weather.locationLabel}</div>
                    {weather.tideHint && <div className="hud-card-meta">Swell: {weather.tideHint}</div>}
                  </>
                ) : (
                  <div className="hud-card-sub">Scanning local atmospheric sensors...</div>
                )}
              </div>
            </aside>

            <div className="assistant-hero-spacer" />

            {/* Right OS Vitals Wing */}
            <aside className="hud-wing hud-wing-right">
              <div className="hud-card">
                <div className="hud-card-label">
                  <Activity size={11} />
                  <span>OS VITALS</span>
                </div>
                <div className="hud-score-row">
                  <span className="hud-wx-temp tabular">{telemetry.overallScore}</span>
                  <span className="hud-grade-pill">{telemetry.overallGrade}</span>
                </div>
                <div className="hud-card-sub">
                  {todayOpenBig3.length} Big 3 focus{todayOpenBig3.length === 1 ? '' : 'es'} open today
                </div>
              </div>

              <div className="hud-card">
                <div className="hud-card-label">
                  <Wallet size={11} />
                  <span>FINANCIAL PULSE</span>
                </div>
                <div className="hud-stat-val tabular">${totalCash.toLocaleString()}</div>
                <div className="hud-card-sub">
                  {unpaidTotal > 0 ? `$${unpaidTotal.toLocaleString()} due this month` : 'Monthly bills clear'}
                </div>
              </div>
            </aside>

            {/* Bottom-center Quick Holo Starter Chips */}
            <div className="assistant-starter-row hud-quick-row">
              {quickCommands.map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  className="assistant-starter-chip"
                  onClick={() => transmitPrompt(cmd.prompt)}
                >
                  <Sparkles size={11} />
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="assistant-thread-scroll">
            <div className="assistant-thread-inner">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`assistant-msg ${msg.role === 'user' ? 'user' : 'ai'}`}
                >
                  <div className="assistant-msg-meta">
                    <span>{msg.role === 'user' ? 'YOU' : 'J.A.R.V.I.S.'}</span>
                    {msg.provider && (
                      <>
                        <span>·</span>
                        <span>{msg.provider}</span>
                      </>
                    )}
                    <span>·</span>
                    <span className="tabular">{msg.timestamp}</span>
                  </div>
                  <div className="assistant-msg-bubble">
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="assistant-action-chips">
                        {msg.actions.map((act, idx) => (
                          <span key={idx} className="badge-delta positive">
                            <CheckCircle2 size={11} />
                            {act}
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.text.split('\n').map((line, i) => (
                      <p key={i}>{line || '\u00A0'}</p>
                    ))}
                  </div>
                </div>
              ))}

              {isThinking && (
                <div className="assistant-msg ai">
                  <div className="assistant-msg-meta">
                    <span>J.A.R.V.I.S.</span>
                  </div>
                  <div className="assistant-thinking-pill">
                    <span className="assistant-thinking-dots">
                      <span />
                      <span />
                      <span />
                    </span>
                    <span>Processing live telemetry...</span>
                  </div>
                </div>
              )}

              <div ref={streamEndRef} />
            </div>
          </div>
        )}
      </div>

      {/* Live Oscilloscope Ribbon */}
      <VoiceWaveform
        state={waveState}
        micLevelRef={micLevelRef}
        ttsLevelRef={ttsLevelRef}
        onLedIntensity={handleLedIntensity}
      />

      {micNote && <div className="assistant-mic-note">{micNote}</div>}

      {/* Floating Command Dock */}
      <div className="assistant-dock-wrap">
        <form
          className={`assistant-command-dock ${
            coreMode === 'typing' || coreMode === 'thinking' || coreMode === 'listening'
              ? 'active'
              : ''
          }`}
          onSubmit={handleFormSubmit}
        >
          <button
            type="button"
            className={`assistant-mic-btn ${isListening ? 'listening' : ''}`}
            onClick={() => void toggleMicListening()}
            title={isListening ? 'Stop voice capture' : 'Speak (auto-sends when you pause)'}
            aria-label={isListening ? 'Stop voice capture' : 'Speak into microphone'}
          >
            {isListening ? <Mic size={16} /> : <MicOff size={15} />}
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? 'Listening — speak naturally (auto-sends on pause)...'
                : 'Ask anything, "open map of Seattle", "route to Portland", "brief me"...'
            }
            aria-label="Message J.A.R.V.I.S."
          />

          <button
            type="submit"
            className="assistant-send-btn"
            disabled={!input.trim() || isThinking}
            aria-label="Send message"
          >
            <ArrowUp size={16} strokeWidth={2.2} />
          </button>
        </form>
      </div>
    </section>
  )
}
