// sync-pull : téléchargement incrémental des données de référence par un appareil.
import { DEFAULT_ALERT_SETTINGS, DEFAULT_THERMOMETER_SETTINGS } from '../../../shared/payloads.ts'
import { SHARED_RECORDS_DAYS, type SyncPullResponse, type SyncRecordsResponse } from '../../../shared/types.ts'
import { authenticateDevice } from './auth.ts'
import { HttpError, jsonResponse, withHttp, type HttpEnv } from './http.ts'
import type { PullRepo, RecordPosition } from './repo.ts'

/**
 * Recouvrement appliqué à `since` : une ligne modifiée par une transaction commencée avant le
 * `server_now` précédent mais validée après aurait un updated_at < since et serait perdue.
 * On renvoie donc un peu plus (les doublons sont sans effet côté app : remplacement par id).
 */
export const PULL_OVERLAP_MS = 5 * 60_000

export function parseSince(raw: string | null): Date | null {
  if (raw === null || raw.trim() === '') return null
  const d = new Date(raw.trim())
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'invalid_request', 'since : date ISO 8601 attendue')
  return d
}

export async function processPull(since: Date | null, repo: PullRepo, now: Date): Promise<SyncPullResponse> {
  const serverNow = now.toISOString() // capturé AVANT les lectures
  const from = since ? new Date(since.getTime() - PULL_OVERLAP_MS).toISOString() : null
  const [establishment, settings, staff, equipment, thresholds, suppliers, products, recipes, cleaningTasks, checklists, sensors, alerts] = await Promise.all([
    repo.getEstablishment(),
    repo.getSettings(),
    repo.listStaff(from),
    repo.listEquipment(from),
    repo.listThresholds(from),
    repo.listSuppliers(from),
    repo.listProducts(from),
    repo.listRecipes(from),
    repo.listCleaningTasks(from),
    repo.listChecklists(from),
    repo.listSensors(from),
    repo.listAlerts(from),
  ])
  if (!establishment || !settings) throw new HttpError(503, 'not_configured', 'établissement ou paramètres absents')

  const deleted: SyncPullResponse['deleted'] = []
  if (since) {
    for (const s of staff) if (!s.active) deleted.push({ table: 'staff', id: s.id })
    for (const e of equipment) if (!e.active) deleted.push({ table: 'equipment', id: e.id })
    for (const s of suppliers) if (!s.active) deleted.push({ table: 'suppliers', id: s.id })
    for (const p of products) if (!p.active) deleted.push({ table: 'products', id: p.id })
    for (const r of recipes) if (!r.active) deleted.push({ table: 'recipes', id: r.id })
    for (const t of cleaningTasks) if (!t.active) deleted.push({ table: 'cleaning_tasks', id: t.id })
    for (const c of checklists) if (!c.active) deleted.push({ table: 'checklists', id: c.id })
    for (const s of sensors) if (!s.active) deleted.push({ table: 'sensors', id: s.id })
  }
  return {
    server_now: serverNow,
    establishment: { id: establishment.id, name: establishment.name, timezone: establishment.timezone },
    staff: staff
      .filter((s) => s.active)
      .map((s) => ({
        id: s.id,
        display_name: s.display_name,
        role: s.role,
        active: s.active,
        pin_salt: s.pin_salt,
        pin_hash: s.pin_hash,
        updated_at: s.updated_at,
      })),
    equipment: equipment
      .filter((e) => e.active)
      .map((e) => ({ id: e.id, name: e.name, kind: e.kind, active: e.active, updated_at: e.updated_at })),
    thresholds: thresholds.map((t) => ({
      id: t.id,
      equipment_id: t.equipment_id,
      check_type: t.check_type,
      min_c: t.min_c,
      max_c: t.max_c,
      tolerance_minutes: t.tolerance_minutes,
      updated_at: t.updated_at,
    })),
    settings: {
      retention_years: settings.retention_years,
      auto_lock_minutes: settings.auto_lock_minutes,
      clock_suspect_minutes: settings.clock_suspect_minutes,
      email_alerts: settings.email_alerts,
      daily_check_times: [...settings.daily_check_times],
      missed_slot_carry_over: settings.missed_slot_carry_over ?? true,
      thaw_dlc_days: settings.thaw_dlc_days ?? 3,
      oil_polar_max: Number(settings.oil_polar_max ?? 25),
      oil_polar_warn: Number(settings.oil_polar_warn ?? 22),
      thermometer_tolerance_c: Number(settings.thermometer_tolerance_c ?? DEFAULT_THERMOMETER_SETTINGS.thermometer_tolerance_c),
      thermometer_check_days: settings.thermometer_check_days ?? DEFAULT_THERMOMETER_SETTINGS.thermometer_check_days,
      sensor_silent_minutes: settings.sensor_silent_minutes ?? DEFAULT_ALERT_SETTINGS.sensor_silent_minutes,
      alert_repeat_minutes: settings.alert_repeat_minutes ?? DEFAULT_ALERT_SETTINGS.alert_repeat_minutes,
      opening_date: settings.opening_date ?? null,
      service_days: settings.service_days ?? null,
      service_assistant: settings.service_assistant ?? true,
    },
    suppliers: suppliers
      .filter((s) => s.active)
      .map((s) => ({ id: s.id, name: s.name, phone: s.phone ?? null, email: s.email ?? null, active: s.active, updated_at: s.updated_at })),
    products: products
      .filter((p) => p.active)
      .map((p) => ({
        id: p.id,
        name: p.name,
        allergens: [...p.allergens],
        storage: p.storage,
        shelf_life_opened_hours: p.shelf_life_opened_hours ?? null,
        shelf_life_thawed_hours: p.shelf_life_thawed_hours ?? null,
        may_contain: [...(p.may_contain ?? [])],
        cook_min_c: p.cook_min_c ?? null,
        active: p.active,
        updated_at: p.updated_at,
      })),
    recipes: recipes
      .filter((r) => r.active)
      .map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind ?? 'preparation',
        category: r.category ?? null,
        ingredient_product_ids: [...r.ingredient_product_ids],
        ingredient_recipe_ids: [...(r.ingredient_recipe_ids ?? [])],
        extra_allergens: [...r.extra_allergens],
        may_contain: [...(r.may_contain ?? [])],
        storage: r.storage,
        shelf_life_hours: r.shelf_life_hours ?? null,
        active: r.active,
        updated_at: r.updated_at,
      })),
    cleaning_tasks: cleaningTasks
      .filter((t) => t.active)
      .map((t) => ({
        id: t.id,
        name: t.name,
        frequency: t.frequency,
        product: t.product ?? null,
        method: t.method ?? null,
        active: t.active,
        updated_at: t.updated_at,
      })),
    checklists: checklists
      .filter((c) => c.active)
      .map((c) => ({
        id: c.id,
        name: c.name,
        kind: c.kind,
        items: c.items.map((i) => ({ id: i.id, label: i.label, required: i.required })),
        active: c.active,
        updated_at: c.updated_at,
      })),
    // Capteurs actifs, sans jeton d'envoi (jamais lu par le dépôt).
    sensors: sensors
      .filter((s) => s.active)
      .map((s) => ({
        id: s.id,
        name: s.name,
        equipment_id: s.equipment_id,
        vendor: s.vendor,
        active: s.active,
        last_seen_at: s.last_seen_at ?? null,
        last_value_c: s.last_value_c ?? null,
        battery_percent: s.battery_percent ?? null,
        updated_at: s.updated_at,
      })),
    // Alertes ouvertes, et celles modifiées depuis since (résolues / prises en compte entre-temps).
    alerts: alerts.map((a) => ({
      id: a.id,
      kind: a.kind,
      equipment_id: a.equipment_id,
      sensor_id: a.sensor_id,
      related_record_id: a.related_record_id,
      message: a.message,
      opened_at: a.opened_at,
      resolved_at: a.resolved_at,
      acknowledged_at: a.acknowledged_at,
      last_notified_at: a.last_notified_at,
    })),
    deleted,
  }
}

