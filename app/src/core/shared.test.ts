// Partage des saisies entre appareils : deux cores (deux bases locales) sur le même serveur simulé.
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildReceptions } from '../features/reception/model.ts'
import { buildLabels, receivedForOpening } from '../features/labels/model.ts'
import { createCore, type Core } from './core.ts'
import { createMockTransport, DEMO_EQUIPMENT, DEMO_PINS, DEMO_PRODUCTS, DEMO_SUPPLIERS, type MockTransport } from './mockTransport.ts'
import { fakePhotoEncoder, makeClock, MANAGER, uniqueDbName, type Clock } from './testUtils.ts'
import { TransportError, type Transport } from './transport.ts'

const cores: Core[] = []
afterEach(async () => {
  await Promise.all(cores.splice(0).map((c) => c.dispose()))
})

const temp = (v: number) => ({ equipment_id: DEMO_EQUIPMENT[0].id, value_c: v, source: 'manual', in_range: true })

async function device(server: MockTransport, clock: Clock, name: string, transport: Transport = server, dbName = uniqueDbName()) {
  const core = createCore({ transport, dbName, now: clock.now, photoEncoder: fakePhotoEncoder, background: false })
  cores.push(core)
  await core.enrollDevice({ ...server.enrollDevice(name), name })
  await core.unlock(MANAGER.id, DEMO_PINS.manager)
  return { core, dbName }
}
async function pair(opts: { recordsPage?: number } = {}) {
  const clock = makeClock()
  const server = createMockTransport({ now: clock.now, ...opts })
  const { core: iphone } = await device(server, clock, 'iPhone')
  const { core: ipad, dbName } = await device(server, clock, 'iPad')
  return { clock, server, iphone, ipad, dbName }
}

