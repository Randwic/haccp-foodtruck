// Implémentation Supabase de ManagerApi : Edge Functions (bootstrap, device-enroll) + supabase-js (REST/RLS).
// Seule la clé publique « anon » est utilisée ; les droits viennent de la session du gérant (RLS is_manager()).
import { normalizeServiceDays } from '../../../shared/serviceDays.ts'
import { publicKeyHeaders } from '../core/supabaseKey.ts'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { DeviceEnrollResponse, Equipment, Threshold } from '../../../shared/types.ts'
import { DOCUMENT_BUCKET, PHOTO_BUCKET, type Checklist, type CleaningTask, type DocumentRef, type IntegrityReport, type Product, type Recipe, type Supplier } from '../../../shared/payloads.ts'
import { ManagerError, MESSAGES, type ManagedDevice, type ManagedStaff, type ManagerApi, type ManagerSettings, type PublishedAllergenBoard, type RegistryRecord, type StaffAuditEntry } from './api.ts'
import {
  documentFileError,
  documentMime,
  documentPath,
  normalizeChecklistInput,
  normalizeCleaningTaskInput,
  normalizeDocumentInput,
  normalizeProductInput,
  normalizeRecipeInput,
  normalizeSupplierInput,
  oilSettingsError,
  thermometerSettingsError,
  openingDateError,
  serviceDaysError,
} from './helpers.ts'

export interface SupabaseManagerOptions {
  url: string
  anonKey: string
  /** Délai max d'un appel de fonction (défaut 20 s). */
  timeoutMs?: number
  fetchImpl?: typeof fetch
  /** Client déjà construit (tests). */
  client?: SupabaseClient
}

const EQUIPMENT_COLS = 'id,name,kind,active,updated_at'
const THRESHOLD_COLS = 'id,equipment_id,check_type,min_c,max_c,tolerance_minutes,updated_at'
const STAFF_COLS = 'id,display_name,role,active,updated_at,created_at,deactivated_at,privacy_notice_on,forgotten_at'
const SUPPLIER_COLS = 'id,name,phone,email,active,updated_at'
const PRODUCT_COLS = 'id,name,allergens,storage,shelf_life_opened_hours,shelf_life_thawed_hours,may_contain,cook_min_c,active,updated_at'
const RECIPE_COLS = 'id,name,kind,category,ingredient_product_ids,ingredient_recipe_ids,extra_allergens,may_contain,storage,shelf_life_hours,active,updated_at'
const CLEANING_COLS = 'id,name,frequency,product,method,active,updated_at'
const CHECKLIST_COLS = 'id,name,kind,items,active,updated_at'
const DOCUMENT_COLS = 'id,title,category,file_path,mime_type,size_bytes,issued_on,valid_until,notes,active,updated_at'
const RECORD_COLS = 'id,type,payload,author_id,device_id,device_seq,device_time,prev_hash,hash,supersedes_id,server_time,clock_suspect,quarantine_reason'
/** Lignes par page de lecture du registre (max_rows de PostgREST). */
const REGISTRY_PAGE = 1000

/** Sous-ensemble du constructeur de requêtes PostgREST utilisé pour lire le registre. */
interface RegistryQuery extends PromiseLike<{ data: RegistryRecord[] | null; error: PgError | null; status?: number }> {
  gte(column: string, value: string): RegistryQuery
  lte(column: string, value: string): RegistryQuery
  gt(column: string, value: string): RegistryQuery
  in(column: string, values: readonly string[]): RegistryQuery
  order(column: string): RegistryQuery
  range(from: number, to: number): RegistryQuery
}

/** timestamptz relu (`…+00:00`) → ISO canonique `…Z` avec millisecondes (comme sur l'appareil). */
function isoUtc(v: string): string {
  const t = new Date(v)
  return Number.isNaN(t.getTime()) ? v : t.toISOString()
}
function toRegistryRecord(r: RegistryRecord): RegistryRecord {
  return { ...r, device_seq: Number(r.device_seq), device_time: isoUtc(r.device_time), server_time: isoUtc(r.server_time), clock_suspect: Boolean(r.clock_suspect), quarantine_reason: r.quarantine_reason ?? null }
}

