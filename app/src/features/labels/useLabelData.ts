import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Product, Recipe } from '../../../../shared/payloads.ts'
import type { StaffMember } from '../../../../shared/types.ts'
import { useCore } from '../../ui/CoreContext.tsx'
import { useNow } from '../../ui/hooks/useNow.ts'
import { buildThawBatches, type ThawBatch } from '../processes/entries.ts'
import { buildReceptions, buildWastes, type ReceptionEntry } from '../reception/model.ts'
import { DEFAULT_TIMEZONE } from '../temperatures/schedule.ts'
import { getConsumed } from './labelSettings.ts'
import { buildLabels, dueItems, LABEL_RECEPTION_DAYS, LABEL_RECORD_TYPES, summarizeDue, usedLabelIds, type DueSummary, type LabelEntry } from './model.ts'

/** Étiquettes suivies : imprimées depuis 32 jours, ou dont la date limite n'est pas passée depuis plus de 32 jours. */
export const LABEL_LOAD_DAYS = 32
/** Une étiquette peut aller jusqu'à 3 ans (date du fabricant) : elle est relue jusqu'à son échéance, avec ses pertes et corrections. */
const LABEL_LIFE_DAYS = 3 * 366 + LABEL_LOAD_DAYS
export const LABEL_HISTORY_DAYS = 7
const LOAD_DAYS: Record<(typeof LABEL_RECORD_TYPES)[number], number> = {
  label_printed: LABEL_LIFE_DAYS,
  label_used: LABEL_LIFE_DAYS,
  waste: LABEL_LIFE_DAYS,
  correction: LABEL_LIFE_DAYS,
  reception: LABEL_RECEPTION_DAYS,
  thawing: LABEL_LOAD_DAYS,
}

export interface LabelData {
  timeZone: string
  /** Produits et recettes, désactivés compris (nom des anciennes étiquettes) ; trier sur `active` pour proposer. */
  products: Product[]
  recipes: Recipe[]
  staff: StaffMember[]
  labels: LabelEntry[]
  /** Étiquettes déclarées « épuisées » au registre. */
  used: Set<string>
  /** Toutes les étiquettes d'ouverture relues (au moins la période des achats) : un achat déjà ouvert n'est plus proposé. */
  openingLabels: LabelEntry[]
  receptions: ReceptionEntry[]
  thaws: ThawBatch[]
}

/** Références + registre du module ; rechargés à chaque changement de synchro. */
export function useLabelData() {
  const core = useCore()
  const [data, setData] = useState<LabelData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
      const [products, recipes, staff, establishment, ...lists] = await Promise.all([
        core.listProducts({ includeInactive: true }),
        core.listRecipes({ includeInactive: true }),
        core.listStaff(),
        core.getEstablishment(),
        ...LABEL_RECORD_TYPES.map((type) => core.listRecords({ type, since: daysAgo(LOAD_DAYS[type]) })),
      ])
      const records = lists.flat()
      const wastes = buildWastes(records)
      const allLabels = buildLabels(records, wastes)
      const sinceMs = Date.parse(daysAgo(LABEL_LOAD_DAYS))
      setData({
        timeZone: establishment?.timezone || DEFAULT_TIMEZONE,
        products,
        recipes,
        staff,
        labels: allLabels.filter((l) => Date.parse(l.time) >= sinceMs || Date.parse(l.payload.dlc_at) >= sinceMs),
        used: usedLabelIds(records),
        openingLabels: allLabels.filter((l) => l.payload.kind === 'opened'),
        receptions: buildReceptions(records),
        thaws: buildThawBatches(records),
      })
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [core])

  useEffect(() => {
    void reload()
    // Une synchro envoie plusieurs signaux d'affilée : une seule relecture pour tous.
    let timer: ReturnType<typeof setTimeout> | null = null
    const off = core.onSyncStatusChange(() => {
      timer ??= setTimeout(() => {
        timer = null
        void reload()
      }, 300)
    })
    return () => {
      off()
      if (timer) clearTimeout(timer)
    }
  }, [core, reload])

  return { data, error, reload }
}

/** Données + échéances (accueil, écran du module). */
export function useLabelStatus(tickMs = 60_000) {
  const { data, error, reload } = useLabelData()
  const now = useNow(tickMs)
  const due = useMemo(() => {
    return data ? dueItems(data.labels, now, data.timeZone, new Set([...data.used, ...getConsumed()])) : null
  }, [data, now])
  const summary = useMemo<DueSummary | null>(() => (due ? summarizeDue(due) : null), [due])
  return { data, error, reload, now, due, summary }
}
