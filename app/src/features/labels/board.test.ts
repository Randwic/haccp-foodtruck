import { describe, expect, it } from 'vitest'
import { fromBoardData, isPublicAllergenPath, publicAllergenUrl, sameBoard, toBoardData } from './board.ts'

describe('tableau des allergènes publié (QR code)', () => {
  const groups = [{ title: 'Croq’Brioche', rows: [{ name: 'Comète', allergens: ['gluten', 'lait'] as const, traces: ['moutarde'] as const }] }]
  it('copie publiée relue à l’identique', () => {
    const data = toBoardData(groups as never, 'Mis à jour le 07/12/2026', 'Space Diner')
    const back = fromBoardData(JSON.parse(JSON.stringify(data)))
    expect(back?.groups).toEqual(groups)
    expect(back?.establishmentName).toBe('Space Diner')
    expect(sameBoard(data, toBoardData(groups as never, 'autre date', 'Space Diner'))).toBe(true)
  })
  it('valeurs inconnues écartées, données illisibles refusées', () => {
    expect(fromBoardData({ groups: [{ title: 'X', rows: [{ name: 'Plat', allergens: ['gluten', 'poison'], traces: 'non' }] }] })?.groups).toEqual([
      { title: 'X', rows: [{ name: 'Plat', allergens: ['gluten'], traces: [] }] },
    ])
    expect(fromBoardData(null)).toBeNull()
    expect(fromBoardData({ groups: 'x' })).toBeNull()
  })
  it('adresse publique', () => {
    expect(publicAllergenUrl('https://exemple.dev/')).toBe('https://exemple.dev/allergenes')
    expect(isPublicAllergenPath('/allergenes/')).toBe(true)
    expect(isPublicAllergenPath('/')).toBe(false)
  })
})
