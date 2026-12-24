// Onglet « Bilan du mois » (Documents & contrôle) : le mois en une page et la relecture de chaque semaine.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { normalizeServiceDays } from '../../../../shared/serviceDays.ts'
import type { ManagerApi } from '../../manager/api.ts'
import { errorText } from '../../manager/api.ts'
import { Badge, Button, Notice, useToast } from '../../ui/components/index.ts'
import { useCore } from '../../ui/CoreContext.tsx'
import { useNow } from '../../ui/hooks/useNow.ts'
import { IconChevronLeft, IconChevronRight, IconError, IconOk, IconReviewed, IconWarn } from '../../ui/icons.tsx'
import { buildControlReport } from '../control/model.ts'
import { loadControlData, type ControlData } from '../control/load.ts'
import { ErrorNotice, useRecordSaver } from '../processes/common.tsx'
import { isMonitoredEnclosure, normalizeCheckTimes, plural } from '../temperatures/schedule.ts'
import { buildMonthlyReview, monthLabel, monthOf, monthRange, shiftMonth, weekLabel, type Month, type WeekLine } from './model.ts'

/** Les relectures d'une semaine peuvent être faites après la fin du mois : registre lu 2 semaines de plus. */
const AFTER_MONTH_MS = 14 * 86_400_000

