// Bilan du mois et « Semaine relue » (lot 10) : une page qui résume le mois (services, relevés faits,
// écarts et actions correctives, produits jetés, nettoyage) et la relecture de chaque semaine par le gérant.
// Fonctions pures, testées dans review.test.ts.
import type { WeekReviewPayload } from '../../../../shared/payloads.ts'
import { isServiceDay, type ServiceDays } from '../../../../shared/serviceDays.ts'
import type { HaccpRecord } from '../../../../shared/types.ts'
import { withoutTestMarked } from '../../../../shared/testMarks.ts'
import { buildEntries, type Entry } from '../processes/entries.ts'
import { WASTE_REASON_LABELS, asWaste } from '../reception/model.ts'
import { buildServiceDays } from '../service/model.ts'
import { localDayKey, zonedTimeToDate } from '../temperatures/schedule.ts'
import type { ControlReport } from '../control/model.ts'
import { asWeekReview } from './weekReview.ts'

export type WeekReviewEntry = Entry<WeekReviewPayload>

export { asWeekReview }

export function buildWeekReviews(records: readonly HaccpRecord[]): WeekReviewEntry[] {
  return buildEntries(records, ['week_review'], asWeekReview).sort((a, b) => b.time.localeCompare(a.time))
}

// ---------- Calendrier (jours civils AAAA-MM-JJ, calculs en UTC sans fuseau) ----------

const dayDate = (d: string) => new Date(`${d}T00:00:00.000Z`)
const dayStr = (d: Date) => d.toISOString().slice(0, 10)
export const addDay = (d: string, n: number) => dayStr(new Date(dayDate(d).getTime() + n * 86_400_000))

/** Lundi de la semaine d'un jour. */
export function mondayOf(day: string): string {
  const wd = dayDate(day).getUTCDay() // 0 = dimanche
  return addDay(day, wd === 0 ? -6 : 1 - wd)
}

export interface Month {
  year: number
  month: number // 1..12
}

export const monthKey = (m: Month) => `${m.year}-${String(m.month).padStart(2, '0')}`
export const shiftMonth = (m: Month, delta: number): Month => {
  const i = m.year * 12 + (m.month - 1) + delta
  return { year: Math.floor(i / 12), month: (i % 12) + 1 }
}
export function monthOf(now: Date, timeZone: string): Month {
  const [y, m] = localDayKey(now, timeZone).split('-').map(Number)
  return { year: y, month: m }
}
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const monthLabel = (m: Month) => `${MONTHS[m.month - 1]} ${m.year}`

/** Bornes du mois en heure locale : [1er à 0 h, dernier jour à 23:59:59.999]. */
export function monthRange(m: Month, timeZone: string): { from: Date; to: Date; firstDay: string; lastDay: string } {
  const next = shiftMonth(m, 1)
  const from = zonedTimeToDate({ year: m.year, month: m.month, day: 1 }, 0, 0, timeZone)
  const to = new Date(zonedTimeToDate({ year: next.year, month: next.month, day: 1 }, 0, 0, timeZone).getTime() - 1)
  const firstDay = `${monthKey(m)}-01`
  return { from, to, firstDay, lastDay: addDay(`${monthKey(next)}-01`, -1) }
}

/** Semaines (lundi → dimanche) qui touchent le mois. */
export function weeksOfMonth(m: Month): { start: string; end: string }[] {
  const { firstDay, lastDay } = monthRange(m, 'UTC')
  const out: { start: string; end: string }[] = []
  for (let s = mondayOf(firstDay); s <= lastDay; s = addDay(s, 7)) out.push({ start: s, end: addDay(s, 6) })
  return out
}

// ---------- Bilan ----------

export interface WeekLine {
  start: string
  end: string
  /** La semaine a commencé (on peut la relire). */
  started: boolean
  /** Écarts sans action corrective cette semaine (au moment du bilan). */
  missingActions: number
  /** Saisies de la semaine. */
  entries: number
  review: WeekReviewEntry | null
}

export interface MonthlyReview {
  month: Month
  services: { days: number; locations: string[]; dishes: { name: string; days: number }[]; activeDaysWithoutJournal: string[] }
  temperatures: { done: number; expected: number | null }
  issues: { nonConform: number; withAction: number; missingActions: number; byModule: { title: string; count: number }[] }
  waste: { total: number; byReason: { label: string; count: number }[] }
  cleaning: { tasks: number; checklists: number }
  weeks: WeekLine[]
}

