// Approvisionnement en cours de saisie, gardé sur l'appareil tant qu'il n'est ni enregistré ni abandonné :
// l'iPhone peut fermer l'app en arrière-plan (téléphone posé, appel, appareil photo) au milieu des achats.
// Ce n'est pas le registre : rien n'est signé ni envoyé avant « Enregistrer l'approvisionnement ».
import type { DraftItem } from './ItemEditor.tsx'

export interface ReceptionDraft {
  supplierId: string | null
  deliveryNote: string
  vehicleOk: boolean | null
  packagingOk: boolean | null
  notePhotos: string[]
  items: DraftItem[]
  comment: string
}

/** Au-delà, la saisie est oubliée (les photos jamais enregistrées sont effacées de l'appareil après 7 jours). */
export const DRAFT_KEEP_MS = 3 * 86_400_000

/** Une clé par personne ; la démo et l'essai ne doivent jamais apparaître dans la vraie application. */
function keyOf(staffId: string): string {
  const q = new URLSearchParams(location.search)
  const simulated = ['demo', 'sync', 'staff', 'essai', 'mock'].some((k) => q.has(k))
  return `haccp.reception-draft.v1${simulated ? '.demo' : ''}.${staffId}`
}

export function isDirty(d: ReceptionDraft): boolean {
  return d.supplierId !== null || d.items.length > 0 || d.notePhotos.length > 0
}

export function readReceptionDraft(staffId: string | undefined, now = Date.now()): ReceptionDraft | null {
  if (!staffId) return null
  try {
    const raw = localStorage.getItem(keyOf(staffId))
    if (!raw) return null
    const { savedAt, draft } = JSON.parse(raw) as { savedAt: number; draft: ReceptionDraft }
    const valid = typeof savedAt === 'number' && now - savedAt < DRAFT_KEEP_MS && Array.isArray(draft?.items) && Array.isArray(draft.notePhotos)
    if (valid && isDirty(draft)) return draft
    localStorage.removeItem(keyOf(staffId))
  } catch {
    /* illisible : on repart d'une saisie vide */
  }
  return null
}

export function writeReceptionDraft(staffId: string | undefined, draft: ReceptionDraft, now = Date.now()): void {
  if (!staffId) return
  try {
    if (isDirty(draft)) localStorage.setItem(keyOf(staffId), JSON.stringify({ savedAt: now, draft }))
    else localStorage.removeItem(keyOf(staffId))
  } catch {
    /* stockage plein : la saisie reste à l'écran */
  }
}

export function clearReceptionDraft(staffId: string | undefined): void {
  if (!staffId) return
  try {
    localStorage.removeItem(keyOf(staffId))
  } catch {
    /* sans importance */
  }
}
