import type { ReactNode } from 'react'
import { IconChevronRight } from '../icons.tsx'
import { Badge } from './Badge.tsx'

export interface TileProps {
  title: string
  description?: string
  icon?: ReactNode
  onClick?: () => void
  disabled?: boolean
  /** Mention affichée sur une tuile désactivée (ex. « Bientôt »). */
  disabledLabel?: string
  /** `row` : tuile horizontale compacte (outils), `card` : tuile de module. */
  layout?: 'card' | 'row'
  /** Ligne d'état sous le texte (compteur du module : « 2 relevés à faire »…). */
  status?: ReactNode
  /** Accent du contour : à faire (ambre) ou alerte (rouge). */
  tone?: 'warn' | 'danger'
  /** Libellé accessible complet (titre + état), si `status` est utilisé. */
  ariaLabel?: string
  className?: string
}

/**
 * Tuile tactile (accueil) : icône dans un carré teinté, titre, sous-titre.
 * Sur téléphone, toutes les tuiles sont des lignes compactes sans sous-titre (voir TileGroup).
 */
export function Tile({ title, description, icon, onClick, disabled, disabledLabel = 'Bientôt', layout = 'card', status, tone, ariaLabel, className = '' }: TileProps) {
  const iconBox = icon && (
    <span
      aria-hidden="true"
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl max-sm:h-9 max-sm:w-9 max-sm:rounded-lg ${disabled ? 'bg-sunken text-fg-subtle' : 'bg-accent-soft text-accent'}`}
    >
      {icon}
    </span>
  )
  const text = (
    <div className="w-full min-w-0 flex-1">
      <div className={`hyphens-auto break-words text-[17px] leading-snug font-semibold tracking-[-0.01em] ${disabled ? 'text-fg-muted' : 'text-fg'}`}>{title}</div>
      {description && <div className="mt-0.5 text-[15px] leading-snug text-fg-subtle max-sm:hidden">{description}</div>}
      {status && <div className="mt-2.5 max-sm:mt-0.5">{status}</div>}
    </div>
  )
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={disabled ? `${title} (${disabledLabel})` : ariaLabel}
      className={`relative flex w-full min-w-0 rounded-2xl border bg-surface ${tone === 'danger' ? 'border-danger/55' : tone === 'warn' ? 'border-warn/55' : 'border-line'} p-4 text-left shadow-card transition-[background-color,transform] duration-100 sm:p-5 ${
        disabled ? 'cursor-default' : 'active:scale-[0.99] active:bg-pressed'
      } ${layout === 'row' ? 'min-h-20 items-center gap-4' : 'min-h-36 flex-col items-start justify-between gap-4 max-sm:flex-row max-sm:items-center max-sm:justify-start'} max-sm:min-h-15 max-sm:gap-3 max-sm:px-3.5 max-sm:py-2.5 ${className}`}
    >
      {layout === 'row' ? (
        <>
          {iconBox}
          {text}
          {!disabled && <IconChevronRight size={20} className="shrink-0 text-fg-subtle" />}
        </>
      ) : (
        <>
          <div className="flex w-full items-start justify-between gap-2 max-sm:w-auto">
            {iconBox}
            {disabled && <Badge tone="neutral">{disabledLabel}</Badge>}
          </div>
          {text}
          {!disabled && <IconChevronRight size={18} className="shrink-0 text-fg-subtle sm:hidden" />}
        </>
      )}
    </button>
  )
}

/** Groupe de tuiles : grille sur iPad, liste continue sur téléphone. `className` = colonnes de la grille. */
export function TileGroup({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`grid gap-4 max-sm:gap-0 max-sm:divide-y max-sm:divide-line max-sm:overflow-hidden max-sm:rounded-2xl max-sm:border max-sm:border-line max-sm:bg-surface max-sm:shadow-card max-sm:[&>button]:rounded-none max-sm:[&>button]:border-x-0 max-sm:[&>button]:border-b-0 max-sm:[&>button]:border-line max-sm:[&>button]:shadow-none max-sm:[&>button:first-child]:border-t-0 ${className}`}
    >
      {children}
    </div>
  )
}
