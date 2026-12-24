import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useSwipeBack } from './swipeBack.ts'
import type { Establishment, Settings, StaffMember } from '../../../shared/types.ts'
import type { DeviceInfo } from '../core/api.ts'
import { LockScreen } from '../features/lock/LockScreen.tsx'
import { SetupFlow } from '../features/setup/SetupFlow.tsx'
import { TemperaturesScreen } from '../features/temperatures/TemperaturesScreen.tsx'
import { receptionExtensions } from '../features/reception/extensions.ts'
import { ReceptionScreen } from '../features/reception/ReceptionScreen.tsx'
import { CookingScreen } from '../features/processes/CookingScreen.tsx'
import { DeadlineWatcher } from '../features/processes/DeadlineWatcher.tsx'
import { ThawingScreen } from '../features/processes/ThawingScreen.tsx'
import { TimedProcessScreen } from '../features/processes/TimedProcessScreen.tsx'
import { TodayScreen, type ProcessView } from '../features/today/TodayScreen.tsx'
import { AllergenTableScreen } from '../features/labels/AllergenTableScreen.tsx'
import { LabelsScreen } from '../features/labels/LabelsScreen.tsx'
import { CleaningScreen } from '../features/cleaning/CleaningScreen.tsx'
import { OilScreen } from '../features/oil/OilScreen.tsx'
import { ThermometerScreen } from '../features/thermometer/ThermometerScreen.tsx'
import { WasteScreen } from '../features/reception/WasteScreen.tsx'
import { HelpScreen } from '../features/help/HelpScreen.tsx'
import { JournalScreen } from '../features/service/JournalScreen.tsx'
import { ServiceRunScreen } from '../features/service/ServiceRunScreen.tsx'
import type { StepTarget } from '../features/service/steps.ts'
import { AppHeader } from './AppHeader.tsx'
import { useCore } from './CoreContext.tsx'
import { useAutoLock } from './hooks/useAutoLock.ts'
import { InstallBanner } from './pwa/InstallBanner.tsx'
import { OfflineBanner } from './pwa/OfflineBanner.tsx'

// Espaces gérant (Gestion, Documents & PMS, contrôle, PDF) et test du système : chargés à la première
// ouverture, pour que l'accueil s'affiche plus vite. Ils font partie du pré-cache : disponibles hors-ligne.
const ManagementScreen = lazy(() => import('../features/management/ManagementScreen.tsx').then((m) => ({ default: m.ManagementScreen })))
const DocumentsScreen = lazy(() => import('../features/documents/DocumentsScreen.tsx').then((m) => ({ default: m.DocumentsScreen })))
const SystemTestPanel = lazy(() => import('../features/system-test/SystemTestPanel.tsx').then((m) => ({ default: m.SystemTestPanel })))

export const DEFAULT_AUTO_LOCK_MINUTES = 5

type Boot = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; device: DeviceInfo | null }
/** Écrans réservés au gérant : refermés à chaque verrouillage. */
const MANAGER_VIEWS: readonly View[] = ['management', 'documents', 'recall']
type View = 'today' | 'system_test' | 'management' | 'temperatures' | 'reception' | 'labels' | 'allergens' | 'cleaning' | 'oil' | 'thermometer' | 'waste' | 'documents' | 'recall' | 'help' | 'journal' | 'service_start' | 'service_end' | ProcessView

