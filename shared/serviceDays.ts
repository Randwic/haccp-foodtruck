// Jours de travail de la semaine (réglage du gérant `settings.service_days`). Les jours fermés, l'application
// ne demande qu'UN relevé des frigos (la première heure de relevé), sans nettoyage ni checklists : la marchandise
// reste au froid entre deux services et un frigo en panne doit se voir.
// Partagé par l'app et le moteur d'alertes (mêmes créneaux des deux côtés).

/** Jours ISO : 1 = lundi … 7 = dimanche. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const
export const WEEKDAY_LABELS: Record<number, string> = { 1: 'lundi', 2: 'mardi', 3: 'mercredi', 4: 'jeudi', 5: 'vendredi', 6: 'samedi', 7: 'dimanche' }

/** null / absent = ouvert tous les jours. */
export type ServiceDays = readonly number[] | null | undefined

/** Jours valides, sans doublon, triés ; null si aucun jour valide ou si les sept sont cochés (ouvert tous les jours). */
export function normalizeServiceDays(days: ServiceDays): number[] | null {
  const out = [...new Set((days ?? []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
  return out.length === 0 || out.length === 7 ? null : out
}

/** Jour ISO (1 = lundi … 7 = dimanche) d'une date civile. */
export function isoWeekday(d: { year: number; month: number; day: number }): number {
  return new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() || 7
}

/** Vrai si l'établissement travaille ce jour-là. */
export function isServiceDay(d: { year: number; month: number; day: number }, days: ServiceDays): boolean {
  const open = normalizeServiceDays(days)
  return open === null || open.includes(isoWeekday(d))
}

/** Heures de relevé (déjà triées) d'un jour : toutes un jour de travail, la première seulement un jour fermé. */
export function checkTimesOfDay<T>(d: { year: number; month: number; day: number }, times: readonly T[], days: ServiceDays): readonly T[] {
  return isServiceDay(d, days) ? times : times.slice(0, 1)
}

/** « jeudi, vendredi et samedi », ou « tous les jours ». */
export function serviceDaysLabel(days: ServiceDays): string {
  const open = normalizeServiceDays(days)
  if (open === null) return 'tous les jours'
  const names = open.map((d) => WEEKDAY_LABELS[d])
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`
}
