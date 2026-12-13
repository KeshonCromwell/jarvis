import { useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, CheckCircle2 } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'
import { runJarvisCommand } from '../../utils/assistantEngine'
import { speakWithJarvisEngine } from '../../utils/jarvisSpeech'
import type { SpeechHandle } from '../../utils/jarvisSpeech'
import VoiceWaveform from '../VoiceWaveform'

export default function AssistantCoreWidget() {
  const {
    state,
    setActiveSection,
    updateSettings,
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
  } = useJarvis()

  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [lastReply, setLastReply] = useState<string>('')
  const [lastActions, setLastActions] = useState<string[]>([])
  const ttsLevelRef = useRef<number>(0)
  const speechRef = useRef<SpeechHandle | null>(null)

  async function submitText(raw: string) {
    const clean = raw.trim()
    if (!clean || busy) return
    setPrompt('')
    setBusy(true)

    const result = await runJarvisCommand({
      prompt: clean,
      history: lastReply ? [{ role: 'assistant', text: lastReply }] : [],
      state,
      actions: {
        setActiveSection,
        updateSettings,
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
    })

    setLastReply(result.reply)
    setLastActions(result.executedActions)
    setBusy(false)

    speechRef.current?.stop()
    speechRef.current = speakWithJarvisEngine({
      text: result.reply,
      settings: state.settings,
      voiceEnabled: true,
      onAmp: (amp) => {
        ttsLevelRef.current = amp
      },
      onStart: () => setSpeaking(true),
      onEnd: () => {
        ttsLevelRef.current = 0
        setSpeaking(false)
      },
    })
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    void submitText(prompt)
  }

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">J.A.R.V.I.S.</h2>
          <p className="os-panel-subtitle">Direct command interface</p>
        </div>

        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('assistant')}
          title="Open full AI Assistant"
          aria-label="Open full AI Assistant"
        >
          <ArrowUpRight size={15} />
        </button>
      </div>

      <div className="home-ai-stage">
        <VoiceWaveform
          state={speaking ? 'speaking' : busy ? 'thinking' : prompt.trim() ? 'typing' : 'idle'}
          ttsLevelRef={ttsLevelRef}
        />

        {lastReply ? (
          <div className="home-ai-reply-box">
            {lastActions.length > 0 && (
              <div className="home-ai-actions-row">
                {lastActions.map((act, i) => (
                  <span key={i} className="badge-delta positive">
                    <CheckCircle2 size={11} />
                    {act}
                  </span>
                ))}
              </div>
            )}
            <p className="home-ai-reply-text">{lastReply}</p>
          </div>
        ) : (
          <div className="home-ai-empty">
            Issue a command below or tap Morning Brief — e.g. &ldquo;add tomorrow priority Call client&rdquo; or &ldquo;spent $18 lunch&rdquo;.
          </div>
        )}

        <div className="home-ai-quick-row">
          <button
            type="button"
            className="mini-ctrl-btn"
            onClick={() => void submitText('Morning briefing')}
          >
            Morning Brief
          </button>
          <button
            type="button"
            className="mini-ctrl-btn"
            onClick={() => setActiveSection('assistant')}
          >
            Full Space ↗
          </button>
        </div>
      </div>

      <form className="home-ai-form" onSubmit={handleSubmit}>
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Command J.A.R.V.I.S..."
          aria-label="Command J.A.R.V.I.S."
        />
        <button
          type="submit"
          className="assistant-send-btn"
          style={{ width: '32px', height: '32px' }}
          disabled={!prompt.trim() || busy}
          aria-label="Run command"
        >
          <ArrowUp size={14} strokeWidth={2.2} />
        </button>
      </form>
    </article>
  )
}
