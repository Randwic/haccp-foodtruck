import { fireEvent, render, screen } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App.tsx'
import { isManagerError } from '../../manager/api.ts'
import { createMockManagerApi, MOCK_MANAGER_ACCOUNT } from '../../manager/index.ts'
import { readRecoveryLink, RESET_LINK_EXPIRED } from '../../manager/passwordReset.ts'
import { createSupabaseManagerApi } from '../../manager/supabaseManager.ts'
import { createFakeCore } from '../../ui/fakeCore.ts'
import { renderWithCore } from '../../ui/testUtils.tsx'

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const NEW_PASSWORD = 'nouvelle phrase secrète'

describe('Mot de passe oublié – lien reçu par e-mail', () => {
  it('reconnaît une session de récupération, un lien expiré, et ignore le reste', () => {
    expect(readRecoveryLink('#access_token=abc&expires_in=3600&refresh_token=x&token_type=bearer&type=recovery')).toEqual({ ok: true })
    expect(readRecoveryLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toEqual({ ok: false, message: RESET_LINK_EXPIRED })
    expect(readRecoveryLink('')).toBeNull()
    expect(readRecoveryLink('#type=recovery')).toBeNull()
    expect(readRecoveryLink('#access_token=abc&type=signup')).toBeNull()
  })
})

describe('Mot de passe oublié – parcours dans l’app', () => {
  it('écran de connexion gérant : envoie le lien à l’email saisi', async () => {
    const manager = createMockManagerApi({ seeded: true })
    renderWithCore(createFakeCore(), undefined, manager)
    await screen.findByRole('heading', { name: 'Connexion gérant' })
    fireEvent.click(screen.getByRole('button', { name: 'Mot de passe oublié ?' }))
    expect(screen.getByRole('button', { name: 'Envoyer le lien' })).toBeDisabled()
    type('Email', ' Gerant@Demo.fr ')
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }))
    expect(await screen.findByText(/un e-mail vient d’être envoyé/)).toBeInTheDocument()
    expect(manager.simulate.resetRequests()).toEqual([MOCK_MANAGER_ACCOUNT.email])
  })

  it('lien ouvert : choix du nouveau mot de passe, puis connexion avec celui-ci', async () => {
    const manager = createMockManagerApi({ seeded: true })
    await manager.requestPasswordReset(MOCK_MANAGER_ACCOUNT.email)
    manager.simulate.openResetLink()
    render(<App core={createFakeCore()} manager={manager} recovery={{ ok: true }} />)
    expect(await screen.findByRole('heading', { name: 'Nouveau mot de passe' })).toBeInTheDocument()
    type('Nouveau mot de passe', 'court')
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le nouveau mot de passe' }))
    expect(await screen.findByText(/Au moins 12 caractères/)).toBeInTheDocument()
    type('Nouveau mot de passe', NEW_PASSWORD)
    type('Confirmez le mot de passe', 'autre phrase secrète')
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le nouveau mot de passe' }))
    expect(await screen.findByText('Les deux mots de passe ne correspondent pas.')).toBeInTheDocument()
    type('Confirmez le mot de passe', NEW_PASSWORD)
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le nouveau mot de passe' }))
    expect(await screen.findByRole('heading', { name: 'Mot de passe changé' })).toBeInTheDocument()
    await expect(manager.signIn(MOCK_MANAGER_ACCOUNT.email, MOCK_MANAGER_ACCOUNT.password)).rejects.toThrow()
    await expect(manager.signIn(MOCK_MANAGER_ACCOUNT.email, NEW_PASSWORD)).resolves.toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.queryByRole('heading', { name: 'Mot de passe changé' })).not.toBeInTheDocument()
  })

  it('lien expiré : message clair, retour à l’app', async () => {
    render(<App core={createFakeCore()} manager={createMockManagerApi({ seeded: true })} recovery={{ ok: false, message: RESET_LINK_EXPIRED }} />)
    expect(await screen.findByRole('heading', { name: 'Lien expiré' })).toBeInTheDocument()
    expect(screen.getByText(RESET_LINK_EXPIRED)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retour à l’app' }))
    expect(screen.queryByRole('heading', { name: 'Lien expiré' })).not.toBeInTheDocument()
  })

  it('session de récupération absente (lien déjà utilisé) : refus lisible', async () => {
    const manager = createMockManagerApi({ seeded: true })
    await expect(manager.completePasswordReset(NEW_PASSWORD)).rejects.toSatisfy((e: unknown) => isManagerError(e, 'unauthorized'))
  })
})

describe('Mot de passe oublié – serveur Supabase', () => {
  function fakeClient(over: { session?: boolean; resetError?: object; updateError?: object } = {}) {
    const auth = {
      resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: over.resetError ?? null })),
      getSession: vi.fn(async () => ({ data: { session: over.session ? { access_token: 't', user: { email: 'g@x.fr' } } : null }, error: null })),
      updateUser: vi.fn(async () => ({ data: {}, error: over.updateError ?? null })),
      signOut: vi.fn(async () => ({ error: null })),
    }
    const api = createSupabaseManagerApi({ url: 'https://exemple.supabase.co', anonKey: 'k', client: { auth } as unknown as SupabaseClient })
    return { api, auth }
  }

  it('envoie le lien vers l’app (email en minuscules)', async () => {
    const { api, auth } = fakeClient()
    await api.requestPasswordReset(' Gerant@Demo.fr ')
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('gerant@demo.fr', { redirectTo: `${location.origin}/` })
  })

  it('trop d’e-mails demandés : message lisible', async () => {
    const { api } = fakeClient({ resetError: { status: 429, code: 'over_email_send_rate_limit', message: 'rate' } })
    await expect(api.requestPasswordReset('g@x.fr')).rejects.toSatisfy((e: unknown) => isManagerError(e, 'rate_limited'))
  })

  it('nouveau mot de passe : enregistré puis session locale fermée', async () => {
    const { api, auth } = fakeClient({ session: true })
    await api.completePasswordReset(NEW_PASSWORD)
    expect(auth.updateUser).toHaveBeenCalledWith({ password: NEW_PASSWORD })
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('sans session de récupération : lien expiré ; même mot de passe : refusé', async () => {
    await expect(fakeClient().api.completePasswordReset(NEW_PASSWORD)).rejects.toSatisfy((e: unknown) => isManagerError(e, 'unauthorized'))
    const same = fakeClient({ session: true, updateError: { status: 422, code: 'same_password', message: 'same' } })
    await expect(same.api.completePasswordReset(NEW_PASSWORD)).rejects.toSatisfy((e: unknown) => isManagerError(e, 'validation'))
    expect(same.auth.signOut).not.toHaveBeenCalled()
  })
})
