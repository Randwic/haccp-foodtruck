// Journal du service (lot 10) : le lieu du jour, les plats servis (carte + plat du mois + saisie libre),
// le nombre approximatif de clients. Une ligne par jour de service ; une modification passe par une
// correction (l'original reste barré dans l'historique).
import { useMemo, useState } from 'react'
import type { ServiceDayPayload } from '../../../../shared/payloads.ts'
import type { HaccpRecord } from '../../../../shared/types.ts'
import { LIMITS } from '../../../../shared/validation.ts'
import { Badge, Button, Notice, TextField, useToast } from '../../ui/components/index.ts'
import { formatLongDate } from '../../ui/format.ts'
import { useNow } from '../../ui/hooks/useNow.ts'
import { IconCheck, IconClose, IconEdit, IconJournal, IconLocation, IconPlus, IconTemperature } from '../../ui/icons.tsx'
import { TextArea } from '../cleaning/parts.tsx'
import { BackButton, EmptyCard, EntryLayout, EntryTrail, ErrorNotice, PageTitle, ReasonField, SectionLabel, StickyActions, SyncBadge, chipClass, entryRecords, useAuthorName, useRecordSaver } from '../processes/common.tsx'
import {
  asServiceDay,
  describeService,
  makeServicePayload,
  menuDishes,
  parseCovers,
  recentLocations,
  sameService,
  serviceDayOf,
  todayAndYesterday,
  type ServiceDayEntry,
} from './model.ts'
import { useServiceData, type ServiceData } from './useServiceData.ts'

type View = { name: 'home' } | { name: 'new'; day?: string } | { name: 'correct'; entryId: string }

/** Jour AAAA-MM-JJ affiché « lundi 7 décembre » (midi local : pas de souci de fuseau). */
export const dayLabel = (day: string, timeZone: string) => formatLongDate(new Date(`${day}T12:00:00.000Z`), timeZone)

