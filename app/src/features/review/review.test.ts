import { describe, expect, it } from 'vitest'
import type { HaccpRecord } from '../../../../shared/types.ts'
import { buildControlReport, type ControlRefs } from '../control/model.ts'
import { buildMonthlyReview, mondayOf, monthRange, shiftMonth, weeksOfMonth } from './model.ts'

let seq = 0
const rec = (type: HaccpRecord['type'], device_time: string, payload: Record<string, unknown>): HaccpRecord => {
  seq++
  return { id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`, type, payload, author_id: 'a', device_id: 'd', device_seq: seq, device_time, prev_hash: '', hash: '', supersedes_id: null }
}
const refs: ControlRefs = { timeZone: 'Europe/Paris', staffName: () => 'Cédric', deviceName: () => 'iPad', equipmentName: () => 'Frigo', supplierName: () => 'Metro', cleaningTaskName: () => 'Plancha', checklist: () => undefined }
const EQ = '11111111-1111-4111-8111-111111111111'

describe('bilan du mois', () => {
  it('calendrier : lundis, semaines du mois, bornes locales', () => {
    expect(mondayOf('2027-03-07')).toBe('2027-03-01')
    expect(mondayOf('2027-03-01')).toBe('2027-03-01')
    expect(weeksOfMonth({ year: 2027, month: 3 }).map((w) => w.start)).toEqual(['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29'])
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
    const r = monthRange({ year: 2027, month: 3 }, 'Europe/Paris')
    expect(r.from.toISOString()).toBe('2027-02-28T23:00:00.000Z')
    expect(r.lastDay).toBe('2027-03-31')
  })
  it('services, relevés attendus, écarts sans action, produits jetés, semaine relue', () => {
    const records = [
      rec('service_day', '2027-03-04T17:00:00.000Z', { service_date: '2027-03-04', location: 'Marché', dishes: ['Houston', 'Vénus'] }),
      rec('service_day', '2027-03-05T17:00:00.000Z', { service_date: '2027-03-05', location: 'Parking', dishes: ['Houston'] }),
      rec('temperature_check', '2027-03-04T17:05:00.000Z', { equipment_id: EQ, value_c: 3, source: 'manual', in_range: true }),
      rec('temperature_check', '2027-03-05T17:05:00.000Z', { equipment_id: EQ, value_c: 9, source: 'manual', in_range: false }),
      rec('temperature_check', '2027-03-06T17:05:00.000Z', { equipment_id: EQ, value_c: 4, source: 'manual', in_range: true }),
      rec('waste', '2027-03-06T20:00:00.000Z', { product: 'Crème', reason: 'expired' }),
      rec('week_review', '2027-03-08T08:00:00.000Z', { week_start: '2027-03-01', issues: 1 }),
    ]
    const range = monthRange({ year: 2027, month: 3 }, 'Europe/Paris')
    const report = buildControlReport({ records, from: range.from, to: range.to, refs })
    const r = buildMonthlyReview({ month: { year: 2027, month: 3 }, now: new Date('2027-03-10T10:00:00.000Z'), timeZone: 'Europe/Paris', records, report, enclosures: 1, checkTimes: ['18:00', '21:00'] })
    expect(r.services.days).toBe(2)
    expect(r.services.locations).toEqual(['Marché', 'Parking'])
    expect(r.services.dishes[0]).toEqual({ name: 'Houston', days: 2 })
    expect(r.services.activeDaysWithoutJournal).toEqual(['2027-03-06'])
    expect(r.temperatures).toEqual({ done: 3, expected: 6 }) // 3 jours d'activité × 1 frigo × 2 heures
    // Samedi 06/03 fermé : un seul relevé attendu ce jour-là, et pas de journal réclamé.
    const closed = buildMonthlyReview({ month: { year: 2027, month: 3 }, now: new Date('2027-03-10T10:00:00.000Z'), timeZone: 'Europe/Paris', records, report, enclosures: 1, checkTimes: ['18:00', '21:00'], openDays: [4, 5] })
    expect(closed.temperatures).toEqual({ done: 3, expected: 5 })
    expect(closed.services.activeDaysWithoutJournal).toEqual([])
    expect(r.issues.nonConform).toBe(1)
    expect(r.issues.missingActions).toBe(1)
    expect(r.waste.total).toBe(1)
    expect(r.weeks[0]).toMatchObject({ start: '2027-03-01', started: true, missingActions: 1 })
    expect(r.weeks[0].review?.payload.issues).toBe(1)
    expect(r.weeks[1]).toMatchObject({ start: '2027-03-08', started: true, review: null })
    expect(r.weeks[2].started).toBe(false)
  })
})
