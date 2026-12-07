// Page publique /allergenes (lot 10), ouverte par le QR code posé sur le comptoir : le client lit le tableau
// des allergènes publié par le gérant, sur son téléphone, sans compte ni connexion à l'app.
// Lecture seule de la table allergen_board (une ligne, lisible par tous) ; rien d'autre n'est accessible.
import { useEffect, useState } from 'react'
import { BrandLogo } from '../../ui/brand.tsx'
import { ALLERGEN_CALLOUT, ALLERGEN_NOTICE, type AllergenTableGroup } from './allergenTable.ts'
import { AllergenPhoneList, AllergenPoster } from './AllergenTableScreen.tsx'
import { fromBoardData } from './board.ts'

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'empty' } | { kind: 'ok'; groups: AllergenTableGroup[]; updatedLabel: string; name: string }

/** `load` renvoie la ligne publiée ({ data }) ou null. */
export function PublicAllergenPage({ load }: { load: () => Promise<{ data: unknown } | null> }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  useEffect(() => {
    let alive = true
    load().then(
      (row) => {
        if (!alive) return
        const b = row ? fromBoardData(row.data) : null
        setState(b && b.groups.length > 0 ? { kind: 'ok', groups: b.groups, updatedLabel: b.updatedLabel, name: b.establishmentName } : { kind: 'empty' })
      },
      () => alive && setState({ kind: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [load])

  useEffect(() => {
    document.title = 'Allergènes'
  }, [])

  return (
    <div className="min-h-dvh bg-canvas text-fg dark:bg-black">
      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-10 sm:px-6">
        {state.kind === 'ok' ? (
          <h1 className="sr-only">Allergènes{state.name ? ` — ${state.name}` : ''}</h1>
        ) : (
          <div className="mb-5 flex items-center gap-3">
            <BrandLogo size={48} glow title={null} />
            <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">Allergènes</h1>
          </div>
        )}
        {state.kind === 'loading' && <p className="text-[17px] text-fg-muted">Chargement…</p>}
        {state.kind === 'error' && <p className="text-[17px] text-fg">Le tableau ne peut pas être affiché pour le moment. Demandez-le au comptoir : il est aussi affiché sur le camion.</p>}
        {state.kind === 'empty' && <p className="text-[17px] text-fg">Le tableau des allergènes n’est pas encore publié. Demandez-le au comptoir.</p>}
        {state.kind === 'ok' && (
          <>
            <AllergenPhoneList groups={state.groups} updatedLabel={state.updatedLabel} />
            <div className="hidden overflow-x-auto pb-2 sm:block">
              <AllergenPoster groups={state.groups} updatedLabel={state.updatedLabel} />
            </div>
            <div className="mt-5 max-w-3xl space-y-2 text-[15px] text-fg-muted sm:hidden">
              {ALLERGEN_NOTICE.map((l) => (
                <p key={l}>{l}</p>
              ))}
              <p className="font-semibold text-fg">{ALLERGEN_CALLOUT.join(' ')}</p>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
