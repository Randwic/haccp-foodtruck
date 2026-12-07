// Journal du service (lot 10) : un food truck change de lieu ; pour chaque jour de service on note où l'on
// était et ce qui a été servi (carte, plat du mois, saisie libre). Sert en cas de rappel produit ou de
// signalement d'un client. Fonctions pures, testées dans service.test.ts.
import type { Recipe, ServiceDayPayload } from '../../../../shared/payloads.ts'
import type { HaccpRecord } from '../../../../shared/types.ts'
import { LIMITS } from '../../../../shared/validation.ts'
import { buildEntries, type Entry } from '../processes/entries.ts'
import { localDayKey } from '../temperatures/schedule.ts'

export const SERVICE_RECORD_TYPES = ['service_day', 'correction'] as const
/** Historique lu sur l'appareil (un an et un peu plus : bilan, rappel produit). */
export const SERVICE_HISTORY_DAYS = 400
/** Lieux proposés sous le champ « Lieu » (les plus récents d'abord). */
export const LOCATION_SUGGESTIONS_MAX = 6

export type ServiceDayEntry = Entry<ServiceDayPayload>

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function asServiceDay(p: unknown): ServiceDayPayload | null {
  if (!isObj(p) || typeof p.service_date !== 'string' || typeof p.location !== 'string' || !Array.isArray(p.dishes)) return null
  const out: ServiceDayPayload = { service_date: p.service_date, location: p.location, dishes: p.dishes.filter((d): d is string => typeof d === 'string') }
  if (typeof p.covers === 'number') out.covers = p.covers
  if (typeof p.comment === 'string' && p.comment) out.comment = p.comment
  return out
}

/** Journaux (corrections appliquées), du plus récent au plus ancien jour de service. */
export function buildServiceDays(records: readonly HaccpRecord[]): ServiceDayEntry[] {
  return buildEntries(records, ['service_day'], asServiceDay).sort((a, b) => b.payload.service_date.localeCompare(a.payload.service_date) || b.time.localeCompare(a.time))
}

/** Journal en vigueur d'un jour (le plus récent s'il y en a eu deux, sur deux appareils par exemple). */
export function serviceDayOf(entries: readonly ServiceDayEntry[], day: string): ServiceDayEntry | null {
  return entries.find((e) => e.payload.service_date === day) ?? null
}

/** Plats de la carte proposés (et pré-cochés) : plats actifs de Gestion › Recettes, triés par nom. */
export function menuDishes(recipes: readonly Pick<Recipe, 'name' | 'active' | 'kind'>[]): string[] {
  return [...new Set(recipes.filter((r) => r.active && r.kind === 'menu_item').map((r) => r.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Lieux déjà saisis, le plus récent d'abord, sans doublon (majuscules ignorées). */
export function recentLocations(entries: readonly ServiceDayEntry[], max = LOCATION_SUGGESTIONS_MAX): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const e of entries) {
    const l = e.payload.location.trim()
    const k = l.toLocaleLowerCase('fr-FR')
    if (!l || seen.has(k)) continue
    seen.add(k)
    out.push(l)
    if (out.length >= max) break
  }
  return out
}

/** Payload prêt à enregistrer : textes nettoyés, plats sans doublon (ordre de saisie gardé). */
export function makeServicePayload(input: { day: string; location: string; dishes: readonly string[]; covers?: number | null; comment?: string }): ServiceDayPayload {
  const seen = new Set<string>()
  const dishes: string[] = []
  for (const d of input.dishes) {
    const n = d.trim().slice(0, LIMITS.serviceDishMax)
    const k = n.toLocaleLowerCase('fr-FR')
    if (!n || seen.has(k)) continue
    seen.add(k)
    dishes.push(n)
  }
  const p: ServiceDayPayload = { service_date: input.day, location: input.location.trim(), dishes: dishes.slice(0, LIMITS.serviceDishesMax) }
  if (typeof input.covers === 'number' && Number.isInteger(input.covers)) p.covers = input.covers
  const c = input.comment?.trim()
  if (c) p.comment = c
  return p
}

/** Nombre de clients saisi au clavier (« 45 ») ; null si vide, undefined si invalide. */
export function parseCovers(text: string): number | null | undefined {
  const t = text.trim()
  if (!t) return null
  if (!/^\d{1,4}$/.test(t)) return undefined
  const n = Number(t)
  return n <= LIMITS.serviceCoversMax ? n : undefined
}

export function sameService(a: ServiceDayPayload, b: ServiceDayPayload): boolean {
  return (
    a.service_date === b.service_date &&
    a.location === b.location &&
    a.dishes.join('\n') === b.dishes.join('\n') &&
    (a.covers ?? null) === (b.covers ?? null) &&
    (a.comment ?? '') === (b.comment ?? '')
  )
}

/** Résumé d'une ligne : « Marché de Lisieux · 6 plats · ~45 clients ». */
export function describeService(p: ServiceDayPayload): string {
  const parts = [p.location]
  parts.push(p.dishes.length === 0 ? 'aucun plat noté' : p.dishes.length === 1 ? '1 plat' : `${p.dishes.length} plats`)
  if (typeof p.covers === 'number') p.covers === 1 ? parts.push('~1 client') : parts.push(`~${p.covers} clients`)
  return parts.join(' · ')
}

/** Jour local d'aujourd'hui et d'hier (choix de la date du journal). */
export function todayAndYesterday(now: Date, timeZone: string): { today: string; yesterday: string } {
  const today = localDayKey(now, timeZone)
  // Calcul sur la date du calendrier (pas « maintenant − 24 h ») : le jour du
  // passage à l'heure d'hiver dure 25 h, et « − 24 h » retomberait sur aujourd'hui.
  const [y, m, d] = today.split('-').map(Number)
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  return { today, yesterday }
}

/** Journaux dont un plat contient le texte (recherche pour un rappel produit), majuscules et accents ignorés. */
export function servicesWithDish(entries: readonly ServiceDayEntry[], query: string): ServiceDayEntry[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr-FR')
  const q = fold(query.trim())
  if (!q) return []
  return entries.filter((e) => e.payload.dishes.some((d) => fold(d).includes(q)))
}
