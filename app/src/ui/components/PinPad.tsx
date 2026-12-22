import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'
import { IconCheck, IconDelete } from '../icons.tsx'

export interface PinPadProps {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  minLength?: number
  maxLength?: number
  /** Valide seul au dernier chiffre possible (`maxLength`), sans attendre la touche ✓. */
  autoSubmit?: boolean
  disabled?: boolean
  /** Libellé accessible du pavé. */
  label?: string
}

/** Retour haptique léger si disponible (Android ; ignoré sans erreur sur iOS). */
// eslint-disable-next-line react-refresh/only-export-components
export function haptic(pattern: number | number[] = 12) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  } catch {
    /* sans effet */
  }
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

/** Pavé numérique géant (touches ≥ 72 px), utilisable avec des gants. Le clavier physique fonctionne aussi. */
export function PinPad({ value, onChange, onSubmit, minLength = 4, maxLength = 6, autoSubmit = false, disabled, label = 'Code PIN' }: PinPadProps) {
  const state = useRef({ value, onChange, onSubmit, disabled, autoSubmit })
  useEffect(() => {
    state.current = { value, onChange, onSubmit, disabled, autoSubmit }
  })

  const press = (digit: string) => {
    if (disabled || value.length >= maxLength) return null
    haptic()
    const next = value + digit
    onChange(next)
    return autoSubmit && next.length === maxLength ? next : null
  }

  // Au doigt, le chiffre est pris dès l'appui, sans attendre que le doigt se lève : plus rapide, et aucun
  // chiffre perdu quand deux doigts se suivent de près. Souris, clavier et VoiceOver : par le clic.
  const touched = useRef(false)
  const toSubmit = useRef<string | null>(null)
  const onDigitDown = (e: PointerEvent, digit: string) => {
    if (e.pointerType === 'mouse') return
    touched.current = true
    toSubmit.current = press(digit) ?? toSubmit.current
  }
  // Validation au lever du doigt seulement : sinon l'accueil pourrait s'ouvrir sous le doigt et recevoir l'appui.
  const onDigitUp = () => {
    const code = toSubmit.current
    toSubmit.current = null
    if (code !== null) onSubmit(code)
  }
  const onDigitClick = (e: MouseEvent, digit: string) => {
    const already = touched.current && e.detail !== 0
    touched.current = false
    if (already) return // déjà pris à l'appui
    const code = press(digit)
    if (code !== null) onSubmit(code)
  }
  const erase = () => {
    if (disabled || value.length === 0) return
    haptic()
    onChange(value.slice(0, -1))
  }
  const submit = () => {
    if (disabled || value.length < minLength) return
    haptic()
    onSubmit(value)
  }

  // Clavier physique (iPad avec clavier, ordinateur) : chiffres, Retour arrière, Entrée.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = state.current
      if (s.disabled || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        if (s.value.length >= maxLength) return
        const next = s.value + e.key
        s.onChange(next)
        if (s.autoSubmit && next.length === maxLength) s.onSubmit(next)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        s.onChange(s.value.slice(0, -1))
      } else if (e.key === 'Enter' && s.value.length >= minLength) {
        e.preventDefault()
        s.onSubmit(s.value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [maxLength, minLength])

  const keyClass =
    'flex h-16 sm:h-[72px] items-center justify-center rounded-2xl text-[30px] font-medium tabular-nums select-none transition-[background-color,transform] duration-75 active:scale-[0.96] disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100'
  const digitClass = `${keyClass} touch-none border border-line-strong bg-elevated text-fg shadow-card active:bg-pressed`

  const digitKey = (d: string) => (
    <button
      key={d}
      type="button"
      className={digitClass}
      onPointerDown={(e) => onDigitDown(e, d)}
      onPointerUp={onDigitUp}
      onPointerCancel={onDigitUp}
      onClick={(e) => onDigitClick(e, d)}
      disabled={disabled}
    >
      {d}
    </button>
  )

  return (
    <div role="group" aria-label={label} className="mx-auto w-full max-w-sm">
      <div className="mb-5 flex h-6 items-center justify-center gap-3.5" aria-live="polite" aria-label={`${value.length} chiffre${value.length > 1 ? 's' : ''} saisi${value.length > 1 ? 's' : ''}`}>
        {Array.from({ length: maxLength }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`h-3.5 w-3.5 rounded-full border-2 transition-colors ${i < value.length ? 'border-accent bg-accent' : 'border-line-strong bg-transparent'}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {KEYS.map(digitKey)}
        <button
          type="button"
          className={`${keyClass} bg-transparent text-fg-muted active:bg-pressed`}
          onClick={erase}
          disabled={disabled || value.length === 0}
          aria-label="Effacer le dernier chiffre"
        >
          <IconDelete size={28} />
        </button>
        {digitKey('0')}
        <button
          type="button"
          className={`${keyClass} bg-accent text-on-accent active:bg-accent-pressed`}
          onClick={submit}
          disabled={disabled || value.length < minLength}
          aria-label="Valider le code"
        >
          <IconCheck size={30} strokeWidth={2.25} />
        </button>
      </div>
    </div>
  )
}
