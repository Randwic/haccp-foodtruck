import { useState } from 'react'
import { errorText } from '../../manager/api.ts'
import { useManager } from '../../manager/ManagerContext.tsx'
import { Button, Notice } from '../../ui/components/index.ts'

/** « Mot de passe oublié ? » sous un formulaire de connexion gérant : envoie le lien à l'email saisi au-dessus. */
export function ForgotPassword({ email }: { email: string }) {
  const manager = useManager()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const address = email.trim()

  if (!open) {
    return (
      <Button variant="ghost" block onClick={() => setOpen(true)}>
        Mot de passe oublié ?
      </Button>
    )
  }
  if (sentTo) {
    return (
      <Notice tone="ok">
        Si un compte gérant existe pour <strong>{sentTo}</strong>, un e-mail vient d’être envoyé. Ouvrez-le et touchez le lien pour choisir un nouveau
        mot de passe (le lien est valable 1 heure). Pensez à regarder dans les courriers indésirables.
      </Notice>
    )
  }
  const send = async () => {
    if (!address) return setError('Saisissez d’abord l’email du compte gérant ci-dessus.')
    setBusy(true)
    setError(null)
    try {
      await manager.requestPasswordReset(address)
      setSentTo(address)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Mot de passe oublié" className="space-y-3 rounded-xl border border-line-strong bg-elevated p-4">
      <p className="text-[15px] text-fg">
        {address ? (
          <>
            Un lien pour choisir un nouveau mot de passe va être envoyé à <strong>{address}</strong>.
          </>
        ) : (
          'Saisissez l’email du compte gérant ci-dessus : un lien pour choisir un nouveau mot de passe y sera envoyé.'
        )}
      </p>
      {error && <Notice>{error}</Notice>}
      <div className="flex gap-3">
        <Button onClick={send} disabled={busy || !address}>
          {busy ? 'Envoi…' : 'Envoyer le lien'}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Annuler
        </Button>
      </div>
    </section>
  )
}
