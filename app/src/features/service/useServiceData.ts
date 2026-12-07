import { useCallback, useEffect, useState } from 'react'
import type { Recipe } from '../../../../shared/payloads.ts'
import type { StaffMember } from '../../../../shared/types.ts'
import { useCore } from '../../ui/CoreContext.tsx'
import { DEFAULT_TIMEZONE } from '../temperatures/schedule.ts'
import { buildServiceDays, SERVICE_HISTORY_DAYS, SERVICE_RECORD_TYPES, type ServiceDayEntry } from './model.ts'

export interface ServiceData {
  timeZone: string
  staff: StaffMember[]
  recipes: Recipe[]
  days: ServiceDayEntry[]
}

/** Journaux du service (≈ 400 jours) et recettes ; rechargés à chaque changement de synchro. */
export function useServiceData() {
  const core = useCore()
  const [data, setData] = useState<ServiceData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const since = new Date(Date.now() - (SERVICE_HISTORY_DAYS + 2) * 86_400_000).toISOString()
      const [establishment, staff, recipes, ...lists] = await Promise.all([
        core.getEstablishment(),
        core.listStaff(),
        core.listRecipes().catch(() => []),
        ...SERVICE_RECORD_TYPES.map((type) => core.listRecords({ type, since })),
      ])
      setData({ timeZone: establishment?.timezone || DEFAULT_TIMEZONE, staff, recipes, days: buildServiceDays(lists.flat()) })
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [core])

  useEffect(() => {
    void reload()
    return core.onSyncStatusChange(() => {
      void reload()
    })
  }, [core, reload])

  return { data, error, reload }
}
