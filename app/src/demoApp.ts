// Démo, mode essai et serveur simulé : chargés seulement quand l'adresse les demande (voir main.tsx),
// pour ne pas alourdir le démarrage de la vraie app.
import type { CoreApi } from './core/api.ts'
import { createCore, createMockTransport, notifyActivity } from './core/index.ts'
import { demoAlerts } from './features/alerts/demoData.ts'
import { demoCleaningRecords, demoOilRecords, demoWasteRecords } from './features/cleaning/demoData.ts'
import { demoDocuments } from './features/documents/demoData.ts'
import { menuAllergenTable } from './features/labels/allergenTable.ts'
import { toBoardData } from './features/labels/board.ts'
import { DEMO_MENU_PRODUCTS, DEMO_MENU_RECIPES, demoLabels } from './features/labels/demoData.ts'
import { demoProcessAlerts, demoProcessRecords } from './features/processes/demoData.ts'
import { demoReceptions } from './features/reception/demoData.ts'
import { demoServiceRecords } from './features/service/demoData.ts'
import { demoTemperatureRecords } from './features/temperatures/demoData.ts'
import { demoThermometerRecords } from './features/thermometer/demoData.ts'
import { createMockManagerApi, withEstablishmentName, type ManagerApi } from './manager/index.ts'
import { setActivityNotifier } from './ui/activity.ts'
import { createFakeCore, type FakeCore } from './ui/fakeCore.ts'

function createDemoCore(): FakeCore {
  const params = new URLSearchParams(location.search)
  const demo = params.get('demo')
  // ?demo=complet : lien court pour essayer toute l'app (déjà déverrouillée, toutes les données de démo).
  const complet = demo === 'complet'
  const SEED_KEYS = ['releves', 'procedes', 'receptions', 'etiquettes', 'nettoyage', 'huiles', 'pertes', 'thermometres', 'journal']
  const pick = (k: string) => (complet && SEED_KEYS.includes(k) ? 'demo' : params.get(k))
  const sync = params.get('sync')
  const releves = pick('releves')
  const procedes = pick('procedes')
  const receptions = pick('receptions')
  const etiquettes = pick('etiquettes') === 'demo'
  const huiles = pick('huiles')
  const thermometres = pick('thermometres')
  const now = new Date()
  const rc = receptions === 'demo' || receptions === 'alerte' ? demoReceptions(now, receptions) : null
  const seeds = [
    ...(releves === 'demo' || releves === 'alerte' ? demoTemperatureRecords(now, releves) : []),
    ...(procedes === 'demo' || procedes === 'alerte' ? demoProcessRecords(now) : []),
    ...(procedes === 'alerte' ? demoProcessAlerts(now) : []),
    ...(rc?.records ?? []),
    ...(etiquettes ? demoLabels(now) : []),
    ...(pick('nettoyage') === 'demo' ? demoCleaningRecords(now) : []),
    ...(huiles === 'demo' || huiles === 'alerte' ? demoOilRecords(now, huiles) : []),
    ...(pick('pertes') === 'demo' ? demoWasteRecords(now) : []),
    ...(thermometres === 'demo' || thermometres === 'alerte' ? demoThermometerRecords(now, thermometres) : []),
    ...(pick('journal') === 'demo' ? demoServiceRecords(now) : []),
  ].sort((a, b) => a.device_time.localeCompare(b.device_time))
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
  const syncPresets = {
    pending: { pending_count: 3, oldest_pending_at: hoursAgo(1) },
    error: { pending_count: 2, oldest_pending_at: hoursAgo(2), last_error: 'Serveur injoignable (délai dépassé)' },
    stale: { pending_count: 5, oldest_pending_at: hoursAgo(30), online: false },
    rejected: { rejected_count: 1 },
    offline: { online: false, pending_count: 1, oldest_pending_at: hoursAgo(0.2) },
  } as const
  return createFakeCore({
    enrolled: demo === 'enrolled' || demo === 'unlocked' || complet,
    unlockedStaffId: demo === 'unlocked' || complet ? 'staff-gerant' : undefined,
    sync: sync && sync in syncPresets ? syncPresets[sync as keyof typeof syncPresets] : undefined,
    autoSyncDelayMs: sync ? null : 1200,
    noStaffUntilSync: params.get('staff') === 'empty',
    initialRecords: seeds.length ? seeds : undefined,
    initialPhotos: rc?.initialPhotos,
    // Lot 4 bis : catalogue réel (menu Space Diner) dans toute la démo, partagé avec l'espace gérant simulé.
    products: DEMO_MENU_PRODUCTS,
    recipes: DEMO_MENU_RECIPES,
    alerts: params.get('alertes') === 'demo' ? demoAlerts(now) : undefined,
    // ?ouverture=2027-03-01 : « Pas encore ouvert » (alertes et rappels en pause jusqu'à cette date).
    // ?jours=4,5,6 : jours de travail (jeudi à samedi), les autres jours sont fermés.
    settings: {
      ...(params.get('ouverture') ? { opening_date: params.get('ouverture') } : {}),
      ...(params.get('jours') ? { service_days: params.get('jours')!.split(',').map(Number) } : {}),
    },
  })
}
const TRIAL_DB_PREFIX = 'haccp-essai-'
async function cleanOldTrialDatabases() {
  try {
    for (const db of (await indexedDB.databases?.()) ?? []) {
      if (db.name?.startsWith(TRIAL_DB_PREFIX)) indexedDB.deleteDatabase(db.name)
    }
  } catch {
    /* sans importance */
  }
}

