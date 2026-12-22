import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import type { CoreApi } from './core/api.ts'
import { setActivityNotifier } from './ui/activity.ts'
import { createCore, createHttpTransport, notifyActivity } from './core/index.ts'
import { registerLabelScanning } from './features/reception/scan/register.tsx'
import { createSupabaseManagerApi, type ManagerApi } from './manager/index.ts'
import { readRecoveryLink } from './manager/passwordReset.ts'
import { PublicAllergenPage } from './features/labels/PublicAllergenPage.tsx'
import { isPublicAllergenPath } from './features/labels/board.ts'

// ─────────────────────────────────────────────────────────────────────────────
// POINT DE BRANCHEMENT DU CORE ET DE L'ESPACE GÉRANT (démo, essai, serveur simulé : demoApp.ts).
//  • URL avec ?demo=… / ?sync=… / ?staff=… → core factice de l'interface (captures, démo visuelle) ;
//    &releves=demo : 7 jours de relevés de températures (avec correction et action corrective),
//    &releves=alerte : idem + un relevé hors seuil sans action corrective ce matin.
//    &procedes=demo : lots de refroidissement / remise en température en cours, cuissons, décongélations ;
//    &procedes=alerte : idem + un refroidissement en retard et une cuisson hors seuil sans action.
//    &receptions=demo : réceptions (refus, photos, correction, action corrective) et une perte ;
//    &receptions=alerte : idem + un produit accepté hors température sans action corrective.
//    &etiquettes=demo : étiquettes (DLC dépassée, aujourd'hui, demain, correction, perte), décongélation
//      terminée à reprendre, lots reçus, et plats de la carte pour le tableau des allergènes.
//    &nettoyage=demo : 10 jours de nettoyages (tâches à jour, à faire, en retard), checklists (dont un « Non »), correction ;
//    &huiles=demo : contrôles depuis le dernier changement (bac 2 à surveiller) ; &huiles=alerte : bac 2 hors limite sans action ;
//    &pertes=demo : produits jetés de la semaine.
//    &thermometres=demo : vérifications des sondes (dont une en retard) ; &thermometres=alerte : sonde hors tolérance sans action.
//    + espace gérant simulé, déjà connecté (gerant@demo.fr / demo-demo-demo).
//  • VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY définis → vrai core + vrai Supabase (fonctions + REST/RLS).
//  • sinon → (demoApp.ts) vrai core + serveur simulé en mémoire ; espace gérant simulé branché sur ce serveur :
//      - par défaut : premier lancement (« Créer votre compte gérant ») ;
//      - ?mock=seeded : compte existant gerant@demo.fr / demo-demo-demo, équipe de démo
//        (PIN Gérant 123456, Équipier 654321) → écran « Connexion gérant ».
// ─────────────────────────────────────────────────────────────────────────────
function TrialBanner() {
  return (
    <div role="status" className="sticky top-0 z-50 border-b border-warn/35 bg-warn-soft px-4 py-2 text-center text-[13px] font-semibold text-warn">
      MODE ESSAI — rien n'est enregistré sur votre vrai serveur. Recharger la page = tout recommencer.
    </div>
  )
}

function DemoBanner() {
  return (
    <div role="status" className="sticky top-0 z-50 border-b border-warn/35 bg-warn-soft px-4 py-2 text-center text-[13px] font-semibold text-warn">
      MODE DÉMO — fausses données, rien n'est enregistré sur votre vrai serveur. Recharger la page = tout recommencer.
    </div>
  )
}

async function createApp(): Promise<{ core: CoreApi; manager: ManagerApi }> {
  const params = new URLSearchParams(location.search)
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  // Nouvelle clé « publishable » si elle est fournie, sinon l'ancienne clé « anon » (retirée début 2027).
  const anonKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined
  const simulated = ['demo', 'sync', 'staff', 'essai'].some((k) => params.has(k))
  if (simulated || !url || !anonKey) return (await import('./demoApp.ts')).createSimulatedApp()
  setActivityNotifier(notifyActivity)
  return {
    core: createCore({ transport: createHttpTransport({ baseUrl: url, anonKey }) }),
    manager: createSupabaseManagerApi({ url, anonKey }),
  }
}
/**
 * Page publique /allergenes (QR code du comptoir) : lecture du tableau publié, sans compte. Avec ?demo, le
 * tableau du menu de démonstration (essais, captures d'écran).
 */
function publicAllergenLoader(): () => Promise<{ data: unknown } | null> {
  if (new URLSearchParams(location.search).has('demo')) {
    return async () => (await import('./demoApp.ts')).demoAllergenBoard()
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined
  return async () => {
    if (!url || !key) return null
    const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/allergen_board?id=eq.1&select=data,published_at`, { headers: { apikey: key, Accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const rows = (await res.json()) as { data: unknown }[]
    return rows[0] ?? null
  }
}

if (isPublicAllergenPath(location.pathname)) {
  const load = publicAllergenLoader()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <PublicAllergenPage load={load} />
    </StrictMode>,
  )
} else {
  // À lire avant createApp() : le client Supabase efface le # du lien « mot de passe oublié » en l'ouvrant.
  const recovery = readRecoveryLink(location.hash)
  // Achats : lecture automatique de l'étiquette (lot, DLC/DDM) et scan du code-barres, sur l'appareil.
  registerLabelScanning()

  void createApp().then(({ core, manager }) => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        {new URLSearchParams(location.search).has('essai') && <TrialBanner />}
        {new URLSearchParams(location.search).get('demo') === 'complet' && <DemoBanner />}
        <App core={core} manager={manager} recovery={recovery} />
      </StrictMode>,
    )
  })
}