export function JournalScreen({ onBack, onOpenTemperatures, backLabel = 'Accueil' }: { onBack: () => void; onOpenTemperatures?: () => void; backLabel?: string }) {
  const { data, error, reload } = useServiceData()
  const [view, setView] = useState<View>({ name: 'home' })
  const now = useNow(60_000)

  if (error && !data) return <Main><Notice>Lecture impossible : {error}</Notice></Main>
  if (!data) return <Main><p className="text-[17px] text-fg-muted">Chargement…</p></Main>

  if (view.name === 'new' || view.name === 'correct') {
    const entry = view.name === 'correct' ? data.days.find((d) => d.id === view.entryId) : undefined
    return (
      <Main>
        <BackButton label="Journal du service" onClick={() => setView({ name: 'home' })} />
        {view.name === 'correct' && !entry ? (
          <Notice>Journal introuvable.</Notice>
        ) : (
          <ServiceDayForm
            key={view.name === 'correct' ? view.entryId : (view.day ?? 'new')}
            data={data}
            now={now}
            initialDay={view.name === 'new' ? view.day : undefined}
            correcting={entry}
            onEditExisting={(e) => setView({ name: 'correct', entryId: e.id })}
            onCancel={() => setView({ name: 'home' })}
            onSaved={async () => {
              await reload()
              setView({ name: 'home' })
            }}
          />
        )}
      </Main>
    )
  }

  const { today, yesterday } = todayAndYesterday(now, data.timeZone)
  const todayEntry = serviceDayOf(data.days, today)
  const yesterdayEntry = serviceDayOf(data.days, yesterday)
  return (
    <Main>
      <BackButton label={backLabel} onClick={onBack} />
      <PageTitle
        title="Journal du service"
        subtitle="Où vous étiez et ce que vous avez servi : utile en cas de rappel produit ou de client malade."
        actions={
          !todayEntry && (
            <Button onClick={() => setView({ name: 'new' })} icon={<IconPlus size={20} />}>
              Remplir le journal du jour
            </Button>
          )
        }
      />
      <section aria-labelledby="journal-today" className="mb-6 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <h2 id="journal-today" className="text-[15px] font-semibold text-fg-muted first-letter:uppercase">
          Aujourd’hui, {dayLabel(today, data.timeZone)}
        </h2>
        {todayEntry ? (
          <DaySummary entry={todayEntry} data={data} onCorrect={() => setView({ name: 'correct', entryId: todayEntry.id })} />
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[17px] text-fg">Pas encore rempli.</p>
            <div className="flex flex-wrap gap-2">
              {!yesterdayEntry && (
                <Button variant="secondary" onClick={() => setView({ name: 'new', day: yesterday })}>
                  Remplir pour hier
                </Button>
              )}
              <Button onClick={() => setView({ name: 'new' })} icon={<IconJournal size={20} />}>
                Remplir
              </Button>
            </div>
          </div>
        )}
        {onOpenTemperatures && (
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4 text-[15px] text-fg-muted">
            <IconTemperature size={18} className="shrink-0 text-accent" />
            <span>Arrivé sur place ? Relevez la température des frigos après la route.</span>
            <Button variant="ghost" onClick={onOpenTemperatures} className="-ml-3 px-3 text-accent">
              Relever les températures
            </Button>
          </p>
        )}
      </section>
      <SectionLabel>Jours précédents</SectionLabel>
      {data.days.filter((d) => d.payload.service_date !== today).length === 0 ? (
        <EmptyCard>Aucun journal pour le moment.</EmptyCard>
      ) : (
        <ul className="space-y-3">
          {data.days
            .filter((d) => d.payload.service_date !== today)
            .slice(0, 60)
            .map((e) => (
              <li key={e.id} className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
                <p className="text-[15px] font-semibold text-fg-muted first-letter:uppercase">{dayLabel(e.payload.service_date, data.timeZone)}</p>
                <DaySummary entry={e} data={data} onCorrect={() => setView({ name: 'correct', entryId: e.id })} />
              </li>
            ))}
        </ul>
      )}
    </Main>
  )
}

function DaySummary({ entry, data, onCorrect }: { entry: ServiceDayEntry; data: ServiceData; onCorrect: () => void }) {
  const author = useAuthorName(data.staff)
  const p = entry.payload
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[18px] font-semibold text-fg">
            <IconLocation size={20} className="shrink-0 text-accent" />
            {p.location}
            {entry.corrected && <Badge tone="info">Corrigé</Badge>}
          </p>
          <p className="mt-1 text-[16px] text-fg">{p.dishes.length > 0 ? p.dishes.join(', ') : 'Aucun plat noté'}</p>
          <p className="mt-1 text-[15px] text-fg-muted">
            {typeof p.covers === 'number' ? `Environ ${p.covers} client${p.covers > 1 ? 's' : ''} · ` : ''}
            par {author(entry.authorId)}
            {p.comment ? ` · ${p.comment}` : ''}
          </p>
          <EntryTrail entry={entry} tz={data.timeZone} author={author} describe={(x) => { const s = asServiceDay(x); return s ? describeService(s) : '—' }} />
        </div>
        <div className="flex items-center gap-2">
          <SyncBadge records={entryRecords(entry)} />
          <Button variant="secondary" onClick={onCorrect} icon={<IconEdit size={18} />}>
            Modifier
          </Button>
        </div>
      </div>
    </div>
  )
}

