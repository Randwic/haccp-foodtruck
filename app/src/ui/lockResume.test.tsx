// Verrouillage automatique pendant une saisie : rien n'est perdu pour la personne qui revient.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEMO_SUPPLIERS } from '../core/mockTransport.ts'
import { DRAFT_KEEP_MS, readReceptionDraft, writeReceptionDraft } from '../features/reception/receptionDraft.ts'
import { createFakeCore } from './fakeCore.ts'
import { renderWithCore, unlockAs } from './testUtils.tsx'

const SUPPLIER = DEMO_SUPPLIERS[0].name
const make = () => createFakeCore({ enrolled: true, unlockedStaffId: 'staff-gerant', autoSyncDelayMs: null })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

async function startPurchase() {
  fireEvent.click(await screen.findByRole('button', { name: /^Achats & réception :/ }))
  fireEvent.click(await screen.findByRole('button', { name: /^Nouvel approvisionnement/ }))
  fireEvent.click(await screen.findByRole('radio', { name: SUPPLIER }))
}

describe('verrouillage pendant une saisie', () => {
  it('automatique : la même personne retrouve son écran et sa saisie', async () => {
    const core = make()
    renderWithCore(core)
    await startPurchase()
    fireEvent.change(screen.getByLabelText('N° de ticket ou de facture (facultatif)'), { target: { value: 'T-42' } })
    act(() => core.lock())
    expect(await screen.findByRole('heading', { name: 'Qui êtes-vous ?' })).toBeInTheDocument()
    // Rien de la saisie n'est visible ni accessible sous le verrou.
    expect(screen.queryByRole('heading', { name: 'Nouvel approvisionnement' })).toBeNull()
    await unlockAs('Gérant', '123456')
    expect(await screen.findByRole('heading', { name: 'Nouvel approvisionnement' })).toBeInTheDocument()
    expect(screen.getByLabelText('N° de ticket ou de facture (facultatif)')).toHaveValue('T-42')
  })

  it('une autre personne arrive sur l’accueil, sans la saisie', async () => {
    const core = make()
    renderWithCore(core)
    await startPurchase()
    act(() => core.lock())
    await unlockAs('Équipier', '654321')
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui', level: 1 })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /^Achats & réception :/ }))
    expect(await screen.findByRole('button', { name: /^Nouvel approvisionnement/ })).toBeInTheDocument()
  })

  it('bouton Verrouiller et espace Gestion : retour à l’accueil', async () => {
    const core = make()
    renderWithCore(core)
    fireEvent.click(await screen.findByRole('button', { name: /^Gestion/ }))
    await screen.findByRole('heading', { name: /^Gestion/, level: 1 })
    act(() => core.lock())
    await unlockAs('Gérant', '123456')
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui', level: 1 })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /^Huiles de friture/ }))
    await screen.findByRole('heading', { name: 'Huiles de friture', level: 1 })
    press(/Verrouiller/)
    await unlockAs('Gérant', '123456')
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui', level: 1 })).toBeInTheDocument()
  })
})

describe('achat en cours gardé sur l’appareil', () => {
  it('app fermée puis rouverte : « Reprendre l’achat en cours », puis abandon', async () => {
    const first = renderWithCore(make())
    await startPurchase()
    await waitFor(() => expect(readReceptionDraft('staff-gerant')?.supplierId).toBe(DEMO_SUPPLIERS[0].id))
    first.unmount()

    renderWithCore(make())
    fireEvent.click(await screen.findByRole('button', { name: /^Achats & réception :/ }))
    fireEvent.click(await screen.findByRole('button', { name: /^Reprendre l’achat en cours/ }))
    expect(await screen.findByText(/Saisie en cours reprise/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: SUPPLIER })).toBeChecked()
    press('Annuler')
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Abandonner' }))
    expect(await screen.findByRole('button', { name: /^Nouvel approvisionnement/ })).toBeInTheDocument()
    expect(readReceptionDraft('staff-gerant')).toBeNull()
  })

  it('oublié après 3 jours ou si le contenu est illisible', () => {
    const draft = { supplierId: 'x', deliveryNote: '', vehicleOk: null, packagingOk: null, notePhotos: [], items: [], comment: '' }
    writeReceptionDraft('a', draft, 0)
    expect(readReceptionDraft('a', DRAFT_KEEP_MS - 1)).toEqual(draft)
    expect(readReceptionDraft('a', DRAFT_KEEP_MS)).toBeNull()
    localStorage.setItem('haccp.reception-draft.v1.a', '{')
    expect(readReceptionDraft('a')).toBeNull()
  })
})