/** Enchaînement des écrans : première configuration → verrouillage (PIN) → accueil / Gestion. */
export function AppShell() {
  const core = useCore()
  const [boot, setBoot] = useState<Boot>({ state: 'loading' })
  const [staff, setStaff] = useState<StaffMember | null>(() => core.currentStaff())
  // Verrouillage automatique au milieu d'une saisie : l'écran reste en place, caché sous le verrou, et la même
  // personne le retrouve tel quel. Quelqu'un d'autre, ou le bouton Verrouiller : retour à l'accueil.
  const [held, setHeld] = useState<StaffMember | null>(null)
  const active = useRef(staff)
  const lockedByHand = useRef(false)
  const viewRef = useRef<View>('today')
  const [establishment, setEstablishment] = useState<Establishment | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [persistent, setPersistent] = useState<boolean | null>(null)
  const [view, setView] = useState<View>('today')
  useEffect(() => {
    viewRef.current = view
  })
  // Rappel d'une checklist sur l'accueil : ouverture directe de la checklist.
  const [checklistToOpen, setChecklistToOpen] = useState<string | undefined>(undefined)
  // Tableau des allergènes : ouvert depuis l'accueil, les étiquettes ou la gestion (retour au même endroit).
  const [allergensFrom, setAllergensFrom] = useState<'today' | 'labels' | 'management'>('today')
  // Écran ouvert depuis « Je commence / termine mon service » : le retour y ramène.
  const [returnTo, setReturnTo] = useState<'today' | 'service_start' | 'service_end'>('today')
  const goHome = () => {
    setView(returnTo)
    setReturnTo('today')
  }
  const openStep = (from: 'service_start' | 'service_end', t: StepTarget) => {
    setReturnTo(from)
    if (t.screen === 'checklist') {
      setChecklistToOpen(t.checklistId)
      setView('cleaning')
    } else if (t.screen === 'cleaning') {
      setChecklistToOpen(undefined)
      setView('cleaning')
    } else setView(t.screen)
  }
  const openAllergens = (from: 'today' | 'labels' | 'management') => {
    setAllergensFrom(from)
    setView('allergens')
  }

  const loadDevice = useCallback(async () => {
    try {
      const device = await core.getDevice()
      setBoot({ state: 'ready', device })
      if (device) {
        const [e, s] = await Promise.all([core.getEstablishment(), core.getSettings()])
        setEstablishment(e)
        setSettings(s)
      }
    } catch (e) {
      setBoot({ state: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }, [core])

  useEffect(() => {
    loadDevice()
  }, [loadDevice])

  useEffect(() => {
    setStaff(core.currentStaff())
    active.current = core.currentStaff()
    let keep: StaffMember | null = null
    const goToday = () => {
      setView('today')
      setReturnTo('today')
    }
    return core.onSessionChange((s) => {
      if (s) {
        if (keep && keep.id !== s.id) goToday()
        keep = null
      } else {
        // Espaces du gérant (Gestion, Documents) : jamais gardés.
        keep = lockedByHand.current || MANAGER_VIEWS.includes(viewRef.current) ? null : active.current
        lockedByHand.current = false
        if (!keep) goToday()
      }
      active.current = s
      setHeld(keep)
      setStaff(s)
    })
  }, [core])

  const enrolled = boot.state === 'ready' && boot.device !== null
  // Glisser le doigt du bord gauche vers la droite = bouton retour de l'écran.
  useSwipeBack(enrolled && staff !== null)

  // Nom d'établissement et délai de verrouillage peuvent changer (Gestion) : relus après chaque synchro.
  useEffect(() => {
    if (!enrolled) return
    let alive = true
    const off = core.onSyncStatusChange(() => {
      Promise.all([core.getEstablishment(), core.getSettings()]).then(([e, s]) => {
        if (!alive) return
        setEstablishment(e)
        setSettings(s)
      }, () => {})
    })
    return () => {
      alive = false
      off()
    }
  }, [core, enrolled])
  useEffect(() => {
    if (!enrolled) return
    core.requestPersistentStorage().then(setPersistent, () => setPersistent(false))
  }, [core, enrolled])

  const lock = useCallback(() => core.lock(), [core])
  const lockByHand = useCallback(() => {
    lockedByHand.current = true
    core.lock()
  }, [core])
  useAutoLock(settings?.auto_lock_minutes ?? DEFAULT_AUTO_LOCK_MINUTES, lock, enrolled && staff !== null)

  // Un peu après l'ouverture, pour ne pas gêner la première synchro.
  const unlocked = enrolled && staff !== null
  useEffect(() => {
    if (!unlocked) return
    const t = setTimeout(() => receptionExtensions().cacheOffline?.(), 10_000)
    return () => clearTimeout(t)
  }, [unlocked])

  const tz = establishment?.timezone
  const shown = staff ?? held

  let content
  if (boot.state === 'loading') {
    content = (
      <main className="flex flex-1 items-center justify-center" aria-busy="true">
        <p className="text-lg text-fg-muted">Chargement…</p>
      </main>
    )
  } else if (boot.state === 'error') {
    content = (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p role="alert" className="text-xl font-semibold text-danger">
          Démarrage impossible : {boot.message}
        </p>
      </main>
    )
  } else if (!boot.device) {
    content = <SetupFlow onEnrolled={loadDevice} />
  } else if (!shown) {
    content = <LockScreen establishmentName={establishment?.name} timeZone={tz} />
  } else {
    content = (
      <>
        {!staff && <LockScreen establishmentName={establishment?.name} timeZone={tz} />}
        <div key={shown.id} hidden={!staff} inert={!staff} className={staff ? 'contents' : 'hidden'}>
        <AppHeader establishmentName={establishment?.name} timeZone={tz} staff={shown} onLock={lockByHand} onHelp={() => setView('help')} persistentStorage={persistent} />
        {staff && <DeadlineWatcher />}
        {view === 'help' ? (
          <HelpScreen
            onBack={goHome}
            options={{ openingDate: settings?.opening_date, thermometerCheckDays: settings?.thermometer_check_days, thermometerToleranceC: settings?.thermometer_tolerance_c }}
          />
        ) : view === 'system_test' ? (
          <SystemTestPanel onBack={goHome} timeZone={tz} />
        ) : view === 'temperatures' ? (
          <TemperaturesScreen onBack={goHome} />
        ) : view === 'cooling' || view === 'reheating' ? (
          <TimedProcessScreen key={view} kind={view} onBack={goHome} />
        ) : view === 'cooking' ? (
          <CookingScreen onBack={goHome} />
        ) : view === 'reception' ? (
          <ReceptionScreen onBack={goHome} canAddSupplier={shown.role === 'manager'} onOpenRecall={shown.role === 'manager' ? () => setView('recall') : undefined} />
        ) : view === 'thawing' ? (
          <ThawingScreen onBack={goHome} />
        ) : view === 'cleaning' ? (
          <CleaningScreen key={checklistToOpen ?? 'home'} onBack={goHome} openChecklistId={checklistToOpen} />
        ) : view === 'oil' ? (
          <OilScreen onBack={goHome} />
        ) : view === 'thermometer' ? (
          <ThermometerScreen onBack={goHome} />
        ) : view === 'waste' ? (
          <WasteScreen onBack={goHome} />
        ) : view === 'journal' ? (
          <JournalScreen onBack={goHome} backLabel={returnTo === 'today' ? 'Accueil' : 'Liste du service'} onOpenTemperatures={() => setView('temperatures')} />
        ) : view === 'service_start' || view === 'service_end' ? (
          <ServiceRunScreen
            key={view}
            mode={view === 'service_start' ? 'start' : 'end'}
            onBack={() => {
              setReturnTo('today')
              setView('today')
            }}
            onOpen={(t) => openStep(view, t)}
          />
        ) : view === 'labels' ? (
          <LabelsScreen onBack={goHome} onOpenAllergens={() => openAllergens('labels')} />
        ) : view === 'allergens' ? (
          <AllergenTableScreen
            onBack={() => setView(allergensFrom === 'management' && shown.role !== 'manager' ? 'today' : allergensFrom)}
            backLabel={allergensFrom === 'labels' ? 'Étiquettes' : allergensFrom === 'management' ? 'Gestion' : 'Accueil'}
            canPublish={shown.role === 'manager'}
          />
        ) : view === 'documents' && shown.role === 'manager' ? (
          <DocumentsScreen onBack={goHome} />
        ) : view === 'recall' && shown.role === 'manager' ? (
          <DocumentsScreen onBack={goHome} initialTab="recall" />
        ) : view === 'management' && shown.role === 'manager' ? (
          <ManagementScreen onBack={goHome} meId={shown.id} onOpenAllergens={() => openAllergens('management')} />
        ) : (
          <TodayScreen
            onOpenSystemTest={() => setView('system_test')}
            onOpenHelp={() => setView('help')}
            onOpenTemperatures={() => setView('temperatures')}
            onOpenReception={() => setView('reception')}
            onOpenLabels={() => setView('labels')}
            onOpenCleaning={(checklistId) => {
              setChecklistToOpen(checklistId)
              setView('cleaning')
            }}
            onOpenOil={() => setView('oil')}
            onOpenThermometer={() => setView('thermometer')}
            onOpenWaste={() => setView('waste')}
            onOpenJournal={() => setView('journal')}
            onStartService={settings?.service_assistant === false ? undefined : () => setView('service_start')}
            onEndService={settings?.service_assistant === false ? undefined : () => setView('service_end')}
            onOpenAllergens={() => openAllergens('today')}
            onOpenProcess={setView}
            onOpenManagement={shown.role === 'manager' ? () => setView('management') : undefined}
            onOpenDocuments={shown.role === 'manager' ? () => setView('documents') : undefined}
          />
        )}
        </div>
      </>
    )
  }

  return (
    <div className="safe-px safe-pt safe-pb flex min-h-dvh flex-col bg-canvas text-fg">
      <OfflineBanner />
      <InstallBanner />
      <Suspense
        fallback={
          <main className="flex flex-1 items-center justify-center" aria-busy="true">
            <p className="text-lg text-fg-muted">Chargement…</p>
          </main>
        }
      >
        {content}
      </Suspense>
    </div>
  )
}
