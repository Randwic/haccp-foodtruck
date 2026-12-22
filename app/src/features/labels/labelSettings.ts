// Réglage local (cet appareil) : hauteur des étiquettes. Rangé dans localStorage, pas sur le serveur :
// il dépend du rouleau chargé dans l'imprimante de l'appareil.
import { useSyncExternalStore } from 'react'
import { DEFAULT_LABEL_HEIGHT_MM, MAX_LABEL_HEIGHT_MM, MIN_LABEL_HEIGHT_MM } from './layout.ts'

const KEY = 'haccp.labels.height_mm'
const listeners = new Set<() => void>()

export function clampHeight(mm: number): number {
  if (!Number.isFinite(mm)) return DEFAULT_LABEL_HEIGHT_MM
  return Math.min(MAX_LABEL_HEIGHT_MM, Math.max(MIN_LABEL_HEIGHT_MM, Math.round(mm)))
}

export function getLabelHeightMm(): number {
  try {
    const raw = localStorage.getItem(KEY)
    return raw === null ? DEFAULT_LABEL_HEIGHT_MM : clampHeight(Number(raw))
  } catch {
    return DEFAULT_LABEL_HEIGHT_MM
  }
}

export function setLabelHeightMm(mm: number): number {
  const v = clampHeight(mm)
  try {
    localStorage.setItem(KEY, String(v))
  } catch {
    /* stockage indisponible : réglage par défaut */
  }
  listeners.forEach((l) => l())
  return v
}

export function useLabelHeightMm(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    getLabelHeightMm,
    () => DEFAULT_LABEL_HEIGHT_MM,
  )
}

// Étiquettes marquées « épuisées » avant le 23/12/2026 : gardées sur l'appareil seulement. Les nouvelles vont au
// registre (type label_used) ; cette liste est encore lue pour que les anciennes ne réapparaissent pas.
const DONE_KEY = 'haccp.labels.consumed'
export function getConsumed(): Set<string> {
  try {
    const raw = localStorage.getItem(DONE_KEY)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}