interface PgError {
  message: string
  code?: string
  status?: number
}

/** Traduit une erreur PostgREST / réseau en ManagerError lisible. */
function fromPg(e: PgError | null, status?: number): ManagerError {
  const st = e?.status ?? status ?? null
  const msg = e?.message ?? ''
  if (/fetch|network|Failed to fetch|NetworkError|Load failed/i.test(msg) && !st) return new ManagerError('network', MESSAGES.network)
  if (st === 401 || e?.code === 'PGRST301' || /JWT/i.test(msg)) return new ManagerError('unauthorized', MESSAGES.unauthorized, st)
  if (st === 403 || e?.code === '42501') return new ManagerError('forbidden', MESSAGES.forbidden, st)
  if (st === 429) return new ManagerError('rate_limited', MESSAGES.rate_limited, st)
  if (e?.code === '23505') return new ManagerError('validation', 'Cette valeur existe déjà.', st)
  if (e?.code?.startsWith('23') || e?.code?.startsWith('22')) return new ManagerError('validation', 'Valeur refusée par le serveur : vérifiez la saisie.', st)
  if (st !== null && st >= 500) return new ManagerError('server', MESSAGES.server, st)
  return new ManagerError('server', msg ? `Erreur du serveur : ${msg}` : MESSAGES.server, st)
}

const VALIDATION_MESSAGES: Record<string, string> = {
  password_too_short: 'Le mot de passe doit comporter au moins 12 caractères.',
  password_too_long: 'Le mot de passe est trop long (72 octets au maximum).',
  weak_password: 'Mot de passe refusé car trop faible : choisissez-en un plus long ou moins courant.',
  invalid_email: 'Adresse email invalide.',
  email_exists: 'Un compte existe déjà avec cet email.',
  invalid_pin: 'Code PIN invalide.',
  invalid_request: 'Requête invalide : vérifiez les informations saisies.',
  invalid_json: 'Requête invalide : vérifiez les informations saisies.',
}

