// Données de démonstration du lot 10 (?demo=unlocked&journal=demo) : journaux des derniers jeudis,
// vendredis et samedis. Uniquement avec le core factice : jamais dans le vrai registre.
import type { FakeRecordSeed } from '../../ui/fakeCore.ts'
import { addDays, localDateOf, zonedTimeToDate } from '../temperatures/schedule.ts'

const TZ = 'Europe/Paris'
const PLACES = ['Marché de Lisieux', 'Parking du stade', 'Fête de la Saint-Martin']
const CARTE = ['Comète', 'Houston', 'Supernova', 'Vénus', 'Menu enfant (nuggets, frites, ketchup, compote)']

export function demoServiceRecords(now: Date): FakeRecordSeed[] {
  const today = localDateOf(now, TZ)
  const seeds: FakeRecordSeed[] = []
  let n = 0
  for (let back = 1; back <= 30; back++) {
    const d = addDays(today, -back)
    const wd = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()
    if (wd < 4 || wd > 6) continue // jeudi, vendredi, samedi
    const day = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
    const dishes = back % 7 === 1 ? [...CARTE, 'Croque brioche du mois'] : CARTE.slice(0, 4)
    seeds.push({
      id: `5e7d0000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      type: 'service_day',
      author_id: 'staff-gerant',
      device_time: zonedTimeToDate(d, 18, 5, TZ).toISOString(),
      payload: { service_date: day, location: PLACES[back % PLACES.length], dishes, covers: 30 + ((back * 7) % 40) },
    })
  }
  return seeds
}