describe('saisies des autres appareils', () => {
  it('un achat saisi sur l’iPhone est proposé à l’ouverture sur l’iPad, puis retiré partout une fois ouvert', async () => {
    const { clock, server, iphone, ipad } = await pair()
    const item = { product: DEMO_PRODUCTS[0].name, lot: 'L1', storage: 'ambient', accepted: true }
    await iphone.addRecord('reception', { supplier_id: DEMO_SUPPLIERS[0].id, vehicle_ok: true, packaging_ok: true, items: [item] })
    await iphone.syncNow()
    await ipad.syncNow()
    const toOpen = async (c: Core) => {
      const r = await c.listRecords()
      return receivedForOpening(buildReceptions(r), DEMO_PRODUCTS, clock.now(), 'Europe/Paris', buildLabels(r))
    }
    const [purchase] = await toOpen(ipad)
    expect(purchase).toMatchObject({ product: item.product, lot: 'L1' })

    server.setOffline(true) // toujours consultable sans réseau
    expect(await toOpen(ipad)).toHaveLength(1)
    server.setOffline(false)

    const at = clock.now().toISOString()
    await ipad.addRecord('label_printed', { kind: 'opened', name: item.product, product_id: DEMO_PRODUCTS[0].id, made_at: at, dlc_at: at, lot: 'L1', allergens: [], storage: 'ambient', copies: 1, source_record_ids: [purchase.receptionId] })
    await ipad.syncNow()
    await iphone.syncNow()
    expect(await toOpen(ipad)).toHaveLength(0)
    expect(await toOpen(iphone)).toHaveLength(0)
  })

  it('n’entrent ni dans la chaîne ni dans les envois de l’appareil ; ownOnly les écarte', async () => {
    const { server, iphone, ipad } = await pair()
    await iphone.addRecord('temperature_check', temp(3))
    await iphone.syncNow()
    await ipad.syncNow()
    await ipad.addRecord('temperature_check', temp(4))
    await ipad.syncNow()
    expect(await ipad.verifyChain()).toEqual({ ok: true, count: 1 })
    expect(await ipad.listRecords()).toHaveLength(2)
    expect(await ipad.listRecords({ ownOnly: true })).toHaveLength(1)
    expect((await ipad.listRecords()).every((r) => r.server_time)).toBe(true)
    expect(server.acceptedRecords()).toHaveLength(2)
    expect(await ipad.getSyncStatus()).toMatchObject({ pending_count: 0, rejected_count: 0, last_error: null })
  })

  it('dès l’ouverture de l’appli, sans attendre la synchro périodique', async () => {
    const { server, clock, iphone, ipad, dbName } = await pair()
    await iphone.addRecord('temperature_check', temp(3))
    await iphone.syncNow()
    await ipad.dispose()
    const reopened = createCore({ transport: server, dbName, now: clock.now, photoEncoder: fakePhotoEncoder })
    cores.push(reopened)
    await vi.waitFor(async () => expect(await reopened.listRecords()).toHaveLength(1), 5000)
  })

  it('corriger sur l’iPad une saisie de l’iPhone', async () => {
    const { iphone, ipad } = await pair()
    const r = await iphone.addRecord('temperature_check', temp(3))
    await iphone.syncNow()
    await ipad.syncNow()
    await ipad.addRecord('correction', { reason: 'Erreur de saisie', replacement: temp(2) }, { supersedes_id: r.id })
    await ipad.syncNow()
    await iphone.syncNow()
    expect((await iphone.listRecords({ type: 'correction' })).map((c) => c.supersedes_id)).toEqual([r.id])
  })

  it('filtres type / since / limit et ordre sur l’ensemble', async () => {
    const { clock, iphone, ipad } = await pair()
    for (let i = 0; i < 4; i++) {
      await (i % 2 ? ipad : iphone).addRecord('temperature_check', temp(i))
      clock.advance(60_000)
    }
    await iphone.addRecord('system_test', {})
    await iphone.syncNow()
    await ipad.syncNow()
    const values = async (f: Parameters<Core['listRecords']>[0]) => (await ipad.listRecords(f)).map((r) => r.payload.value_c)
    expect(await values({ type: 'temperature_check' })).toEqual([3, 2, 1, 0])
    expect(await values({ type: 'temperature_check', limit: 2 })).toEqual([3, 2])
    expect(await values({ type: 'temperature_check', since: new Date(clock.t - 2 * 60_000).toISOString() })).toEqual([3, 2])
    expect(await ipad.listRecords()).toHaveLength(5)
  })

  it('plusieurs pages, coupure au milieu : reprise sans perte ni doublon', async () => {
    const clock = makeClock()
    const server = createMockTransport({ now: clock.now, recordsPage: 3 })
    const { core: iphone } = await device(server, clock, 'iPhone')
    for (let i = 0; i < 10; i++) {
      await iphone.addRecord('temperature_check', temp(i))
      clock.advance(4 * 60_000)
      await iphone.syncNow()
    }
    let calls = 0
    const flaky: Transport = {
      ...server,
      pullRecords: (s, c, a) => {
        if (++calls === 3) return Promise.reject(new TransportError('network', 'coupure'))
        return server.pullRecords!(s, c, a)
      },
    }
    const { core: ipad } = await device(server, clock, 'iPad', flaky)
    await ipad.syncNow()
    expect(await ipad.listRecords()).toHaveLength(6)
    await ipad.syncNow()
    const all = await ipad.listRecords()
    expect(all).toHaveLength(10)
    expect(new Set(all.map((r) => r.id)).size).toBe(10)
  })

  it('horloge de l’appareil très en avance : les saisies reçues ne sont pas effacées', async () => {
    const clock = makeClock()
    const server = createMockTransport({ now: clock.now })
    const { core: iphone } = await device(server, clock, 'iPhone')
    await iphone.addRecord('temperature_check', temp(1))
    await iphone.syncNow()
    const { core: ipad } = await device(server, makeClock('2036-11-14T10:00:00.000Z'), 'iPad')
    await ipad.syncNow()
    expect(await ipad.listRecords()).toHaveLength(1)
  })

  it('serveur plus ancien : la synchro habituelle continue', async () => {
    const clock = makeClock()
    const server = createMockTransport({ now: clock.now })
    const { core } = await device(server, clock, 'iPad', { ...server, pullRecords: async () => null })
    await core.addRecord('temperature_check', temp(1))
    expect(await core.syncNow()).toMatchObject({ pending_count: 0, last_error: null })
  })

  it('appareil enrôlé une deuxième fois : ses anciennes saisies ne sont pas doublées', async () => {
    const { server, ipad } = await pair()
    await ipad.addRecord('temperature_check', temp(1))
    await ipad.syncNow()
    await ipad.enrollDevice({ ...server.enrollDevice('iPad bis'), name: 'iPad bis' })
    await ipad.syncNow()
    expect(await ipad.listRecords()).toHaveLength(1)
  })

  it('mise à jour de l’app : les saisies déjà sur l’appareil sont conservées', async () => {
    const { clock, server, ipad, dbName } = await pair()
    await ipad.addRecord('temperature_check', temp(1))
    await ipad.syncNow()
    await ipad.dispose()
    cores.splice(cores.indexOf(ipad), 1)
    // Base ramenée au schéma précédent (version 5) avec le même contenu.
    const now6 = await new Dexie(dbName).open()
    const dump = await Promise.all(now6.tables.filter((t) => t.name !== 'shared_records').map(async (t) => [t.name, await t.toArray()] as const))
    now6.close()
    await Dexie.delete(dbName)
    const v5 = new Dexie(dbName)
    v5.version(5).stores({
      device: '&key', records: '&id, &[device_id+device_seq], type, device_time', record_sync: '&id, [state+device_seq], state', chain: '&device_id', staff: '&id',
      equipment: '&id', thresholds: '&id', pin_attempts: '&staff_id', meta: '&key', photos: '&path, state, created_at', suppliers: '&id', products: '&id', recipes: '&id',
      cleaning_tasks: '&id', checklists: '&id', alerts: '&id, opened_at',
    })
    for (const [name, rows] of dump) await v5.table(name).bulkAdd(rows)
    v5.close()
    const again = createCore({ transport: server, dbName, now: clock.now, background: false })
    cores.push(again)
    expect(await again.listRecords({ type: 'temperature_check' })).toHaveLength(1)
    expect(await again.verifyChain()).toEqual({ ok: true, count: 1 })
  })
})