export function createSupabaseManagerApi(opts: SupabaseManagerOptions): ManagerApi {
  const base = opts.url.replace(/\/+$/, '')
  const timeoutMs = opts.timeoutMs ?? 20_000
  const doFetch: typeof fetch = opts.fetchImpl ?? ((i, init) => fetch(i, init))
  const sb: SupabaseClient =
    opts.client ??
    createClient(base, opts.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'haccp-manager-auth' },
    })

  async function accessToken(): Promise<string> {
    const { data } = await sb.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new ManagerError('unauthorized', MESSAGES.unauthorized)
    return token
  }

  async function callFunction<T>(name: string, init: { method: 'GET' | 'POST'; body?: unknown; auth?: boolean }): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = publicKeyHeaders(opts.anonKey)
    if (init.auth) headers.Authorization = `Bearer ${await accessToken()}`
    if (init.body !== undefined) headers['Content-Type'] = 'application/json'
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response
    try {
      res = await doFetch(`${base}/functions/v1/${name}`, {
        method: init.method,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: controller.signal,
      })
    } catch {
      throw new ManagerError('network', MESSAGES.network)
    } finally {
      clearTimeout(timer)
    }
    let data: unknown = null
    try {
      data = await res.json()
    } catch {
      data = null
    }
    if (res.ok) return { status: res.status, data: data as T }
    const err = (data && typeof data === 'object' ? (data as { error?: string; detail?: string }) : {}) ?? {}
    if (res.status === 409) throw new ManagerError('already_bootstrapped', MESSAGES.already_bootstrapped, 409)
    if (res.status === 429) {
      const msg = err.error === 'too_many_attempts' ? 'Trop de tentatives, réessayez dans 15 minutes.' : MESSAGES.rate_limited
      throw new ManagerError('rate_limited', msg, 429)
    }
    if (res.status === 401) throw new ManagerError('unauthorized', MESSAGES.unauthorized, 401)
    if (res.status === 403) throw new ManagerError('forbidden', MESSAGES.forbidden, 403)
    if (res.status === 413) throw new ManagerError('validation', 'Données trop volumineuses.', 413)
    if (res.status === 400 || res.status === 422) {
      const known = err.error ? VALIDATION_MESSAGES[err.error] : undefined
      throw new ManagerError('validation', known ?? `Données refusées${err.detail ? ` : ${err.detail}` : err.error ? ` (${err.error})` : ''}.`, 400)
    }
    throw new ManagerError('server', MESSAGES.server, res.status)
  }

  async function run<T>(p: PromiseLike<{ data: T | null; error: PgError | null; status?: number }>): Promise<T> {
    let r: { data: T | null; error: PgError | null; status?: number }
    try {
      r = await p
    } catch {
      throw new ManagerError('network', MESSAGES.network)
    }
    if (r.error) throw fromPg({ ...r.error, status: r.status ?? r.error.status }, r.status)
    if (r.data === null) throw new ManagerError('forbidden', MESSAGES.forbidden, r.status ?? null)
    return r.data
  }

  return {
    mode: 'supabase',

    async getBootstrapStatus() {
      const { data } = await callFunction<{ needs_bootstrap: boolean; establishment_name: string }>('bootstrap-status', { method: 'GET' })
      return { needs_bootstrap: Boolean(data?.needs_bootstrap), establishment_name: data?.establishment_name ?? '' }
    },

    async bootstrap(input) {
      const { data } = await callFunction<{ ok: boolean; staff_id: string }>('bootstrap-manager', { method: 'POST', body: input })
      return { staff_id: data.staff_id }
    },

    async signIn(email, password) {
      let res
      try {
        res = await sb.auth.signInWithPassword({ email: email.trim(), password })
      } catch {
        throw new ManagerError('network', MESSAGES.network)
      }
      const e = res.error as (Error & { status?: number; code?: string; name?: string }) | null
      if (!e) return
      if (e.name === 'AuthRetryableFetchError' || (!e.status && /fetch/i.test(e.message))) throw new ManagerError('network', MESSAGES.network)
      if (e.status === 429 || e.code === 'over_request_rate_limit') throw new ManagerError('rate_limited', MESSAGES.rate_limited, 429)
      if (e.code === 'email_not_confirmed') throw new ManagerError('invalid_credentials', 'Adresse email non confirmée.', e.status ?? null)
      if (e.status === 400 || e.code === 'invalid_credentials') throw new ManagerError('invalid_credentials', MESSAGES.invalid_credentials, 400)
      if ((e.status ?? 0) >= 500) throw new ManagerError('server', MESSAGES.server, e.status ?? null)
      throw new ManagerError('server', `Connexion impossible : ${e.message}`, e.status ?? null)
    },

    async signOut() {
      try {
        await sb.auth.signOut({ scope: 'local' })
      } catch {
        /* session locale effacée quoi qu'il arrive */
      }
    },

    async requestPasswordReset(email) {
      let res
      try {
        res = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${location.origin}/` })
      } catch {
        throw new ManagerError('network', MESSAGES.network)
      }
      const e = res.error as (Error & { status?: number; code?: string }) | null
      if (!e) return
      if (e.status === 429 || e.code === 'over_email_send_rate_limit' || e.code === 'over_request_rate_limit') {
        throw new ManagerError('rate_limited', 'Trop de demandes d’e-mail. Réessayez dans une heure.', 429)
      }
      if (!e.status || /fetch/i.test(e.message)) throw new ManagerError('network', MESSAGES.network)
      throw new ManagerError('server', MESSAGES.server, e.status ?? null)
    },

    async completePasswordReset(newPassword) {
      const { data } = await sb.auth.getSession()
      if (!data.session) throw new ManagerError('unauthorized', 'Le lien a expiré ou a déjà servi. Demandez un nouvel e-mail depuis l’écran de connexion gérant.')
      let res
      try {
        res = await sb.auth.updateUser({ password: newPassword })
      } catch {
        throw new ManagerError('network', MESSAGES.network)
      }
      const e = res.error as (Error & { status?: number; code?: string }) | null
      if (!e) {
        // Ce navigateur (souvent Safari, ouvert depuis l'e-mail) ne garde pas de session gérant.
        await sb.auth.signOut({ scope: 'local' }).catch(() => {})
        return
      }
      if (e.code === 'same_password') throw new ManagerError('validation', 'Choisissez un mot de passe différent de l’ancien.', 422)
      if (e.code === 'weak_password') throw new ManagerError('validation', 'Mot de passe trop faible : au moins 12 caractères.', 422)
      if (e.status === 401 || e.status === 403) throw new ManagerError('unauthorized', 'Le lien a expiré. Demandez un nouvel e-mail depuis l’écran de connexion gérant.', e.status)
      throw new ManagerError('server', `Changement impossible : ${e.message}`, e.status ?? null)
    },

    async sessionEmail() {
      const { data } = await sb.auth.getSession()
      const s = data.session
      if (!s) return null
      // Jeton expiré et pas renouvelable hors-ligne : la prochaine requête dira « unauthorized ».
      return s.user?.email ?? ''
    },

    async enrollDevice(name) {
      const { data } = await callFunction<DeviceEnrollResponse>('device-enroll', { method: 'POST', body: { name }, auth: true })
      if (!data?.device_id || !data?.device_token) throw new ManagerError('server', MESSAGES.server)
      return data
    },

    async listEquipment() {
      return run<Equipment[]>(sb.from('equipment').select(EQUIPMENT_COLS).order('name'))
    },
    async addEquipment({ name, kind }) {
      return run<Equipment>(sb.from('equipment').insert({ name: name.trim(), kind }).select(EQUIPMENT_COLS).single())
    },
    async updateEquipment(id, patch) {
      const p: Record<string, unknown> = {}
      if (patch.name !== undefined) p.name = patch.name.trim()
      if (patch.active !== undefined) p.active = patch.active
      return run<Equipment>(sb.from('equipment').update(p).eq('id', id).select(EQUIPMENT_COLS).single())
    },

    async listThresholds() {
      const rows = await run<Threshold[]>(sb.from('thresholds').select(THRESHOLD_COLS))
      return rows.map((t) => ({ ...t, min_c: t.min_c === null ? null : Number(t.min_c), max_c: t.max_c === null ? null : Number(t.max_c) }))
    },
    async saveThreshold(input) {
      const t = await run<Threshold>(
        sb.from('thresholds').upsert(input, { onConflict: 'equipment_id,check_type' }).select(THRESHOLD_COLS).single(),
      )
      return { ...t, min_c: t.min_c === null ? null : Number(t.min_c), max_c: t.max_c === null ? null : Number(t.max_c) }
    },

    async listStaff() {
      return run<ManagedStaff[]>(sb.from('staff').select(STAFF_COLS).order('display_name'))
    },
    async addStaff(input) {
      return run<ManagedStaff>(sb.from('staff').insert({ ...input, display_name: input.display_name.trim() }).select(STAFF_COLS).single())
    },
    async updateStaff(id, patch) {
      const p: Record<string, unknown> = { ...patch }
      if (patch.display_name !== undefined) p.display_name = patch.display_name.trim()
      return run<ManagedStaff>(sb.from('staff').update(p).eq('id', id).select(STAFF_COLS).single())
    },

    async getSettings(): Promise<ManagerSettings> {
      const [e, s] = await Promise.all([
        run<{ name: string }>(sb.from('establishment').select('name').limit(1).single()),
        run<{
          auto_lock_minutes: number
          daily_check_times: string[] | null
          missed_slot_carry_over: boolean | null
          thaw_dlc_days: number | null
          oil_polar_max: number | string | null
          oil_polar_warn: number | string | null
          thermometer_tolerance_c?: number | string | null
          thermometer_check_days?: number | null
          opening_date?: string | null
          service_days?: number[] | null
          service_assistant?: boolean | null
        }>(
          sb
            .from('settings')
            .select('auto_lock_minutes, daily_check_times, missed_slot_carry_over, thaw_dlc_days, oil_polar_max, oil_polar_warn, thermometer_tolerance_c, thermometer_check_days, opening_date, service_days, service_assistant')
            .eq('id', 1)
            .single(),
        ),
      ])
      // Colonne time[] ou text[] : Postgres peut renvoyer « 08:00:00 », on garde HH:MM.
      const times = (s.daily_check_times ?? []).map((t) => String(t).slice(0, 5)).sort()
      return {
        establishment_name: e.name,
        auto_lock_minutes: s.auto_lock_minutes,
        daily_check_times: times,
        missed_slot_carry_over: s.missed_slot_carry_over ?? true,
        thaw_dlc_days: s.thaw_dlc_days ?? 3,
        // numeric(4,1) : PostgREST peut renvoyer une chaîne.
        oil_polar_max: s.oil_polar_max === null || s.oil_polar_max === undefined ? 25 : Number(s.oil_polar_max),
        oil_polar_warn: s.oil_polar_warn === null || s.oil_polar_warn === undefined ? 22 : Number(s.oil_polar_warn),
        thermometer_tolerance_c: s.thermometer_tolerance_c === null || s.thermometer_tolerance_c === undefined ? 1 : Number(s.thermometer_tolerance_c),
        thermometer_check_days: s.thermometer_check_days ?? 30,
        opening_date: s.opening_date ?? null,
        service_days: normalizeServiceDays(s.service_days),
        service_assistant: s.service_assistant ?? true,
      }
    },
    async saveSettings(patch) {
      if (patch.establishment_name !== undefined) {
        const e = await run<{ id: string }>(sb.from('establishment').select('id').limit(1).single())
        await run(sb.from('establishment').update({ name: patch.establishment_name.trim() }).eq('id', e.id).select('id').single())
      }
      const settingsPatch: Record<string, unknown> = {}
      if (patch.auto_lock_minutes !== undefined) settingsPatch.auto_lock_minutes = patch.auto_lock_minutes
      if (patch.daily_check_times !== undefined) settingsPatch.daily_check_times = [...patch.daily_check_times].sort()
      if (patch.missed_slot_carry_over !== undefined) settingsPatch.missed_slot_carry_over = patch.missed_slot_carry_over
      if (patch.thaw_dlc_days !== undefined) settingsPatch.thaw_dlc_days = patch.thaw_dlc_days
      if (patch.oil_polar_max !== undefined || patch.oil_polar_warn !== undefined) {
        const current = patch.oil_polar_max === undefined || patch.oil_polar_warn === undefined ? await this.getSettings() : null
        const max = patch.oil_polar_max ?? current!.oil_polar_max
        const warn = patch.oil_polar_warn ?? current!.oil_polar_warn
        const e = oilSettingsError(max, warn)
        if (e) throw new ManagerError('validation', e, 400)
        settingsPatch.oil_polar_max = max
        settingsPatch.oil_polar_warn = warn
      }
      if (patch.thermometer_tolerance_c !== undefined || patch.thermometer_check_days !== undefined) {
        const e = thermometerSettingsError(patch)
        if (e) throw new ManagerError('validation', e, 400)
        if (patch.thermometer_tolerance_c !== undefined) settingsPatch.thermometer_tolerance_c = patch.thermometer_tolerance_c
        if (patch.thermometer_check_days !== undefined) settingsPatch.thermometer_check_days = patch.thermometer_check_days
      }
      if (patch.opening_date !== undefined) {
        const e = openingDateError(patch.opening_date)
        if (e) throw new ManagerError('validation', e, 400)
        settingsPatch.opening_date = patch.opening_date
      }
      if (patch.service_days !== undefined) {
        const e = serviceDaysError(patch.service_days)
        if (e) throw new ManagerError('validation', e, 400)
        settingsPatch.service_days = normalizeServiceDays(patch.service_days)
      }
      if (patch.service_assistant !== undefined) settingsPatch.service_assistant = patch.service_assistant
      if (Object.keys(settingsPatch).length > 0) {
        await run(sb.from('settings').update(settingsPatch).eq('id', 1).select('id').single())
      }
      return this.getSettings()
    },

    async listSuppliers() {
      return run<Supplier[]>(sb.from('suppliers').select(SUPPLIER_COLS).order('name'))
    },
    async addSupplier(input) {
      const n = normalizeSupplierInput({ name: input.name, phone: input.phone ?? null, email: input.email ?? null })
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      return run<Supplier>(sb.from('suppliers').insert(n.value).select(SUPPLIER_COLS).single())
    },
    async updateSupplier(id, patch) {
      const { active, ...fields } = patch
      const n = normalizeSupplierInput(fields)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const p: Record<string, unknown> = { ...n.value }
      if (active !== undefined) p.active = active
      return run<Supplier>(sb.from('suppliers').update(p).eq('id', id).select(SUPPLIER_COLS).single())
    },

    // Produits / recettes : RLS gérant ; la base refuse la suppression et un ingrédient inconnu.
    async listProducts() {
      return run<Product[]>(sb.from('products').select(PRODUCT_COLS).order('name'))
    },
    async addProduct(input) {
      const n = normalizeProductInput(input)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      return run<Product>(sb.from('products').insert(n.value).select(PRODUCT_COLS).single())
    },
    async updateProduct(id, patch) {
      const { active, ...fields } = patch
      const n = normalizeProductInput(fields)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const p: Record<string, unknown> = { ...n.value }
      if (active !== undefined) p.active = active
      return run<Product>(sb.from('products').update(p).eq('id', id).select(PRODUCT_COLS).single())
    },
    async listRecipes() {
      return run<Recipe[]>(sb.from('recipes').select(RECIPE_COLS).order('name'))
    },
    async addRecipe(input) {
      const n = normalizeRecipeInput(input)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      return run<Recipe>(sb.from('recipes').insert(n.value).select(RECIPE_COLS).single())
    },
    async updateRecipe(id, patch) {
      const { active, ...fields } = patch
      const n = normalizeRecipeInput(fields)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const p: Record<string, unknown> = { ...n.value }
      if (active !== undefined) p.active = active
      return run<Recipe>(sb.from('recipes').update(p).eq('id', id).select(RECIPE_COLS).single())
    },

    // Plan de nettoyage / checklists (lot 5) : RLS gérant ; la base refuse la suppression et des points invalides.
    async listCleaningTasks() {
      return run<CleaningTask[]>(sb.from('cleaning_tasks').select(CLEANING_COLS).order('name'))
    },
    async addCleaningTask(input) {
      const n = normalizeCleaningTaskInput(input)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      return run<CleaningTask>(sb.from('cleaning_tasks').insert(n.value).select(CLEANING_COLS).single())
    },
    async updateCleaningTask(id, patch) {
      const { active, ...fields } = patch
      const n = normalizeCleaningTaskInput(fields)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const p: Record<string, unknown> = { ...n.value }
      if (active !== undefined) p.active = active
      return run<CleaningTask>(sb.from('cleaning_tasks').update(p).eq('id', id).select(CLEANING_COLS).single())
    },
    async listChecklists() {
      return run<Checklist[]>(sb.from('checklists').select(CHECKLIST_COLS).order('name'))
    },
    async addChecklist(input) {
      const n = normalizeChecklistInput(input)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      return run<Checklist>(sb.from('checklists').insert(n.value).select(CHECKLIST_COLS).single())
    },
    async updateChecklist(id, patch) {
      const { active, ...fields } = patch
      const n = normalizeChecklistInput(fields)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const p: Record<string, unknown> = { ...n.value }
      if (active !== undefined) p.active = active
      return run<Checklist>(sb.from('checklists').update(p).eq('id', id).select(CHECKLIST_COLS).single())
    },

    async downloadPhoto(path) {
      let res
      try {
        res = await sb.storage.from(PHOTO_BUCKET).download(path)
      } catch {
        throw new ManagerError('network', MESSAGES.network)
      }
      if (res.data) return res.data
      const e = res.error as (Error & { status?: number; statusCode?: string }) | null
      const status = e?.status ?? (e?.statusCode ? Number(e.statusCode) : null)
      if (status === 401) throw new ManagerError('unauthorized', MESSAGES.unauthorized, 401)
      if (status === 403) throw new ManagerError('forbidden', MESSAGES.forbidden, 403)
      if (status === 400 || status === 404) throw new ManagerError('validation', 'Photo introuvable sur le serveur (pas encore envoyée par l’appareil ?).', status)
      if (e && /fetch|network|Load failed/i.test(e.message)) throw new ManagerError('network', MESSAGES.network)
      throw new ManagerError('server', MESSAGES.server, status)
    },

    // ───── Lot 7 : documents ─────
    async listDocuments() {
      return run<DocumentRef[]>(sb.from('documents').select(DOCUMENT_COLS).order('created_at', { ascending: false }))
    },
    async addDocument(file, input) {
      const fileError = documentFileError(file)
      if (fileError) throw new ManagerError('validation', fileError, 400)
      const n = normalizeDocumentInput(input)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const mime = documentMime(file.type)!
      const path = documentPath(crypto.randomUUID(), mime)
      // 1. Fichier d'abord, sans jamais écraser (upsert: false) ; 2. fiche ensuite.
      let up
      try {
        up = await sb.storage.from(DOCUMENT_BUCKET).upload(path, file, { contentType: mime, upsert: false, cacheControl: '3600' })
      } catch {
        throw new ManagerError('network', MESSAGES.network)
      }
      if (up.error) {
        const e = up.error as Error & { status?: number; statusCode?: string }
        const status = e.status ?? (e.statusCode ? Number(e.statusCode) : null)
        if (status === 401) throw new ManagerError('unauthorized', MESSAGES.unauthorized, 401)
        if (status === 403) throw new ManagerError('forbidden', MESSAGES.forbidden, 403)
        if (status === 413) throw new ManagerError('validation', 'Fichier trop lourd (10 Mo au maximum).', 413)
        if (status === 415 || status === 400) throw new ManagerError('validation', 'Fichier refusé par le serveur (format ou taille).', status)
        if (/fetch|network|Load failed/i.test(e.message)) throw new ManagerError('network', MESSAGES.network)
        throw new ManagerError('server', MESSAGES.server, status)
      }
      return run<DocumentRef>(
        sb
          .from('documents')
          .insert({ ...n.value, file_path: path, mime_type: mime, size_bytes: file.size, active: true })
          .select(DOCUMENT_COLS)
          .single(),
      )
    },
    async updateDocument(id, patch) {
      const { active, ...fields } = patch
      const n = normalizeDocumentInput(fields)
      if (!n.ok) throw new ManagerError('validation', n.message, 400)
      const p: Record<string, unknown> = { ...n.value }
      if (active !== undefined) p.active = active
      return run<DocumentRef>(sb.from('documents').update(p).eq('id', id).select(DOCUMENT_COLS).single())
    },
    async downloadDocument(doc) {
      let res
      try {
        res = await sb.storage.from(DOCUMENT_BUCKET).download(doc.file_path)
      } catch {
        throw new ManagerError('network', MESSAGES.network)
      }
      if (res.data) return res.data.type === doc.mime_type ? res.data : new Blob([res.data], { type: doc.mime_type })
      const e = res.error as (Error & { status?: number; statusCode?: string }) | null
      const status = e?.status ?? (e?.statusCode ? Number(e.statusCode) : null)
      if (status === 401) throw new ManagerError('unauthorized', MESSAGES.unauthorized, 401)
      if (status === 403) throw new ManagerError('forbidden', MESSAGES.forbidden, 403)
      if (status === 400 || status === 404) throw new ManagerError('validation', 'Fichier introuvable sur le serveur.', status)
      if (e && /fetch|network|Load failed/i.test(e.message)) throw new ManagerError('network', MESSAGES.network)
      throw new ManagerError('server', MESSAGES.server, status)
    },

    // ───── Lot 7 : mode Contrôle ─────
    async getAllergenBoard() {
      const rows = await run<PublishedAllergenBoard[]>(sb.from('allergen_board').select('data, published_at').eq('id', 1).limit(1))
      return rows[0] ?? null
    },
    async publishAllergenBoard(data) {
      const { data: u } = await sb.auth.getUser()
      return run<PublishedAllergenBoard>(
        sb
          .from('allergen_board')
          .upsert({ id: 1, data, published_at: new Date().toISOString(), published_by: u.user?.id ?? null })
          .select('data, published_at')
          .single(),
      )
    },
    async listRegistry({ from, to, types }) {
      const out = new Map<string, RegistryRecord>()
      // Lecture paginée par (device_time, id) croissants : pas de doublon ni d'oubli entre deux pages.
      // types : types demandés (ex. rappel produit) ; les corrections et actions correctives restent incluses.
      const query = () => (types ? sb.from('records').select(RECORD_COLS).in('type', [...new Set([...types, 'correction', 'corrective_action'])]) : sb.from('records').select(RECORD_COLS)) as unknown as RegistryQuery
      const readAll = async (build: () => RegistryQuery) => {
        for (let offset = 0; ; offset += REGISTRY_PAGE) {
          const rows = await run<RegistryRecord[]>(build().order('device_time').order('id').range(offset, offset + REGISTRY_PAGE - 1))
          for (const r of rows) out.set(r.id, toRegistryRecord(r))
          if (rows.length < REGISTRY_PAGE) break
        }
      }
      await readAll(() => query().gte('device_time', from).lte('device_time', to))
      // Corrections et actions correctives saisies après la période : elles peuvent viser un enregistrement de la période.
      await readAll(() => query().gt('device_time', to).in('type', ['correction', 'corrective_action']))
      // Originaux d'avant la période visés par une correction de la période (affichés barrés).
      for (let guard = 0; guard < 5; guard++) {
        const missing = [...new Set([...out.values()].map((r) => r.supersedes_id).filter((id): id is string => !!id && !out.has(id)))]
        if (missing.length === 0) break
        for (let i = 0; i < missing.length; i += 200) {
          const rows = await run<RegistryRecord[]>(query().in('id', missing.slice(i, i + 200)))
          for (const r of rows) out.set(r.id, toRegistryRecord(r))
        }
      }
      return [...out.values()].sort((a, b) => a.device_time.localeCompare(b.device_time) || a.id.localeCompare(b.id))
    },
    async forgetStaff(id) {
      await run<unknown>(sb.rpc('staff_forget', { p_staff_id: id }))
      return run<ManagedStaff>(sb.from('staff').select(STAFF_COLS).eq('id', id).single())
    },
    async listStaffRecords(staffId) {
      const out: RegistryRecord[] = []
      for (let offset = 0; ; offset += REGISTRY_PAGE) {
        const rows = await run<RegistryRecord[]>(
          (sb.from('records').select(RECORD_COLS).eq('author_id', staffId) as unknown as RegistryQuery).order('device_time').order('id').range(offset, offset + REGISTRY_PAGE - 1),
        )
        for (const r of rows) out.push(toRegistryRecord(r))
        if (rows.length < REGISTRY_PAGE) break
      }
      return out
    },
    async listStaffAudit(staffId) {
      return run<StaffAuditEntry[]>(sb.from('audit_log').select('at,action,old,new').eq('table_name', 'staff').eq('row_id', staffId).order('at').order('id'))
    },
    async listDevices() {
      return run<ManagedDevice[]>(sb.from('devices').select('id,name,revoked_at').order('name'))
    },
    async verifyIntegrity() {
      const { data } = await callFunction<IntegrityReport>('verify-integrity', { method: 'POST', auth: true })
      if (!data || !Array.isArray(data.devices)) throw new ManagerError('server', MESSAGES.server)
      return data
    },
  }
}