export function ReviewTab({ manager, timeZone, onSignIn }: { manager: ManagerApi | null; timeZone: string; onSignIn?: () => void }) {
  const core = useCore()
  const now = useNow(60_000)
  const [month, setMonth] = useState<Month>(() => monthOf(new Date(), timeZone))
  const [data, setData] = useState<ControlData | null>(null)
  const [checkTimes, setCheckTimes] = useState<string[]>([])
  const [openDays, setOpenDays] = useState<number[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const range = useMemo(() => monthRange(month, timeZone), [month, timeZone])
  const current = monthOf(now, timeZone)
  const isFuture = month.year * 12 + month.month >= current.year * 12 + current.month + 1

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [d, settings] = await Promise.all([loadControlData(core, manager, { from: range.from, to: new Date(range.to.getTime() + AFTER_MONTH_MS) }), core.getSettings()])
      setData(d)
      setCheckTimes(normalizeCheckTimes(settings?.daily_check_times))
      setOpenDays(normalizeServiceDays(settings?.service_days))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }, [core, manager, range])
  useEffect(() => {
    void load()
  }, [load])

  const review = useMemo(() => {
    if (!data) return null
    const report = buildControlReport({ records: data.records, pendingIds: data.pendingIds, from: range.from, to: range.to, refs: data.refs })
    return buildMonthlyReview({ month, now, timeZone, records: data.records, report, enclosures: data.equipment.filter((e) => e.active && isMonitoredEnclosure(e)).length, checkTimes, openDays })
  }, [data, range, month, now, timeZone, checkTimes, openDays])

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => setMonth((m) => shiftMonth(m, -1))} icon={<IconChevronLeft size={20} />} aria-label="Mois précédent" />
        <h2 className="min-w-48 text-center text-[22px] font-bold text-fg first-letter:uppercase">{monthLabel(month)}</h2>
        <Button variant="secondary" onClick={() => setMonth((m) => shiftMonth(m, 1))} disabled={isFuture || (month.year === current.year && month.month === current.month)} icon={<IconChevronRight size={20} />} aria-label="Mois suivant" />
        {loading && <span className="text-[15px] text-fg-muted">Chargement…</span>}
      </div>
      {data?.source === 'device' && (
        <div className="mb-5">
          <Notice tone="info">
            Bilan fait avec les saisies présentes sur cet appareil seulement.{' '}
            {onSignIn && (
              <button type="button" className="font-semibold text-accent underline" onClick={onSignIn}>
                Se connecter pour tout le registre
              </button>
            )}
          </Notice>
        </div>
      )}
      {error && <Notice>Lecture impossible : {error}</Notice>}
      {review && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Services">
              <Big>{plural(review.services.days, 'jour de service noté', 'jours de service notés')}</Big>
              {review.services.locations.length > 0 && <Line>Lieux : {review.services.locations.join(', ')}</Line>}
              {review.services.dishes.length > 0 && (
                <Line>
                  Plats les plus servis : {review.services.dishes.slice(0, 5).map((d) => `${d.name} (${d.days} j)`).join(', ')}
                </Line>
              )}
              {review.services.activeDaysWithoutJournal.length > 0 && (
                <Line tone="warn">
                  Journal non rempli alors qu’il y a eu des saisies : {review.services.activeDaysWithoutJournal.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`).join(', ')}
                </Line>
              )}
            </Card>
            <Card title="Températures des frigos">
              <Big>{plural(review.temperatures.done, 'relevé', 'relevés')}</Big>
              {review.temperatures.expected !== null && review.temperatures.expected > 0 ? (
                <Line tone={review.temperatures.done >= review.temperatures.expected ? 'ok' : 'warn'}>
                  {review.temperatures.done >= review.temperatures.expected ? 'Tous les relevés attendus sont faits' : `Environ ${review.temperatures.expected - review.temperatures.done} relevé(s) manquant(s)`} (≈ {review.temperatures.expected} attendus : jours de service ×
                  frigos × heures de relevé)
                </Line>
              ) : (
                <Line>Pas de jour de service ce mois-ci.</Line>
              )}
            </Card>
            <Card title="Écarts et actions correctives">
              <Big>{review.issues.nonConform === 0 ? 'Aucun écart' : plural(review.issues.nonConform, 'écart', 'écarts')}</Big>
              {review.issues.nonConform > 0 && (
                <>
                  <Line>Par registre : {review.issues.byModule.map((m) => `${m.title} (${m.count})`).join(', ')}</Line>
                  <Line tone={review.issues.missingActions > 0 ? 'danger' : 'ok'}>
                    {review.issues.missingActions > 0 ? `${plural(review.issues.missingActions, 'écart', 'écarts')} sans action corrective : à traiter (mode Contrôle pour le détail)` : 'Chaque écart a son action corrective'}
                  </Line>
                </>
              )}
            </Card>
            <Card title="Produits jetés">
              <Big>{review.waste.total === 0 ? 'Aucun' : plural(review.waste.total, 'produit jeté', 'produits jetés')}</Big>
              {review.waste.byReason.length > 0 && <Line>{review.waste.byReason.map((r) => `${r.label} : ${r.count}`).join(' · ')}</Line>}
            </Card>
            <Card title="Nettoyage">
              <Big>{plural(review.cleaning.tasks, 'nettoyage noté', 'nettoyages notés')}</Big>
              <Line>{plural(review.cleaning.checklists, 'checklist faite', 'checklists faites')} (ouverture, fermeture, nuisibles…)</Line>
            </Card>
          </div>
          <section aria-labelledby="weeks-title" className="mt-8">
            <h3 id="weeks-title" className="flex items-center gap-2 text-[20px] font-bold text-fg">
              <IconReviewed size={22} className="text-accent" />
              Semaines relues
            </h3>
            <p className="mt-1 mb-4 text-[15px] text-fg-muted">
              Chaque semaine, parcourez les saisies (mode Contrôle) puis marquez la semaine comme relue : c’est la preuve que vous surveillez, même quand quelqu’un d’autre fait les relevés.
            </p>
            <ul className="space-y-3">
              {review.weeks.map((w) => (
                <WeekRow key={w.start} week={w} data={data!} timeZone={timeZone} onSaved={load} />
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}

function WeekRow({ week, data, timeZone, onSaved }: { week: WeekLine; data: ControlData; timeZone: string; onSaved: () => void }) {
  const toast = useToast()
  const { save, busy, error } = useRecordSaver()
  const mark = async () => {
    const rec = await save('week_review', { week_start: week.start, issues: week.missingActions })
    if (!rec) return
    toast(`${weekLabel(week)} : relue`, 'ok')
    onSaved()
  }
  const r = week.review
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-card sm:px-5">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-[17px] font-semibold text-fg">{weekLabel(week)}</p>
        <p className="mt-0.5 text-[15px] text-fg-muted">
          {plural(week.entries, 'saisie', 'saisies')}
          {week.missingActions > 0 && <span className="font-semibold text-danger"> · {plural(week.missingActions, 'écart', 'écarts')} sans action corrective</span>}
        </p>
        {r && (
          <p className="mt-0.5 text-[15px] text-fg-muted">
            Relue le {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', timeZone }).format(new Date(r.time))} par {data.refs.staffName(r.authorId)}
          </p>
        )}
        <ErrorNotice error={error} />
      </div>
      {r ? (
        <Badge tone="ok">
          <IconOk size={15} /> Relue
        </Badge>
      ) : !week.started ? (
        <Badge>À venir</Badge>
      ) : (
        <Button variant={week.missingActions > 0 ? 'secondary' : 'primary'} onClick={mark} disabled={busy} icon={<IconReviewed size={18} />}>
          {busy ? 'Enregistrement…' : 'Marquer comme relue'}
        </Button>
      )}
    </li>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <h3 className="text-[15px] font-semibold text-fg-muted">{title}</h3>
      <div className="mt-1.5">{children}</div>
    </section>
  )
}
const Big = ({ children }: { children: ReactNode }) => <p className="text-[22px] font-bold text-fg">{children}</p>
function Line({ children, tone }: { children: ReactNode; tone?: 'ok' | 'warn' | 'danger' }) {
  const Icon = tone === 'ok' ? IconOk : tone === 'warn' ? IconWarn : tone === 'danger' ? IconError : null
  const color = tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : tone === 'danger' ? 'text-danger' : 'text-fg-muted'
  return (
    <p className={`mt-1.5 flex items-start gap-2 text-[15px] ${tone ? 'text-fg' : 'text-fg-muted'}`}>
      {Icon && <Icon size={17} className={`mt-0.5 shrink-0 ${color}`} />}
      <span>{children}</span>
    </p>
  )
}
