import { useState, type FormEvent } from 'react'
import { errorText } from '../../manager/api.ts'
import { useManager } from '../../manager/ManagerContext.tsx'
import type { RecoveryLink } from '../../manager/passwordReset.ts'
import { Button, Notice } from '../../ui/components/index.ts'
import { PasswordField } from './PasswordField.tsx'
import { SetupLayout } from './SetupLayout.tsx'

const KICKER = 'Registre HACCP · Compte gérant'

/** Ouvert depuis le lien « mot de passe oublié » reçu par e-mail : choix du nouveau mot de passe gérant. */
export function PasswordResetScreen({ link, onClose }: { link: RecoveryLink; onClose: () => void }) {
  const manager = useManager()
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [errors, setErrors] = useState<{ password?: string; password2?: string }>({})
  const [submitError, setSubmitError] = useState<string | null>(link.ok ? null : link.message)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  if (done) {
    return (
      <SetupLayout kicker={KICKER} title="Mot de passe changé">
        <div className="space-y-6">
          <Notice tone="ok">Votre nouveau mot de passe gérant est enregistré.</Notice>
          <p className="text-[17px] text-fg-muted">Retournez dans l’app HACCP (icône sur l’écran d’accueil) et connectez-vous avec ce nouveau mot de passe.</p>
          <Button size="lg" block onClick={onClose}>
            Continuer
          </Button>
        </div>
      </SetupLayout>
    )
  }

  if (!link.ok) {
    return (
      <SetupLayout kicker={KICKER} title="Lien expiré">
        <div className="space-y-6">
          <Notice>{link.message}</Notice>
          <Button size="lg" block onClick={onClose}>
            Retour à l’app
          </Button>
        </div>
      </SetupLayout>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    if (password.length < 12) errs.password = `Au moins 12 caractères (actuellement ${password.length}).`
    else if (new TextEncoder().encode(password).length > 72) errs.password = 'Mot de passe trop long (72 octets au maximum, les lettres accentuées comptent double).'
    if (!errs.password && password2 !== password) errs.password2 = 'Les deux mots de passe ne correspondent pas.'
    setErrors(errs)
    setSubmitError(null)
    if (Object.keys(errs).length > 0) return
    setBusy(true)
    try {
      await manager.completePasswordReset(password)
      setDone(true)
    } catch (err) {
      setSubmitError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <SetupLayout kicker={KICKER} title="Nouveau mot de passe" intro="Choisissez le nouveau mot de passe de votre compte gérant.">
      <form onSubmit={submit} noValidate className="space-y-6">
        <PasswordField label="Nouveau mot de passe" hint="12 caractères minimum. Une phrase de plusieurs mots est idéale." autoComplete="new-password" value={password} onChange={(x) => { setPassword(x); setErrors((p) => ({ ...p, password: undefined })) }} error={errors.password} showStrength />
        <PasswordField label="Confirmez le mot de passe" autoComplete="new-password" value={password2} onChange={(x) => { setPassword2(x); setErrors((p) => ({ ...p, password2: undefined })) }} error={errors.password2} />
        {submitError && <Notice>{submitError}</Notice>}
        <Button type="submit" size="lg" block disabled={busy}>
          {busy ? 'Enregistrement…' : 'Enregistrer le nouveau mot de passe'}
        </Button>
      </form>
    </SetupLayout>
  )
}