function ServiceDayForm(props: {
  data: ServiceData
  now: Date
  initialDay?: string
  correcting?: ServiceDayEntry
  onEditExisting: (e: ServiceDayEntry) => void
  onSaved: (rec: HaccpRecord, p: ServiceDayPayload) => void
  onCancel: () => void
}) {
  const { data } = props
  const toast = useToast()
  const { save, busy, error } = useRecordSaver()
  const c = props.correcting
  const { today, yesterday } = todayAndYesterday(props.now, data.timeZone)
  const carte = useMemo(() => menuDishes(data.recipes), [data.recipes])
  const locations = useMemo(() => recentLocations(data.days), [data.days])
  const [day, setDay] = useState(c?.payload.service_date ?? props.initialDay ?? today)
  const [location, setLocation] = useState(c?.payload.location ?? '')
  // Nouveau journal : toute la carte est cochée ; on décoche ce qui n'a pas été servi.
  const [dishes, setDishes] = useState<string[]>(c ? [...c.payload.dishes] : carte)
  const [extra, setExtra] = useState('')
  const [coversText, setCoversText] = useState(c && typeof c.payload.covers === 'number' ? String(c.payload.covers) : '')
  const [comment, setComment] = useState(c?.payload.comment ?? '')
  const [reason, setReason] = useState('')

  const covers = parseCovers(coversText)
  const existing = !c ? serviceDayOf(data.days, day) : null
  const payload = location.trim() && covers !== undefined ? makeServicePayload({ day, location, dishes, covers, comment }) : null
  const unchanged = c && payload ? sameService(c.payload, payload) : false
  const canSave = payload !== null && !busy && !existing && dishes.length <= LIMITS.serviceDishesMax && (!c || (reason.trim() !== '' && !unchanged))
  const others = dishes.filter((d) => !carte.includes(d))

  const toggle = (d: string) => setDishes((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d]))
  const addExtra = () => {
    const n = extra.trim()
    if (!n) return
    setDishes((list) => (list.some((x) => x.toLocaleLowerCase('fr-FR') === n.toLocaleLowerCase('fr-FR')) ? list : [...list, n]))
    setExtra('')
  }

  const submit = async () => {
    if (!payload) return
    const rec = c
      ? await save('correction', { reason: reason.trim(), replacement: { ...payload } }, { supersedes_id: c.latest.id, ctx: { supersededType: 'service_day' } })
      : await save('service_day', { ...payload })
    if (!rec) return
    toast(c ? 'Correction enregistrée' : `Journal enregistré : ${payload.location}`, 'ok')
    props.onSaved(rec, payload)
  }

  const dayChoices = c ? [c.payload.service_date] : [today, yesterday]
  return (
    <EntryLayout
      left={
        <>
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <IconJournal size={24} />
            </span>
            <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-fg sm:text-[32px]">{c ? 'Corriger le journal' : 'Journal du service'}</h1>
          </div>
          <div role="radiogroup" aria-label="Jour du service" className="mt-6">
            <p className="mb-2 text-[15px] font-semibold text-fg">Jour</p>
            <div className="flex flex-wrap gap-2">
              {dayChoices.map((d) => (
                <button key={d} type="button" role="radio" aria-checked={day === d} className={chipClass(day === d)} onClick={() => setDay(d)}>
                  <span className="first-letter:uppercase">{d === today ? 'Aujourd’hui' : d === yesterday ? 'Hier' : dayLabel(d, data.timeZone)}</span>
                </button>
              ))}
            </div>
          </div>
          {existing && (
            <div className="mt-4">
              <Notice tone="info">
                Le journal de ce jour est déjà rempli ({existing.payload.location}).{' '}
                <button type="button" className="font-semibold text-accent underline" onClick={() => props.onEditExisting(existing)}>
                  Le modifier
                </button>
              </Notice>
            </div>
          )}
          <div className="mt-6">
            <TextField
              label="Lieu du service"
              hint="Marché, parking, événement, privatisation…"
              value={location}
              onChange={setLocation}
              maxLength={LIMITS.serviceLocationMax}
              autoCapitalize="sentences"
              placeholder="ex. Marché de Lisieux"
              below={
                locations.filter((l) => l !== location.trim()).length > 0 && (
                  <div role="group" aria-label="Lieux récents" className="mt-2.5 flex flex-wrap gap-2">
                    {locations
                      .filter((l) => l !== location.trim())
                      .map((l) => (
                        <button key={l} type="button" className={chipClass(false)} onClick={() => setLocation(l)}>
                          {l}
                        </button>
                      ))}
                  </div>
                )
              }
            />
          </div>
          <div className="mt-6">
            <p className="text-[15px] font-semibold text-fg">Plats servis</p>
            <p className="mt-0.5 text-[15px] text-fg-muted">
              {carte.length > 0 ? 'Toute la carte est cochée : décochez ce qui n’a pas été servi, ajoutez un plat du jour ou du mois.' : 'Aucun plat sur la carte (Gestion › Recettes › Plats). Ajoutez les plats servis ci-dessous.'}
            </p>
            {carte.length > 0 && (
              <div role="group" aria-label="Plats de la carte" className="mt-3 flex flex-wrap gap-2">
                {carte.map((d) => {
                  const on = dishes.includes(d)
                  return (
                    <button key={d} type="button" aria-pressed={on} className={chipClass(on)} onClick={() => toggle(d)}>
                      {on && <IconCheck size={16} strokeWidth={2.5} className="mr-1.5 inline" />}
                      {d}
                    </button>
                  )
                })}
              </div>
            )}
            {others.length > 0 && (
              <div role="group" aria-label="Autres plats servis" className="mt-3 flex flex-wrap gap-2">
                {others.map((d) => (
                  <button key={d} type="button" className={chipClass(true)} onClick={() => toggle(d)} aria-label={`Retirer ${d}`}>
                    {d}
                    <IconClose size={16} className="ml-1.5 inline" />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField label="Autre plat (plat du mois, du jour…)" value={extra} onChange={setExtra} maxLength={LIMITS.serviceDishMax} autoCapitalize="sentences" onKeyDown={(e) => e.key === 'Enter' && addExtra()} />
              </div>
              <Button variant="secondary" onClick={addExtra} disabled={!extra.trim()} icon={<IconPlus size={18} />}>
                Ajouter
              </Button>
            </div>
          </div>
          <div className="mt-6 max-w-xs">
            <TextField
              label="Nombre de clients (environ, facultatif)"
              value={coversText}
              onChange={setCoversText}
              inputMode="numeric"
              placeholder="ex. 45"
              error={covers === undefined ? `Nombre entier de 0 à ${LIMITS.serviceCoversMax}.` : undefined}
            />
          </div>
          <div className="mt-6">
            <TextArea label="Commentaire (facultatif)" hint="Météo, panne, événement particulier…" value={comment} onChange={setComment} maxLength={LIMITS.serviceCommentMax} rows={2} />
          </div>
          {c && (
            <div className="mt-6 space-y-5">
              <ReasonField value={reason} onChange={setReason} quick={['Erreur de saisie', 'Plat oublié', 'Mauvais lieu']} />
              <Notice tone="info">L’enregistrement d’origine reste visible dans l’historique. Rien n’est supprimé du registre.</Notice>
            </div>
          )}
        </>
      }
      right={
        <div className="space-y-5">
          <div className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
            <p className="text-[15px] font-semibold text-fg">Résumé</p>
            <p className="mt-2 text-[16px] text-fg first-letter:uppercase">{dayLabel(day, data.timeZone)}</p>
            <p className="mt-1 text-[16px] text-fg">{payload ? describeService(payload) : <span className="text-fg-subtle">Indiquez le lieu du service.</span>}</p>
          </div>
          <ErrorNotice error={error} />
          <StickyActions>
            <Button size="lg" block onClick={submit} disabled={!canSave} icon={<IconCheck size={22} strokeWidth={2.25} />}>
              {busy ? 'Enregistrement…' : c ? 'Enregistrer la correction' : 'Enregistrer le journal'}
            </Button>
            <Button variant="ghost" block onClick={props.onCancel}>
              Annuler
            </Button>
          </StickyActions>
        </div>
      }
    />
  )
}

function Main({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-10 sm:px-6 sm:pt-6">{children}</main>
}
