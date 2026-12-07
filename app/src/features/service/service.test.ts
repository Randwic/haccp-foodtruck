import { describe, expect, it } from 'vitest'
import type { HaccpRecord } from '../../../../shared/types.ts'
import { validatePayload } from '../../../../shared/validation.ts'
import { buildServiceDays, describeService, makeServicePayload, menuDishes, parseCovers, recentLocations, serviceDayOf, servicesWithDish, todayAndYesterday } from './model.ts'
import { serviceSteps, type StepsInput } from './steps.ts'

let seq = 0
const rec = (type: HaccpRecord['type'], device_time: string, payload: Record<string, unknown>, supersedes_id: string | null = null): HaccpRecord => {
  seq++
  return { id: `r${seq}`, type, payload, author_id: 'a', device_id: 'd', device_seq: seq, device_time, prev_hash: '', hash: '', supersedes_id }
}

describe('journal du service', () => {
  it('payload nettoyé et valide (plats sans doublon, clients facultatifs)', () => {
    const p = makeServicePayload({ day: '2027-03-04', location: '  Marché de Lisieux ', dishes: ['Houston', 'houston', ' Croque brioche du mois ', ''], covers: 45, comment: ' ' })
    expect(p).toEqual({ service_date: '2027-03-04', location: 'Marché de Lisieux', dishes: ['Houston', 'Croque brioche du mois'], covers: 45 })
    expect(validatePayload('service_day', { ...p }).ok).toBe(true)
    expect(validatePayload('service_day', { ...p, location: '' }).ok).toBe(false)
    expect(validatePayload('service_day', { ...p, covers: 1.5 }).ok).toBe(false)
    expect(validatePayload('service_day', { ...p, service_date: '2027-02-30' }).ok).toBe(false)
  })
  it('nombre de clients au clavier', () => {
    expect(parseCovers('')).toBeNull()
    expect(parseCovers(' 45 ')).toBe(45)
    expect(parseCovers('4,5')).toBeUndefined()
    expect(parseCovers('99999')).toBeUndefined()
  })
  it('carte = plats actifs ; lieux récents sans doublon ; corrections appliquées', () => {
    expect(menuDishes([{ name: 'Vénus', active: true, kind: 'menu_item' }, { name: 'Chili', active: true, kind: 'preparation' }, { name: 'Ancien', active: false, kind: 'menu_item' }])).toEqual(['Vénus'])
    const a = rec('service_day', '2027-03-04T17:00:00.000Z', { service_date: '2027-03-04', location: 'Parking', dishes: ['Houston'] })
    const b = rec('service_day', '2027-03-05T17:00:00.000Z', { service_date: '2027-03-05', location: 'parking', dishes: [] })
    const c = rec('correction', '2027-03-05T18:00:00.000Z', { reason: 'Plat oublié', replacement: { service_date: '2027-03-05', location: 'Marché', dishes: ['Vénus'] } }, b.id)
    const days = buildServiceDays([a, b, c])
    expect(days.map((d) => d.payload.service_date)).toEqual(['2027-03-05', '2027-03-04'])
    expect(serviceDayOf(days, '2027-03-05')?.payload.location).toBe('Marché')
    expect(recentLocations(days)).toEqual(['Marché', 'Parking'])
    expect(servicesWithDish(days, 'venus').map((d) => d.payload.service_date)).toEqual(['2027-03-05'])
    expect(describeService(days[1].payload)).toBe('Parking · 1 plat')
  })
  it('semaine relue : un lundi', () => {
    expect(validatePayload('week_review', { week_start: '2026-12-07', issues: 0 }).ok).toBe(true)
    expect(validatePayload('week_review', { week_start: '2026-12-08', issues: 0 }).ok).toBe(false)
    expect(validatePayload('week_review', { week_start: '2026-12-07', issues: -1 }).ok).toBe(false)
  })
})

describe('je commence / je termine mon service', () => {
  const now = new Date('2027-03-04T17:30:00.000Z') // 18 h 30 à Paris
  const base: StepsInput = {
    now,
    timeZone: 'Europe/Paris',
    journalLocation: null,
    enclosures: [
      { name: 'Frigo 1', lastAt: '2027-03-04T17:10:00.000Z' },
      { name: 'Congélateur', lastAt: '2027-03-03T20:00:00.000Z' },
    ],
    checklists: [
      { checklist: { id: 'o', name: 'Ouverture', kind: 'opening', active: true }, lastAt: null },
      { checklist: { id: 'f', name: 'Fermeture', kind: 'closing', active: true }, lastAt: null },
    ],
    vats: [{ name: 'Friteuse', checkedToday: true }],
    thermometer: { never: false, overdue: 0, out: 0 },
    cleaningPending: ['Plancha'],
    expiredLabels: 2,
  }
  it('début : journal, frigos, checklist d’ouverture, huile ; thermomètre seulement si dû', () => {
    const s = serviceSteps('start', base)
    expect(s.map((x) => [x.id, x.done])).toEqual([
      ['journal', false],
      ['temperatures', false],
      ['checklist-o', false],
      ['oil', true],
    ])
    expect(s[1].detail).toContain('Congélateur')
    const s2 = serviceSteps('start', { ...base, journalLocation: 'Marché', thermometer: { never: true, overdue: 0, out: 0 } })
    expect(s2[0].done).toBe(true)
    expect(s2.at(-1)?.id).toBe('thermometer')
  })
  it('fin : checklist de fermeture, nettoyage, frigos relevés depuis moins de 3 h, produits périmés', () => {
    const s = serviceSteps('end', { ...base, now: new Date('2027-03-04T21:00:00.000Z') })
    expect(s.map((x) => [x.id, x.done])).toEqual([
      ['checklist-f', false],
      ['cleaning', false],
      ['temperatures-end', false],
      ['labels', false],
    ])
    const done = serviceSteps('end', {
      ...base,
      now: new Date('2027-03-04T21:00:00.000Z'),
      checklists: [{ checklist: { id: 'f', name: 'Fermeture', kind: 'closing', active: true }, lastAt: '2027-03-04T20:50:00.000Z' }],
      cleaningPending: [],
      enclosures: [{ name: 'Frigo 1', lastAt: '2027-03-04T20:40:00.000Z' }],
      expiredLabels: 0,
    })
    expect(done.every((x) => x.done)).toBe(true)
  })
})

describe('todayAndYesterday : changement d’heure', () => {
  it('le jour du passage à l’heure d’hiver (25 h), hier reste la veille', () => {
    // 26/10/2025 23:30 à Paris (UTC+1) = 22:30 UTC ; − 24 h retomberait sur le 26.
    const r = todayAndYesterday(new Date('2025-10-26T22:30:00Z'), 'Europe/Paris')
    expect(r).toEqual({ today: '2025-10-26', yesterday: '2025-10-25' })
  })
  it('le 1er du mois, hier est le dernier jour du mois précédent', () => {
    expect(todayAndYesterday(new Date('2027-03-01T10:00:00Z'), 'Europe/Paris').yesterday).toBe('2027-02-28')
  })
})
