// « Mot de passe oublié » : reconnaît le lien reçu par e-mail quand l'app s'ouvre.
// Supabase renvoie vers l'app avec, après le #, soit une session de récupération (type=recovery),
// soit une erreur (lien expiré ou déjà utilisé). À lire AVANT la création du client Supabase,
// qui efface ce # en ouvrant la session.

export type RecoveryLink = { ok: true } | { ok: false; message: string }

export const RESET_LINK_EXPIRED = 'Ce lien n’est plus valable (il a expiré ou a déjà servi). Demandez un nouvel e-mail depuis l’écran de connexion gérant.'

export function readRecoveryLink(hash: string): RecoveryLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('type') === 'recovery' && params.get('access_token')) return { ok: true }
  if (params.get('error_code') || (params.get('error') && params.get('error_description'))) return { ok: false, message: RESET_LINK_EXPIRED }
  return null
}
