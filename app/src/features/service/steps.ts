// « Je commence mon service » / « Je termine mon service » (lot 10) : la liste de ce qu'il y a à faire, avec
// une case par point. Chaque case se coche toute seule quand l'enregistrement correspondant existe (rien n'est
// coché à la main : la preuve, c'est l'enregistrement). Fonctions pures, testées dans service.test.ts.
import type { Checklist } from '../../../../shared/payloads.ts'
import { localDayKey } from '../temperatures/schedule.ts'

export type ServiceMode = 'start' | 'end'

export type StepTarget =
  | { screen: 'journal' }
  | { screen: 'temperatures' }
  | { screen: 'checklist'; checklistId: string }
  | { screen: 'cleaning' }
  | { screen: 'oil' }
  | { screen: 'thermometer' }
  | { screen: 'labels' }

export interface ServiceStep {
  id: string
  title: string
  /** Précision sous le titre (ce qui reste à faire, ou ce qui a été fait). */
  detail: string
  done: boolean
  target: StepTarget
}

/** Relevé de fin de service : chaque frigo relevé dans les 3 dernières heures. */
export const END_READING_MAX_AGE_MS = 3 * 3_600_000

export interface StepsInput {
  now: Date
  timeZone: string
  /** Lieu du journal du jour, null s'il n'est pas rempli. */
  journalLocation: string | null
  /** Frigos et congélateurs suivis, avec l'heure du dernier relevé. */
  enclosures: readonly { name: string; lastAt: string | null }[]
  /** Checklists actives avec l'heure de leur dernière exécution. */
  checklists: readonly { checklist: Pick<Checklist, 'id' | 'name' | 'kind' | 'active'>; lastAt: string | null }[]
  /** Bacs de friteuse : contrôlé aujourd'hui ? */
  vats: readonly { name: string; checkedToday: boolean }[]
  /** Thermomètres : aucun encore vérifié, ou vérification en retard / hors tolérance. */
  thermometer: { never: boolean; overdue: number; out: number } | null
  /** Nettoyages après service ou quotidiens : à faire (pas encore faits aujourd'hui). */
  cleaningPending: readonly string[]
  /** Étiquettes : produits dont la DLC est dépassée (à jeter). */
  expiredLabels: number
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export function serviceSteps(mode: ServiceMode, input: StepsInput): ServiceStep[] {
  const today = localDayKey(input.now, input.timeZone)
  const isToday = (t: string | null) => t !== null && localDayKey(t, input.timeZone) === today
  const steps: ServiceStep[] = []

  if (mode === 'start') {
    steps.push({
      id: 'journal',
      title: 'Remplir le journal du jour',
      detail: input.journalLocation ? `Lieu : ${input.journalLocation}` : 'Lieu du service et plats à la carte',
      done: input.journalLocation !== null,
      target: { screen: 'journal' },
    })
    if (input.enclosures.length > 0) {
      const missing = input.enclosures.filter((e) => !isToday(e.lastAt))
      steps.push({
        id: 'temperatures',
        title: 'Relever la température des frigos à l’arrivée',
        detail: missing.length === 0 ? 'Tous relevés aujourd’hui' : `À relever : ${missing.map((e) => e.name).join(', ')}`,
        done: missing.length === 0,
        target: { screen: 'temperatures' },
      })
    }
    for (const c of input.checklists.filter((x) => x.checklist.active && x.checklist.kind === 'opening')) {
      steps.push({
        id: `checklist-${c.checklist.id}`,
        title: `Checklist ${c.checklist.name}`,
        detail: isToday(c.lastAt) ? 'Faite aujourd’hui' : 'Checklist d’ouverture, point par point',
        done: isToday(c.lastAt),
        target: { screen: 'checklist', checklistId: c.checklist.id },
      })
    }
    if (input.vats.length > 0) {
      const missing = input.vats.filter((v) => !v.checkedToday)
      steps.push({
        id: 'oil',
        title: 'Contrôler l’huile de la friteuse',
        detail: missing.length === 0 ? 'Contrôlée aujourd’hui' : `À contrôler : ${missing.map((v) => v.name).join(', ')}`,
        done: missing.length === 0,
        target: { screen: 'oil' },
      })
    }
    const t = input.thermometer
    if (t && (t.never || t.overdue > 0 || t.out > 0)) {
      steps.push({
        id: 'thermometer',
        title: 'Vérifier le thermomètre',
        detail: t.never ? 'Jamais vérifié : eau glacée, 2 minutes' : t.out > 0 ? 'Dernière vérification hors tolérance' : 'Vérification en retard',
        done: false,
        target: { screen: 'thermometer' },
      })
    }
    return steps
  }

  // Fin de service
  for (const c of input.checklists.filter((x) => x.checklist.active && x.checklist.kind === 'closing')) {
    steps.push({
      id: `checklist-${c.checklist.id}`,
      title: `Checklist ${c.checklist.name}`,
      detail: isToday(c.lastAt) ? 'Faite aujourd’hui' : 'Checklist de fermeture, point par point',
      done: isToday(c.lastAt),
      target: { screen: 'checklist', checklistId: c.checklist.id },
    })
  }
  steps.push({
    id: 'cleaning',
    title: 'Faire le nettoyage du jour',
    detail: input.cleaningPending.length === 0 ? 'Tout est fait' : `Reste : ${input.cleaningPending.join(', ')}`,
    done: input.cleaningPending.length === 0,
    target: { screen: 'cleaning' },
  })
  if (input.enclosures.length > 0) {
    const limit = input.now.getTime() - END_READING_MAX_AGE_MS
    const missing = input.enclosures.filter((e) => e.lastAt === null || Date.parse(e.lastAt) < limit)
    steps.push({
      id: 'temperatures-end',
      title: 'Relever la température des frigos avant de partir',
      detail: missing.length === 0 ? 'Relevés depuis moins de 3 h' : `À relever : ${missing.map((e) => e.name).join(', ')}`,
      done: missing.length === 0,
      target: { screen: 'temperatures' },
    })
  }
  steps.push({
    id: 'labels',
    title: 'Jeter les produits à DLC dépassée',
    detail: input.expiredLabels === 0 ? 'Aucun produit périmé' : `${plural(input.expiredLabels, 'produit à jeter', 'produits à jeter')} (Étiquettes DLC)`,
    done: input.expiredLabels === 0,
    target: { screen: 'labels' },
  })
  return steps
}

/** « 3 sur 5 faits ». */
export function progressLabel(steps: readonly ServiceStep[]): string {
  const done = steps.filter((s) => s.done).length
  return `${done} sur ${steps.length} fait${done > 1 ? 's' : ''}`
}
