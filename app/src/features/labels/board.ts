// Tableau des allergènes publié pour les clients (lot 10) : le gérant publie l'état actuel du tableau ; la
// page publique /allergenes (ouverte par le QR code du comptoir) lit cette copie, sans connexion ni compte.
// Fonctions pures, testées dans board.test.ts.
import { ALLERGENS, type Allergen } from '../../../../shared/payloads.ts'
import type { AllergenBoardData } from '../../manager/api.ts'
import type { AllergenTableGroup } from './allergenTable.ts'

export const PUBLIC_ALLERGEN_PATH = '/allergenes'

export const isPublicAllergenPath = (pathname: string) => pathname.replace(/\/+$/, '') === PUBLIC_ALLERGEN_PATH

/** Adresse encodée dans le QR code (même site que l'app). */
export const publicAllergenUrl = (origin: string) => `${origin.replace(/\/+$/, '')}${PUBLIC_ALLERGEN_PATH}`

export function toBoardData(groups: readonly AllergenTableGroup[], updatedLabel: string, establishmentName: string): AllergenBoardData {
  return {
    establishment_name: establishmentName,
    updated_label: updatedLabel,
    groups: groups.map((g) => ({ title: g.title, rows: g.rows.map((r) => ({ name: r.name, allergens: [...r.allergens], traces: [...r.traces] })) })),
  }
}

const known = (list: unknown): Allergen[] => (Array.isArray(list) ? ALLERGENS.filter((a) => list.includes(a)) : [])
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Copie publiée → groupes affichables (valeurs inconnues écartées : la page publique ne fait confiance à rien). */
export function fromBoardData(data: unknown): { groups: AllergenTableGroup[]; updatedLabel: string; establishmentName: string } | null {
  if (!isObj(data) || !Array.isArray(data.groups)) return null
  const groups: AllergenTableGroup[] = []
  for (const g of data.groups) {
    if (!isObj(g) || typeof g.title !== 'string' || !Array.isArray(g.rows)) continue
    const rows = g.rows.filter(isObj).filter((r) => typeof r.name === 'string').map((r) => ({ name: String(r.name), allergens: known(r.allergens), traces: known(r.traces) }))
    if (rows.length) groups.push({ title: g.title, rows })
  }
  return {
    groups,
    updatedLabel: typeof data.updated_label === 'string' ? data.updated_label : '',
    establishmentName: typeof data.establishment_name === 'string' ? data.establishment_name : '',
  }
}

/** La copie publiée correspond-elle au tableau actuel (plats et allergènes) ? */
export function sameBoard(a: AllergenBoardData, b: AllergenBoardData): boolean {
  return JSON.stringify(a.groups) === JSON.stringify(b.groups)
}
