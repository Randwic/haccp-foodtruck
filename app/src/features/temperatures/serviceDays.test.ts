import { describe, expect, it } from 'vitest'
import { isServiceDay, isoWeekday, normalizeServiceDays, serviceDaysLabel } from '../../../../shared/serviceDays.ts'
import * as server from '../../../../supabase/functions/_shared/schedule.ts'
import { currentSlot, nextSlot, slotsOfDay } from './schedule.ts'

const TZ = 'Europe/Paris'
const TIMES = ['16:30', '21:00']
const OPEN = [4, 5, 6] // jeudi à samedi

describe('jours de travail', () => {
  it('normalisation : sept jours ou rien = tous les jours', () => {
    expect(normalizeServiceDays([6, 4, 5, 4, 9])).toEqual([4, 5, 6])
    expect(normalizeServiceDays([1, 2, 3, 4, 5, 6, 7])).toBeNull()
    expect(normalizeServiceDays([])).toBeNull()
    expect(normalizeServiceDays(undefined)).toBeNull()
  })

  it('jour de la semaine et libellé', () => {
    expect(isoWeekday({ year: 2027, month: 3, day: 1 })).toBe(1) // ouverture : un lundi
    expect(isoWeekday({ year: 2027, month: 3, day: 7 })).toBe(7)
    expect(isServiceDay({ year: 2027, month: 3, day: 4 }, OPEN)).toBe(true)
    expect(isServiceDay({ year: 2027, month: 3, day: 7 }, OPEN)).toBe(false)
    expect(isServiceDay({ year: 2027, month: 3, day: 7 }, null)).toBe(true)
    expect(serviceDaysLabel(OPEN)).toBe('jeudi, vendredi et samedi')
    expect(serviceDaysLabel(null)).toBe('tous les jours')
  })

  it('jour fermé : seulement la première heure ; jour de travail : toutes', () => {
    expect(slotsOfDay({ year: 2027, month: 3, day: 1 }, TIMES, TZ, OPEN).map((d) => d.toISOString())).toEqual(['2027-03-01T15:30:00.000Z'])
    expect(slotsOfDay({ year: 2027, month: 3, day: 4 }, TIMES, TZ, OPEN)).toHaveLength(2)
    // Lundi 22 h : le créneau en cours reste 16 h 30 ; le prochain est mardi 16 h 30.
    const monday = new Date('2027-03-01T21:00:00Z')
    expect(currentSlot(monday, TIMES, TZ, true, OPEN)?.toISOString()).toBe('2027-03-01T15:30:00.000Z')
    expect(nextSlot(monday, TIMES, TZ, OPEN)?.toISOString()).toBe('2027-03-02T15:30:00.000Z')
  })

  it('serveur et application : mêmes créneaux, heure par heure, sur deux semaines avec changement d’heure', () => {
    for (let h = 0; h < 14 * 24; h++) {
      const now = new Date(Date.UTC(2027, 2, 20, h))
      for (const carry of [true, false]) {
        expect(server.currentSlot(now, TIMES, TZ, carry, OPEN)).toEqual(currentSlot(now, TIMES, TZ, carry, OPEN))
      }
    }
  })
})