/** Saisies par page (environ 0,5 Mo au plus). */
export const RECORDS_PAGE = 500

const CURSOR_RE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2}))\|([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/

export function parseCursor(raw: string | null): RecordPosition | null {
  if (raw === null || raw === '') return null
  const m = CURSOR_RE.exec(raw)
  if (!m || Number.isNaN(Date.parse(m[1]))) throw new HttpError(400, 'invalid_request', 'cursor invalide')
  return { server_time: m[1], id: m[2] }
}

/** Une page des saisies des autres appareils. */
export async function processRecordsPull(
  deviceId: string,
  since: Date | null,
  after: RecordPosition | null,
  repo: PullRepo,
  now: Date,
  pageSize = RECORDS_PAGE,
): Promise<SyncRecordsResponse> {
  const oldest = now.getTime() - SHARED_RECORDS_DAYS * 86_400_000
  const from = new Date(since ? Math.max(since.getTime() - PULL_OVERLAP_MS, oldest) : oldest).toISOString()
  const rows = await repo.listRecordsFromOthers(deviceId, from, after, pageSize)
  const last = rows[rows.length - 1]
  return {
    server_now: now.toISOString(),
    records: rows.map((r) => r.record),
    next_cursor: last && rows.length === pageSize ? `${last.position}|${last.record.id}` : null,
  }
}

export interface SyncPullDeps extends HttpEnv {
  repo: PullRepo
}

export function createSyncPullHandler(deps: SyncPullDeps): (req: Request) => Promise<Response> {
  return withHttp('sync-pull', ['GET'], deps, async (req, ctx) => {
    const device = await authenticateDevice(req, deps.repo, ctx.logger)
    const params = new URL(req.url).searchParams
    if (params.get('records') === '1') {
      const page = await processRecordsPull(device.id, parseSince(params.get('records_since')), parseCursor(params.get('cursor')), deps.repo, ctx.now())
      ctx.logger.log('info', 'sync_pull_records', { device_id: device.id, records: page.records.length, more: page.next_cursor !== null })
      return jsonResponse(200, page)
    }
    const since = parseSince(params.get('since'))
    const res = await processPull(since, deps.repo, ctx.now())
    await deps.repo.touchDevice(device.id, ctx.now().toISOString())
    ctx.logger.log('info', 'sync_pull', {
      device_id: device.id,
      since: since?.toISOString() ?? null,
      staff: res.staff.length,
      equipment: res.equipment.length,
      thresholds: res.thresholds.length,
      suppliers: res.suppliers.length,
      products: res.products.length,
      recipes: res.recipes.length,
      cleaning_tasks: res.cleaning_tasks.length,
      checklists: res.checklists.length,
      sensors: res.sensors.length,
      alerts: res.alerts.length,
      deleted: res.deleted.length,
    })
    return jsonResponse(200, res)
  })
}
