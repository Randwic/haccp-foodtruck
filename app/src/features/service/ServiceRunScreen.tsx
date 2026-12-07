// Écran « Je commence mon service » / « Je termine mon service » : une case par chose à faire, cochée
// automatiquement quand la saisie existe. Toucher une ligne ouvre l'écran où la faire.
import { useMemo } from 'react'
import { Badge, Notice } from '../../ui/components/index.ts'
import { IconCheck, IconChevronRight, IconCircle, IconServiceEnd, IconServiceStart } from '../../ui/icons.tsx'
import { useCleaningStatus } from '../cleaning/useCleaningData.ts'
import { useLabelStatus } from '../labels/useLabelData.ts'
import { useOilStatus } from '../oil/useOilData.ts'
import { BackButton } from '../processes/common.tsx'
import { useTemperatureStatus } from '../temperatures/useTemperatureData.ts'
import { localDayKey } from '../temperatures/schedule.ts'
import { useThermometerStatus } from '../thermometer/useThermometerData.ts'
import { serviceDayOf } from './model.ts'
import { progressLabel, serviceSteps, type ServiceMode, type ServiceStep, type StepTarget } from './steps.ts'
import { useServiceData } from './useServiceData.ts'

export function useServiceSteps(mode: ServiceMode): { steps: ServiceStep[] | null } {
  const { data: service } = useServiceData()
  const { data: tempData, statuses: enclosures, now } = useTemperatureStatus()
  const { status: cleaning, data: cleaningData } = useCleaningStatus(30_000)
  const { statuses: vats, data: oilData } = useOilStatus(30_000)
  const { summary: thermo, data: thermoData } = useThermometerStatus(60_000)
  const { summary: labels } = useLabelStatus(60_000)
  const ready = !!service && !!tempData && !!cleaning && !!cleaningData && !!oilData && !!thermoData
  const steps = useMemo(() => {
    if (!ready) return null
    const tz = service!.timeZone
    const today = localDayKey(now, tz)
    return serviceSteps(mode, {
      now,
      timeZone: tz,
      journalLocation: serviceDayOf(service!.days, today)?.payload.location ?? null,
      enclosures: enclosures.map((e) => ({ name: e.equipment.name, lastAt: e.last?.time ?? null })),
      checklists: cleaning!.checklists.map((c) => ({ checklist: c.checklist, lastAt: c.lastAt })),
      vats: vats.map((v) => ({ name: v.vat.name, checkedToday: v.checkedToday })),
      thermometer: thermo ? { never: thermo.thermometers === 0, overdue: thermo.overdue, out: thermo.out } : null,
      cleaningPending: cleaning!.tasks
        .filter((t) => t.task.active && (t.task.frequency === 'after_service' || t.task.frequency === 'daily') && !(t.lastAt && localDayKey(t.lastAt, tz) === today))
        .map((t) => t.task.name),
      expiredLabels: labels?.expired ?? 0,
    })
  }, [ready, mode, service, now, enclosures, cleaning, vats, thermo, labels])
  return { steps }
}

export function ServiceRunScreen({ mode, onBack, onOpen }: { mode: ServiceMode; onBack: () => void; onOpen: (target: StepTarget) => void }) {
  const { steps } = useServiceSteps(mode)
  const Icon = mode === 'start' ? IconServiceStart : IconServiceEnd
  const allDone = !!steps && steps.length > 0 && steps.every((s) => s.done)
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-10 sm:px-6 sm:pt-6">
      <BackButton label="Accueil" onClick={onBack} />
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Icon size={24} />
        </span>
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-fg sm:text-[32px]">{mode === 'start' ? 'Je commence mon service' : 'Je termine mon service'}</h1>
          <p className="mt-0.5 text-[16px] text-fg-muted">
            {mode === 'start' ? 'À faire en arrivant, avant de servir.' : 'À faire avant de fermer et de reprendre la route.'} Chaque case se coche toute seule une fois la saisie faite.
          </p>
        </div>
      </div>
      {!steps ? (
        <p className="mt-6 text-[17px] text-fg-muted">Chargement…</p>
      ) : (
        <>
          <p className="mt-6 mb-3 flex items-center gap-2 text-[15px] font-semibold text-fg-muted" aria-live="polite">
            {progressLabel(steps)}
            {allDone && <Badge tone="ok">Tout est fait</Badge>}
          </p>
          <ul className="space-y-3">
            {steps.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onOpen(s.target)}
                  aria-label={`${s.title} : ${s.done ? 'fait' : 'à faire'}. ${s.detail}`}
                  className={`flex min-h-18 w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left shadow-card transition-colors active:bg-pressed sm:px-5 ${s.done ? 'border-ok/35 bg-ok-soft' : 'border-line bg-surface'}`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 ${s.done ? 'border-ok bg-ok text-on-accent' : 'border-line-strong text-transparent'}`}
                  >
                    {s.done ? <IconCheck size={20} strokeWidth={3} /> : <IconCircle size={1} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[18px] font-semibold ${s.done ? 'text-fg-muted line-through decoration-1' : 'text-fg'}`}>{s.title}</span>
                    <span className="mt-0.5 block text-[15px] text-fg-muted">{s.detail}</span>
                  </span>
                  <IconChevronRight size={22} className="shrink-0 text-fg-subtle" />
                </button>
              </li>
            ))}
          </ul>
          {mode === 'start' && steps.every((s) => !s.id.startsWith('checklist-')) && (
            <div className="mt-5">
              <Notice tone="info">Astuce : créez une checklist « Ouverture » dans Gestion › Checklists pour ajouter vos propres points (gaz, eau, lave-mains, affichage des allergènes…).</Notice>
            </div>
          )}
          {mode === 'end' && steps.every((s) => !s.id.startsWith('checklist-')) && (
            <div className="mt-5">
              <Notice tone="info">Astuce : créez une checklist « Fermeture » dans Gestion › Checklists pour ajouter vos propres points (gaz coupé, frigos branchés pour la route…).</Notice>
            </div>
          )}
          <p className="mt-6 text-[15px] text-fg-subtle">Pour ne plus afficher ces boutons sur l’accueil : Gestion › Réglages › Aides sur l’accueil.</p>
        </>
      )}
    </main>
  )
}
