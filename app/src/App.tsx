import { useState } from 'react'
import type { CoreApi } from './core/api.ts'
import { PasswordResetScreen } from './features/setup/PasswordResetScreen.tsx'
import type { ManagerApi } from './manager/api.ts'
import { ManagerProvider } from './manager/ManagerContext.tsx'
import type { RecoveryLink } from './manager/passwordReset.ts'
import { AppShell } from './ui/AppShell.tsx'
import { ToastProvider } from './ui/components/index.ts'
import { CoreProvider } from './ui/CoreContext.tsx'
import { UpdatePrompt } from './ui/pwa/UpdatePrompt.tsx'

/** Racine de l'interface : reçoit le core et l'espace gérant (voir main.tsx). */
export default function App({ core, manager, recovery = null }: { core: CoreApi; manager: ManagerApi; recovery?: RecoveryLink | null }) {
  // Ouverture depuis le lien « mot de passe oublié » (e-mail) : écran du nouveau mot de passe d'abord.
  const [reset, setReset] = useState(recovery)
  const closeReset = () => {
    history.replaceState(null, '', location.pathname + location.search)
    setReset(null)
  }
  return (
    <CoreProvider core={core}>
      <ManagerProvider manager={manager}>
        <ToastProvider>
          {reset ? <PasswordResetScreen link={reset} onClose={closeReset} /> : <AppShell />}
          <UpdatePrompt />
        </ToastProvider>
      </ManagerProvider>
    </CoreProvider>
  )
}