export function buildMonthlyReview(input: {
  month: Month
  now: Date
  timeZone: string
  /** Registre lu du 1er du mois jusqu'à 2 semaines après la fin (relectures faites après coup). */
  records: readonly HaccpRecord[]
  /** Rapport du mode Contrôle sur le mois (écarts, actions correctives). */
  report: ControlReport
  /** Frigos / congélateurs suivis et heures de relevé : estimation des relevés attendus. */
  enclosures: number
  checkTimes: readonly string[]
  /** Jours travaillés (réglage `service_days`) : un jour fermé sans journal n'attend qu'un relevé. */
  openDays?: ServiceDays
}): MonthlyReview {
  const { month, timeZone: tz } = input
  const { from, to, firstDay, lastDay } = monthRange(month, tz)
  const records = withoutTestMarked(input.records)
  const inMonth = (t: string) => {
    const ms = Date.parse(t)
    return ms >= from.getTime() && ms <= to.getTime()
  }
  const dayIn = (d: string) => d >= firstDay && d <= lastDay

  // Services (journal) et jours d'activité sans journal.
  const journals = buildServiceDays(records).filter((e) => dayIn(e.payload.service_date))
  const byDay = new Map<string, (typeof journals)[number]>()
  for (const j of journals) if (!byDay.has(j.payload.service_date)) byDay.set(j.payload.service_date, j)
  const locations = [...new Set([...byDay.values()].map((j) => j.payload.location.trim()))].sort((a, b) => a.localeCompare(b, 'fr'))
  const dishCount = new Map<string, number>()
  for (const j of byDay.values()) for (const d of new Set(j.payload.dishes)) dishCount.set(d, (dishCount.get(d) ?? 0) + 1)
  const activity = new Set<string>()
  for (const r of records) {
    if (r.type === 'system_test' || r.type === 'week_review' || r.type === 'service_day' || r.type === 'correction' || r.type === 'alert_ack') continue
    if (inMonth(r.device_time)) activity.add(localDayKey(r.device_time, tz))
  }
  const isOpen = (d: string) => {
    const [year, m, day] = d.split('-').map(Number)
    return isServiceDay({ year, month: m, day }, input.openDays)
  }
  const activeDaysWithoutJournal = [...activity].filter((d) => !byDay.has(d) && isOpen(d)).sort()

  // Relevés de température : faits / attendus (jours de service × enceintes × heures de relevé).
  const tempDone = records.filter((r) => r.type === 'temperature_check' && inMonth(r.device_time)).length
  const serviceDays = new Set([...byDay.keys(), ...activity])
  const expected = input.enclosures > 0 && input.checkTimes.length > 0 ? [...serviceDays].reduce((n, d) => n + (byDay.has(d) || isOpen(d) ? input.checkTimes.length : 1), 0) * input.enclosures : null

  // Écarts (rapport du mode Contrôle).
  const t = input.report.totals
  const byModule = input.report.modules.filter((m) => m.nonConform > 0).map((m) => ({ title: m.short, count: m.nonConform })).sort((a, b) => b.count - a.count)

  // Produits jetés.
  const wastes = buildEntries(records, ['waste'], asWaste).filter((e) => inMonth(e.time))
  const reasons = new Map<string, number>()
  for (const w of wastes) reasons.set(w.payload.reason, (reasons.get(w.payload.reason) ?? 0) + 1)

  // Semaines.
  const reviews = buildWeekReviews(records)
  const todayKey = localDayKey(input.now, tz)
  const rows = input.report.modules.flatMap((m) => m.rows)
  const weeks: WeekLine[] = weeksOfMonth(month).map((w) => {
    const inWeek = (iso: string) => {
      const d = localDayKey(iso, tz)
      return d >= w.start && d <= w.end
    }
    return {
      ...w,
      started: w.start <= todayKey,
      missingActions: rows.filter((r) => r.missingAction && inWeek(r.time)).length,
      entries: records.filter((r) => r.type !== 'system_test' && r.type !== 'week_review' && inWeek(r.device_time)).length,
      review: reviews.find((r) => r.payload.week_start === w.start) ?? null,
    }
  })

  return {
    month,
    services: {
      days: byDay.size,
      locations,
      dishes: [...dishCount].map(([name, days]) => ({ name, days })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, 'fr')),
      activeDaysWithoutJournal,
    },
    temperatures: { done: tempDone, expected },
    issues: { nonConform: t.nonConform, withAction: t.withAction, missingActions: t.missingActions, byModule },
    waste: {
      total: wastes.length,
      byReason: [...reasons].map(([r, count]) => ({ label: WASTE_REASON_LABELS[r as keyof typeof WASTE_REASON_LABELS] ?? r, count })).sort((a, b) => b.count - a.count),
    },
    cleaning: {
      tasks: records.filter((r) => r.type === 'cleaning_done' && inMonth(r.device_time)).length,
      checklists: records.filter((r) => r.type === 'checklist_done' && inMonth(r.device_time)).length,
    },
    weeks,
  }
}

/** « du lundi 30 novembre au dimanche 6 décembre » → court : « 30/11 → 06/12 ». */
export function weekLabel(w: { start: string; end: string }): string {
  const f = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  return `Semaine du ${f(w.start)} au ${f(w.end)}`
}