/** Core et espace gérant simulés, selon les paramètres de l'adresse. */
export function createSimulatedApp(): { core: CoreApi; manager: ManagerApi } {
  const params = new URLSearchParams(location.search)
  if (params.has('demo') || params.has('sync') || params.has('staff')) {
    setActivityNotifier(null)
    // Gestion et core factice partagent le même catalogue : un produit / une recette créés dans Gestion
    // apparaissent aussitôt dans Étiquettes, Cuisson, Nettoyage… (fakeCore.simulate = « sync-pull » simulé).
    const core = createDemoCore()
    const manager = createMockManagerApi({
      seeded: true,
      signedIn: true,
      enrollAs: 'demo',
      latencyMs: 300,
      catalog: { products: DEMO_MENU_PRODUCTS, recipes: DEMO_MENU_RECIPES },
      referenceSink: core.simulate,
      // Lot 7 : documents de démonstration, registre « du serveur » = saisies du core factice.
      documents: demoDocuments(new Date()),
      registrySource: () => core.listRecords(),
      devices: [{ id: '00000000-0000-4000-8000-000000000001', name: 'iPad cuisine', revoked_at: null }],
    })
    return { core, manager }
  }
  setActivityNotifier(notifyActivity)
  // MODE ESSAI (?essai) : tout le parcours réel (création du compte gérant, PIN, Gestion…) contre un
  // serveur simulé. Rien n'est envoyé au vrai serveur ; chaque ouverture repart de zéro.
  if (params.has('essai')) {
    void cleanOldTrialDatabases()
    const server = createMockTransport({ seed: false, latencyMs: 150 })
    const manager = createMockManagerApi({ transport: server, seeded: false, enrollAs: 'demo', latencyMs: 400, catalog: { products: DEMO_MENU_PRODUCTS, recipes: DEMO_MENU_RECIPES } })
    const named = withEstablishmentName(server, () => manager.simulate.state().establishment_name)
    return { core: createCore({ transport: named, dbName: TRIAL_DB_PREFIX + Date.now() }), manager }
  }
  const seeded = params.get('mock') === 'seeded'
  const server = createMockTransport({ seed: seeded, latencyMs: 150 })
  const manager = createMockManagerApi({
    transport: server,
    seeded,
    enrollAs: 'demo',
    latencyMs: 400,
    catalog: { products: DEMO_MENU_PRODUCTS, recipes: DEMO_MENU_RECIPES },
    storageKey: seeded ? 'haccp.mock-manager.seeded' : 'haccp.mock-manager',
  })
  const named = withEstablishmentName(server, () => manager.simulate.state().establishment_name)
  return { core: createCore({ transport: named }), manager }
}

/** Tableau des allergènes du menu de démonstration (/allergenes?demo). */
export const demoAllergenBoard = () => ({ data: toBoardData(menuAllergenTable(DEMO_MENU_RECIPES, DEMO_MENU_PRODUCTS).groups, 'Mis à jour le 07/12/2026', 'Space Diner (démo)') })
