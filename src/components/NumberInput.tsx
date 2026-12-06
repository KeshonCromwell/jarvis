import { ChevronDown, ChevronUp } from 'lucide-react'
import type { CSSProperties } from 'react'

interface NumberInputProps {
  id?: string
  value: string | number
  onValueChange: (nextValue: string) => void
  min?: number
  max?: number
  step?: number | string
  stepperStep?: number
  placeholder?: string
  required?: boolean
  autoFocus?: boolean
  ariaLabel?: string
  style?: CSSProperties
  inputStyle?: CSSProperties
}

export default function NumberInput({
  id,
  value,
  onValueChange,
  min = 0,
  max,
  step = 'any',
  stepperStep = 1,
  placeholder,
  required,
  autoFocus,
  ariaLabel,
  style,
  inputStyle,
}: NumberInputProps) {
  function adjust(delta: number) {
    const current = Number(value)
    const base = Number.isNaN(current) ? 0 : current
    let next = Math.round((base + delta) * 100) / 100
    if (min !== undefined) next = Math.max(min, next)
    if (max !== undefined) next = Math.min(max, next)
    onValueChange(String(next))
  }

  return (
    <div className="os-number-wrap" style={style}>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        style={inputStyle}
      />
      <div className="os-number-steppers">
        <button
          type="button"
          className="os-stepper-btn"
          tabIndex={-1}
          onClick={() => adjust(stepperStep)}
          aria-label="Increase value"
        >
          <ChevronUp size={11} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          className="os-stepper-btn"
          tabIndex={-1}
          onClick={() => adjust(-stepperStep)}
          aria-label="Decrease value"
        >
          <ChevronDown size={11} strokeWidth={2.2} />
        </button>
      </div>
    </div>
  )
}
