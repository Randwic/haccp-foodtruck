import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ManagerProvider, useManager } from '../../manager/ManagerContext.tsx'
import { Badge, useToast } from '../../ui/components/index.ts'
import { useCore } from '../../ui/CoreContext.tsx'
import { useOnline } from '../../ui/hooks/useOnline.ts'
import { IconChecklist, IconChevronRight, IconCleaning, IconFridge, IconOffline, IconProduct, IconRecipe, IconSettings, IconSupplier, IconUsers, type IconProps } from '../../ui/icons.tsx'
import { ManagerReauth, useManagerSession } from './useManagerSession.tsx'
import { ManagementContext, type ManagementTools, type RunWrite } from './common.tsx'
import { EquipmentSection } from './EquipmentSection.tsx'
import { SettingsSection } from './SettingsSection.tsx'
import { StaffSection } from './StaffSection.tsx'
import { SupplierSection } from './SupplierSection.tsx'
import { ProductSection } from './ProductSection.tsx'
import { RecipeSection } from './RecipeSection.tsx'
import { LabelSettingsCard } from './LabelSettingsCard.tsx'
import { CleaningSection } from './CleaningSection.tsx'
import { ChecklistSection } from './ChecklistSection.tsx'
import { BackButton } from '../processes/common.tsx'

type Tab = 'equipment' | 'staff' | 'suppliers' | 'products' | 'recipes' | 'cleaning' | 'checklists' | 'settings'
type Section = { id: Tab; label: string; hint: string; Icon: (p: IconProps) => ReactNode }
/** Menu de Gestion : rubriques rangées par thème, chacune avec une phrase d'explication. */
const GROUPS: { title: string; items: Section[] }[] = [
  {
    title: 'Mon camion',
    items: [
      { id: 'equipment', label: 'Équipements', hint: 'Frigos, congélateur, friteuses et leurs températures', Icon: IconFridge },
      { id: 'cleaning', label: 'Nettoyage', hint: 'Plan de nettoyage : quoi nettoyer, quand, avec quoi', Icon: IconCleaning },
      { id: 'checklists', label: 'Checklists', hint: 'Listes à cocher (ouverture, nuisibles…) : ajouter, activer ou désactiver', Icon: IconChecklist },
    ],
  },
  {
    title: 'Ma carte',
    items: [
      { id: 'products', label: 'Produits', hint: 'Ce que vous achetez : conservation, durée après ouverture, allergènes', Icon: IconProduct },
      { id: 'recipes', label: 'Recettes', hint: 'Vos plats et préparations maison, leurs ingrédients', Icon: IconRecipe },
      { id: 'suppliers', label: 'Fournisseurs', hint: 'Metro, boulanger… proposés aux Achats', Icon: IconSupplier },
    ],
  },
  {
    title: 'Mon équipe',
    items: [{ id: 'staff', label: 'Équipe', hint: 'Personnes, codes PIN, gérant ou équipier', Icon: IconUsers }],
  },
  {
    title: 'Réglages',
    items: [{ id: 'settings', label: 'Réglages', hint: 'Ce qui s’affiche sur l’accueil, heures des relevés, étiquettes, sécurité', Icon: IconSettings }],
  },
]
const SECTIONS = GROUPS.flatMap((g) => g.items)

function SectionMenu({ onOpen }: { onOpen: (t: Tab) => void }) {
  return (
    <nav aria-label="Rubriques de gestion" className="flex flex-col gap-7">
      {GROUPS.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="mb-2.5 text-[13px] font-semibold tracking-[0.08em] text-fg-subtle uppercase">{g.title}</h2>
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-label={t.label}
                  onClick={() => onOpen(t.id)}
                  className="flex min-h-[76px] w-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition-colors active:bg-pressed"
                >
                  <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <t.Icon size={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[18px] font-semibold text-fg">{t.label}</span>
                    <span className="mt-0.5 block text-[15px] leading-snug text-fg-muted">{t.hint}</span>
                  </span>
                  <IconChevronRight aria-hidden="true" size={20} className="shrink-0 text-fg-subtle" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}

/** Espace Gestion (gérant uniquement) : exige Internet et une session gérant valide. */
export function ManagementScreen({ onBack, meId, onOpenAllergens }: { onBack: () => void; meId: string | null; onOpenAllergens?: () => void }) {
  const manager = useManager()
  const core = useCore()
  const toast = useToast()
  const online = useOnline()
  const { auth, setAuth, guarded } = useManagerSession()
  const [tab, setTab] = useState<Tab | null>(null)
  const current = SECTIONS.find((t) => t.id === tab) ?? null
  // Changement de rubrique : on repart du haut de la page (sinon on arrive au milieu de la liste).
  useEffect(() => {
    if (typeof window.scrollTo === 'function') try { window.scrollTo(0, 0) } catch { /* jsdom */ }
  }, [tab])

  const run = useCallback<RunWrite>(
    async (fn, success) => {
      const r = await fn()
      if (success) toast(success, 'ok')
      // La base locale de l'appareil se met à jour par sync-pull.
      core.syncNow().catch(() => {})
      return r
    },
    [core, toast],
  )
  const tools = useMemo<ManagementTools>(() => ({ run, meId }), [run, meId])

  let body
  if (!online) {
    body = (
      <div role="alert" className="flex items-start gap-4 rounded-2xl border border-warn/35 bg-warn-soft p-5 sm:p-6">
        <IconOffline size={24} className="mt-0.5 shrink-0 text-warn" />
        <div>
        <p className="text-xl font-semibold text-fg">La gestion nécessite une connexion Internet.</p>
        <p className="mt-1.5 text-[17px] text-fg-muted">Les modifications sont faites directement sur le serveur. Les relevés, eux, continuent de fonctionner hors-ligne.</p>
        </div>
      </div>
    )
  } else if (auth.kind === 'checking') {
    body = <p className="text-[17px] text-fg-muted">Vérification de la session…</p>
  } else if (auth.kind === 'needed') {
    body = <ManagerReauth notice={auth.notice} onDone={() => setAuth({ kind: 'ok' })} />
  } else {
    body = (
      <>
        {tab === null && <SectionMenu onOpen={setTab} />}
        <div>
          {tab === 'equipment' && <EquipmentSection />}
          {tab === 'staff' && <StaffSection />}
          {tab === 'suppliers' && <SupplierSection />}
          {tab === 'products' && <ProductSection />}
          {tab === 'recipes' && <RecipeSection onOpenAllergens={onOpenAllergens} />}
          {tab === 'cleaning' && <CleaningSection />}
          {tab === 'checklists' && <ChecklistSection />}
          {tab === 'settings' && (
            <>
              <SettingsSection onSignedOut={() => setAuth({ kind: 'needed' })} />
              <LabelSettingsCard />
            </>
          )}
        </div>
      </>
    )
  }

  return (
    <ManagerProvider manager={guarded}>
      <ManagementContext.Provider value={tools}>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-10 sm:px-6 sm:pt-6">
          {current ? <BackButton label="Gestion" onClick={() => setTab(null)} /> : <BackButton label="Accueil" onClick={onBack} />}
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-fg sm:text-[32px]">{current?.label ?? 'Gestion'}</h1>
            {manager.mode === 'mock' && (
              <span title="Aucun serveur configuré : données simulées">
                <Badge tone="warn">Serveur simulé</Badge>
              </span>
            )}
          </div>
          {body}
        </main>
      </ManagementContext.Provider>
    </ManagerProvider>
  )
}
