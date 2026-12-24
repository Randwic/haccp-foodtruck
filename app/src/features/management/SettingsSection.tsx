import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { normalizeServiceDays, WEEKDAY_LABELS, WEEKDAYS } from '../../../../shared/serviceDays.ts'
import { errorText, type ManagerSettings } from '../../manager/api.ts'
import { oilSettingsError, openingDateError, thermometerSettingsError } from '../../manager/helpers.ts'
import { useManager } from '../../manager/ManagerContext.tsx'
import { formatNumber } from '../../ui/numberPad.ts'
import { Button, Notice, TextField } from '../../ui/components/index.ts'
import { IconClose, IconLogOut, IconMinus, IconPlus } from '../../ui/icons.tsx'
import { isValidCheckTime, MAX_CHECK_TIMES, MIN_CHECK_TIMES } from '../temperatures/schedule.ts'
import { ConfirmModal, useManagement } from './common.tsx'

const MIN_LOCK = 1
const MAX_LOCK = 30
const MIN_DLC_DAYS = 0
const MAX_DLC_DAYS = 30
const OIL_MAX_MIN = 10
const OIL_MAX_MAX = 30
const OIL_STEP = 0.5
const THERMO_TOL_MIN = 0.1
const THERMO_TOL_MAX = 2
const THERMO_TOL_STEP = 0.1
/** Fréquences proposées pour la vérification des thermomètres (jours). */
const THERMO_DAYS = [1, 7, 14, 30, 60, 90, 180, 365] as const
const round1 = (v: number) => Math.round(v * 10) / 10

/** Première heure ronde libre, pour « Ajouter une heure ». */
function nextFreeTime(times: string[]): string {
  for (const h of [12, 14, 10, 16, 20, 6, 22, 8, 18]) {
    const t = `${String(h).padStart(2, '0')}:00`
    if (!times.includes(t)) return t
  }
  return '12:30'
}

/** Gestion › Réglages : nom de l'établissement, heures de relevé, verrouillage automatique, déconnexion gérant. */
/** Proposition par défaut quand on active « Pas encore ouvert » : le 1er du mois, dans 3 mois. */
function defaultOpeningDate(): string {
  const d = new Date()
  const t = new Date(d.getFullYear(), d.getMonth() + 3, 1)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-01`
}

/** Bloc de réglages : un titre clair, une phrase d'explication facultative. */
function SettingsGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden="true">
        <h3 className="text-[19px] font-bold text-fg">{title}</h3>
        {hint && <p className="mt-1 text-[15px] text-fg-muted">{hint}</p>}
      </div>
      {children}
    </fieldset>
  )
}

function snapshotOf(s: ManagerSettings): string {
  return JSON.stringify([s.establishment_name.trim(), s.auto_lock_minutes, [...s.daily_check_times].sort(), s.missed_slot_carry_over, s.service_assistant ?? true, s.thaw_dlc_days, s.oil_polar_max, s.oil_polar_warn, s.thermometer_tolerance_c, s.thermometer_check_days, s.opening_date ?? null, normalizeServiceDays(s.service_days)])
}

export function SettingsSection({ onSignedOut }: { onSignedOut: () => void }) {
  const manager = useManager()
  const { run } = useManagement()
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState(5)
  const [times, setTimes] = useState<string[]>([])
  const [carryOver, setCarryOver] = useState(true)
  const [assistant, setAssistant] = useState(true)
  const [dlcDays, setDlcDays] = useState(3)
  const [oilMax, setOilMax] = useState(25)
  const [oilWarn, setOilWarn] = useState(22)
  const [thermoTol, setThermoTol] = useState(1)
  const [thermoDays, setThermoDays] = useState(30)
  /** Jour d'ouverture « AAAA-MM-JJ », null = déjà ouvert. */
  const [openingDate, setOpeningDate] = useState<string | null>(null)
  /** Jours de travail cochés (1 = lundi … 7 = dimanche). */
  const [workDays, setWorkDays] = useState<number[]>([...WEEKDAYS])
  const [timesError, setTimesError] = useState<string>()
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  /** Valeurs enregistrées sur le serveur (pour signaler les modifications pas encore enregistrées). */
  const [saved, setSaved] = useState('')
  const snapshot = JSON.stringify([name.trim(), minutes, [...times].sort(), carryOver, assistant, dlcDays, oilMax, oilWarn, thermoTol, thermoDays, openingDate, normalizeServiceDays(workDays)])
  const dirty = loaded && saved !== '' && snapshot !== saved

  useEffect(() => {
    let alive = true
    manager.getSettings().then(
      (s) => {
        if (!alive) return
        setName(s.establishment_name)
        setMinutes(s.auto_lock_minutes)
        setTimes(s.daily_check_times)
        setCarryOver(s.missed_slot_carry_over)
        setAssistant(s.service_assistant ?? true)
        setDlcDays(s.thaw_dlc_days)
        setOilMax(s.oil_polar_max)
        setOilWarn(s.oil_polar_warn)
        setThermoTol(s.thermometer_tolerance_c)
        setThermoDays(s.thermometer_check_days)
        setOpeningDate(s.opening_date ?? null)
        setWorkDays(normalizeServiceDays(s.service_days) ?? [...WEEKDAYS])
        setSaved(snapshotOf(s))
        setLoaded(true)
      },
      (e) => alive && setLoadError(errorText(e)),
    )
    return () => {
      alive = false
    }
  }, [manager])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setNameError('Le nom de l’établissement est obligatoire.')
    if (times.length < MIN_CHECK_TIMES || times.length > MAX_CHECK_TIMES || !times.every(isValidCheckTime)) {
      return setTimesError(`Indiquez de ${MIN_CHECK_TIMES} à ${MAX_CHECK_TIMES} heures complètes (heures et minutes).`)
    }
    if (new Set(times).size !== times.length) return setTimesError('Chaque heure ne doit apparaître qu’une fois.')
    const oilError = oilSettingsError(oilMax, oilWarn)
    if (oilError) return setError(oilError)
    const thermoError = thermometerSettingsError({ thermometer_tolerance_c: thermoTol, thermometer_check_days: thermoDays })
    if (thermoError) return setError(thermoError)
    const openingError = openingDateError(openingDate)
    if (openingError) return setError(openingError)
    setBusy(true)
    setError(null)
    try {
      const s = await run(
        () => manager.saveSettings({
            establishment_name: name.trim(),
            auto_lock_minutes: minutes,
            daily_check_times: [...times].sort(),
            missed_slot_carry_over: carryOver,
            thaw_dlc_days: dlcDays,
            oil_polar_max: oilMax,
            oil_polar_warn: oilWarn,
            thermometer_tolerance_c: thermoTol,
            thermometer_check_days: thermoDays,
            opening_date: openingDate,
            service_days: normalizeServiceDays(workDays),
            service_assistant: assistant,
          }),
        'Réglages enregistrés',
      )
      setName(s.establishment_name)
      setMinutes(s.auto_lock_minutes)
      setTimes(s.daily_check_times)
      setCarryOver(s.missed_slot_carry_over)
      setAssistant(s.service_assistant ?? true)
      setDlcDays(s.thaw_dlc_days)
      setOilMax(s.oil_polar_max)
      setOilWarn(s.oil_polar_warn)
      setThermoTol(s.thermometer_tolerance_c)
      setThermoDays(s.thermometer_check_days)
      setOpeningDate(s.opening_date ?? null)
      setWorkDays(normalizeServiceDays(s.service_days) ?? [...WEEKDAYS])
      setSaved(snapshotOf(s))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (loadError) return <Notice>{loadError}</Notice>
  if (!loaded) return <p className="text-[17px] text-fg-muted">Chargement…</p>

  const step = (d: number) => setMinutes((m) => Math.min(MAX_LOCK, Math.max(MIN_LOCK, m + d)))
  const stepDlc = (d: number) => setDlcDays((m) => Math.min(MAX_DLC_DAYS, Math.max(MIN_DLC_DAYS, m + d)))
  const stepOilMax = (d: number) => {
    const next = round1(Math.min(OIL_MAX_MAX, Math.max(OIL_MAX_MIN, oilMax + d)))
    setOilMax(next)
    if (oilWarn >= next) setOilWarn(round1(next - OIL_STEP))
  }
  const stepOilWarn = (d: number) => setOilWarn((w) => round1(Math.min(oilMax - OIL_STEP, Math.max(OIL_STEP, w + d))))
  const stepThermoTol = (d: number) => setThermoTol((t) => round1(Math.min(THERMO_TOL_MAX, Math.max(THERMO_TOL_MIN, t + d))))
  const stepThermoDays = (d: 1 | -1) =>
    setThermoDays((cur) => {
      if (d > 0) return THERMO_DAYS.find((x) => x > cur) ?? cur
      return [...THERMO_DAYS].reverse().find((x) => x < cur) ?? cur
    })
  const stepBtn = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-elevated text-fg shadow-card transition-transform active:scale-[0.96] active:bg-pressed disabled:opacity-40'

  return (
    <section aria-labelledby="settings-title" className="max-w-2xl">
      <h2 id="settings-title" className="sr-only">
        Réglages
      </h2>
      <form onSubmit={submit} noValidate className="space-y-5">
        <SettingsGroup title="Aides sur l’accueil" hint="Activez ou désactivez ce qui s’affiche sur l’écran Aujourd’hui.">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p id="assistant-label" className="mb-1.5 text-[15px] font-semibold text-fg">
              « Je commence / Je termine mon service »
            </p>
            <p id="assistant-hint" className="text-[15px] text-fg-muted">
              {assistant
                ? 'Activé : deux boutons sur l’accueil donnent la liste de ce qu’il y a à faire en arrivant et avant de partir, avec une case par point.'
                : 'Désactivé : les boutons ne sont plus affichés sur l’accueil.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={assistant}
            aria-labelledby="assistant-label"
            aria-describedby="assistant-hint"
            onClick={() => setAssistant((v) => !v)}
            className={`relative mt-1 h-10 w-[4.25rem] shrink-0 rounded-full border transition-colors ${assistant ? 'border-accent bg-accent' : 'border-line-strong bg-sunken'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 left-1 h-[1.875rem] w-[1.875rem] rounded-full shadow-card transition-transform ${assistant ? 'translate-x-7 bg-on-accent' : 'bg-fg-subtle'}`}
            />
          </button>
        </div>
        </SettingsGroup>
        <SettingsGroup title="Mon food truck">
        <TextField label="Nom de l’établissement" hint="Affiché en haut de l’écran et sur les registres." value={name} onChange={(v) => { setName(v); setNameError(undefined) }} error={nameError} autoCapitalize="words" />
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p id="opening-label" className="mb-1.5 text-[15px] font-semibold text-fg">
                Pas encore ouvert
              </p>
              <p id="opening-hint" className="text-[15px] text-fg-muted">
                {openingDate
                  ? 'Jusqu’à la date d’ouverture, les alertes et les rappels (relevés, nettoyage, checklists) sont en pause, sans notification. Vous pouvez faire des saisies d’essai.'
                  : 'Désactivé : l’établissement est ouvert, alertes et rappels actifs.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={openingDate !== null}
              aria-labelledby="opening-label"
              aria-describedby="opening-hint"
              onClick={() => setOpeningDate((v) => (v === null ? defaultOpeningDate() : null))}
              className={`relative mt-1 h-10 w-[4.25rem] shrink-0 rounded-full border transition-colors ${openingDate !== null ? 'border-accent bg-accent' : 'border-line-strong bg-sunken'}`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-1 left-1 h-[1.875rem] w-[1.875rem] rounded-full shadow-card transition-transform ${openingDate !== null ? 'translate-x-7 bg-on-accent' : 'bg-fg-subtle'}`}
              />
            </button>
          </div>
          {openingDate !== null && (
            <label className="mt-3 flex flex-wrap items-center gap-3">
              <span className="text-[15px] text-fg">Date d’ouverture</span>
              <input
                type="date"
                required
                value={openingDate}
                min="2020-01-01"
                max="2100-12-31"
                onChange={(e) => {
                  setOpeningDate(e.target.value || defaultOpeningDate())
                  setError(null)
                }}
                className="min-h-12 rounded-xl border border-line-strong bg-elevated px-3 text-[18px] font-semibold text-fg shadow-card"
              />
            </label>
          )}
        </div>
        <div>
          <p id="work-days-label" className="mb-1.5 text-[15px] font-semibold text-fg">
            Jours de travail
          </p>
          <p id="work-days-hint" className="mb-3 text-[15px] text-fg-muted">
            {workDays.length === WEEKDAYS.length
              ? 'Tous les jours sont cochés : relevés, nettoyage et checklists sont demandés 7 jours sur 7.'
              : 'Les jours non cochés, l’application demande un seul relevé des frigos, à la première heure de relevé, sans nettoyage ni checklists.'}
          </p>
          <div role="group" aria-labelledby="work-days-label" aria-describedby="work-days-hint" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {WEEKDAYS.map((d) => {
              const on = workDays.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_LABELS[d]}
                  disabled={on && workDays.length === 1}
                  onClick={() => setWorkDays((list) => (on ? list.filter((x) => x !== d) : [...list, d].sort((a, b) => a - b)))}
                  className={`min-h-12 rounded-xl border px-2 text-[16px] font-semibold capitalize shadow-card transition-colors ${on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong bg-elevated text-fg-muted'}`}
                >
                  {WEEKDAY_LABELS[d].slice(0, 3)}
                </button>
              )
            })}
          </div>
        </div>
        </SettingsGroup>
        <SettingsGroup title="Relevés de températures">
        <div>
          <p id="check-times-label" className="mb-1.5 text-[15px] font-semibold text-fg">
            Heures des relevés de températures
          </p>
          <p className="mb-3 text-[15px] text-fg-muted">
            Frigos et congélateurs à relever chaque jour à ces heures (heure locale), de {MIN_CHECK_TIMES} à {MAX_CHECK_TIMES} fois par jour.
          </p>
          <ul role="group" aria-labelledby="check-times-label" className="flex flex-wrap gap-3">
            {times.map((t, i) => (
              <li key={i} className="flex items-center gap-1 rounded-xl border border-line-strong bg-elevated py-1 pr-1 pl-3 shadow-card">
                <input
                  type="time"
                  step={60}
                  required
                  value={t}
                  aria-label={`Heure de relevé ${i + 1}`}
                  onChange={(e) => {
                    const v = e.target.value.slice(0, 5)
                    setTimes((list) => list.map((x, j) => (j === i ? v : x)))
                    setTimesError(undefined)
                  }}
                  className="min-h-12 w-[6.5rem] bg-transparent text-[20px] font-semibold text-fg tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    setTimes((list) => list.filter((_, j) => j !== i))
                    setTimesError(undefined)
                  }}
                  disabled={times.length <= MIN_CHECK_TIMES}
                  aria-label={`Retirer l’heure ${t || i + 1}`}
                  className="flex h-12 w-12 items-center justify-center rounded-lg text-fg-muted active:bg-pressed disabled:opacity-35"
                >
                  <IconClose size={20} />
                </button>
              </li>
            ))}
            <li>
              <Button
                variant="secondary"
                onClick={() => {
                  setTimes((list) => [...list, nextFreeTime(list)])
                  setTimesError(undefined)
                }}
                disabled={times.length >= MAX_CHECK_TIMES}
                icon={<IconPlus size={20} />}
              >
                Ajouter une heure
              </Button>
            </li>
          </ul>
          {timesError && (
            <div className="mt-3">
              <Notice>{timesError}</Notice>
            </div>
          )}
        </div>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p id="carry-over-label" className="mb-1.5 text-[15px] font-semibold text-fg">
              Créneau oublié la veille reste à faire
            </p>
            <p id="carry-over-hint" className="text-[15px] text-fg-muted">
              {carryOver
                ? 'Activé : si le dernier relevé de la veille manque, il est demandé dès l’ouverture, avant le premier créneau du jour.'
                : 'Désactivé : rien n’est « à faire » avant le premier créneau du jour.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={carryOver}
            aria-labelledby="carry-over-label"
            aria-describedby="carry-over-hint"
            onClick={() => setCarryOver((v) => !v)}
            className={`relative mt-1 h-10 w-[4.25rem] shrink-0 rounded-full border transition-colors ${carryOver ? 'border-accent bg-accent' : 'border-line-strong bg-sunken'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 left-1 h-[1.875rem] w-[1.875rem] rounded-full shadow-card transition-transform ${carryOver ? 'translate-x-7 bg-on-accent' : 'bg-fg-subtle'}`}
            />
          </button>
        </div>
        </SettingsGroup>
        <SettingsGroup title="Décongélation">
        <div>
          <p id="dlc-label" className="mb-1.5 text-[15px] font-semibold text-fg">
            DLC après décongélation (jours)
          </p>
          <p className="mb-3 text-[15px] text-fg-muted">DLC proposée à la fin d’une décongélation : date de fin + ce nombre de jours (modifiable à chaque saisie). À fixer selon votre PMS.</p>
          <div className="flex items-center gap-4" role="group" aria-labelledby="dlc-label">
            <button type="button" className={stepBtn} onClick={() => stepDlc(-1)} disabled={dlcDays <= MIN_DLC_DAYS} aria-label="Diminuer d’un jour">
              <IconMinus size={22} />
            </button>
            <output aria-live="polite" className="min-w-28 text-center text-[28px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
              J+{dlcDays}
            </output>
            <button type="button" className={stepBtn} onClick={() => stepDlc(1)} disabled={dlcDays >= MAX_DLC_DAYS} aria-label="Augmenter d’un jour">
              <IconPlus size={22} />
            </button>
          </div>
          <p className="mt-2 text-[15px] text-fg-subtle">
            Entre {MIN_DLC_DAYS} et {MAX_DLC_DAYS} jours.
          </p>
        </div>
        </SettingsGroup>
        <SettingsGroup title="Friteuses">
        <div>
          <p id="oil-label" className="mb-1.5 text-[15px] font-semibold text-fg">
            Huiles de friture : composés polaires
          </p>
          <p className="mb-3 text-[15px] text-fg-muted">
            Limite réglementaire : 25 % (décret n° 2008-184). Au-delà de la limite, le contrôle est hors limite et une action corrective est exigée ; à partir du seuil d’alerte, il est signalé « à surveiller ».
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <div role="group" aria-labelledby="oil-max-label">
              <p id="oil-max-label" className="mb-2 text-[15px] text-fg">
                Limite
              </p>
              <div className="flex items-center gap-3">
                <button type="button" className={stepBtn} onClick={() => stepOilMax(-OIL_STEP)} disabled={oilMax <= OIL_MAX_MIN} aria-label="Diminuer la limite">
                  <IconMinus size={22} />
                </button>
                <output aria-live="polite" aria-label={`Limite : ${formatNumber(oilMax)} %`} className="min-w-24 text-center text-[28px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
                  {formatNumber(oilMax)} %
                </output>
                <button type="button" className={stepBtn} onClick={() => stepOilMax(OIL_STEP)} disabled={oilMax >= OIL_MAX_MAX} aria-label="Augmenter la limite">
                  <IconPlus size={22} />
                </button>
              </div>
              <p className="mt-2 text-[14px] text-fg-subtle">
                Entre {OIL_MAX_MIN} et {OIL_MAX_MAX} %.
              </p>
            </div>
            <div role="group" aria-labelledby="oil-warn-label">
              <p id="oil-warn-label" className="mb-2 text-[15px] text-fg">
                Seuil d’alerte
              </p>
              <div className="flex items-center gap-3">
                <button type="button" className={stepBtn} onClick={() => stepOilWarn(-OIL_STEP)} disabled={oilWarn <= OIL_STEP} aria-label="Diminuer le seuil d’alerte">
                  <IconMinus size={22} />
                </button>
                <output aria-live="polite" aria-label={`Seuil d’alerte : ${formatNumber(oilWarn)} %`} className="min-w-24 text-center text-[28px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
                  {formatNumber(oilWarn)} %
                </output>
                <button type="button" className={stepBtn} onClick={() => stepOilWarn(OIL_STEP)} disabled={oilWarn >= oilMax - OIL_STEP} aria-label="Augmenter le seuil d’alerte">
                  <IconPlus size={22} />
                </button>
              </div>
              <p className="mt-2 text-[14px] text-fg-subtle">Inférieur à la limite.</p>
            </div>
          </div>
          {oilMax > 25 && (
            <div className="mt-3">
              <Notice tone="warn">Une limite au-delà de 25 % dépasse la limite réglementaire.</Notice>
            </div>
          )}
        </div>
        </SettingsGroup>
        <SettingsGroup title="Thermomètres">
        <div>
          <p id="thermo-label" className="mb-1.5 text-[15px] font-semibold text-fg">
            Vérification des thermomètres
          </p>
          <p className="mb-3 text-[15px] text-fg-muted">
            Chaque sonde est contrôlée (eau glacée à 0 °C, eau bouillante ou thermomètre de référence). Au-delà de l’écart admis, le thermomètre est jugé « hors tolérance » et une action corrective est exigée.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <div role="group" aria-labelledby="thermo-tol-label">
              <p id="thermo-tol-label" className="mb-2 text-[15px] text-fg">
                Écart admis
              </p>
              <div className="flex items-center gap-3">
                <button type="button" className={stepBtn} onClick={() => stepThermoTol(-THERMO_TOL_STEP)} disabled={thermoTol <= THERMO_TOL_MIN} aria-label="Diminuer l’écart admis">
                  <IconMinus size={22} />
                </button>
                <output aria-live="polite" aria-label={`Écart admis : ${formatNumber(thermoTol)} °C`} className="min-w-24 text-center text-[28px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
                  ± {formatNumber(thermoTol)} °C
                </output>
                <button type="button" className={stepBtn} onClick={() => stepThermoTol(THERMO_TOL_STEP)} disabled={thermoTol >= THERMO_TOL_MAX} aria-label="Augmenter l’écart admis">
                  <IconPlus size={22} />
                </button>
              </div>
              <p className="mt-2 text-[14px] text-fg-subtle">
                Entre {formatNumber(THERMO_TOL_MIN)} et {THERMO_TOL_MAX} °C.
              </p>
            </div>
            <div role="group" aria-labelledby="thermo-days-label">
              <p id="thermo-days-label" className="mb-2 text-[15px] text-fg">
                Fréquence
              </p>
              <div className="flex items-center gap-3">
                <button type="button" className={stepBtn} onClick={() => stepThermoDays(-1)} disabled={thermoDays <= THERMO_DAYS[0]} aria-label="Vérifier plus souvent">
                  <IconMinus size={22} />
                </button>
                <output aria-live="polite" aria-label={`Fréquence : tous les ${thermoDays} jours`} className="min-w-24 text-center text-[22px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
                  {thermoDays === 1 ? 'chaque jour' : `${thermoDays} jours`}
                </output>
                <button type="button" className={stepBtn} onClick={() => stepThermoDays(1)} disabled={thermoDays >= THERMO_DAYS[THERMO_DAYS.length - 1]} aria-label="Vérifier moins souvent">
                  <IconPlus size={22} />
                </button>
              </div>
              <p className="mt-2 text-[14px] text-fg-subtle">Au moins une vérification par thermomètre sur cette durée.</p>
            </div>
          </div>
        </div>
        </SettingsGroup>
        <SettingsGroup title="Sécurité">
        <div>
          <p id="lock-label" className="mb-1.5 text-[15px] font-semibold text-fg">
            Verrouillage automatique
          </p>
          <p className="mb-3 text-[15px] text-fg-muted">L’app revient à l’écran des codes PIN après ce délai sans activité.</p>
          <div className="flex items-center gap-4" role="group" aria-labelledby="lock-label">
            <button type="button" className={stepBtn} onClick={() => step(-1)} disabled={minutes <= MIN_LOCK} aria-label="Diminuer d’une minute">
              <IconMinus size={22} />
            </button>
            <output aria-live="polite" className="min-w-28 text-center text-[28px] font-semibold tracking-[-0.02em] text-fg tabular-nums">
              {minutes} min
            </output>
            <button type="button" className={stepBtn} onClick={() => step(1)} disabled={minutes >= MAX_LOCK} aria-label="Augmenter d’une minute">
              <IconPlus size={22} />
            </button>
          </div>
          <p className="mt-2 text-[15px] text-fg-subtle">
            Entre {MIN_LOCK} et {MAX_LOCK} minutes.
          </p>
        </div>
        </SettingsGroup>
        {error && <Notice>{error}</Notice>}
        <div className={`sticky bottom-0 z-10 -mx-4 border-t px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border ${dirty ? 'border-accent/40 bg-elevated shadow-card' : 'border-transparent'}`}>
          {dirty && <p className="mb-2 text-[15px] font-semibold text-accent">Modifications pas encore enregistrées</p>}
          <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
            {busy ? 'Enregistrement…' : 'Enregistrer les réglages'}
          </Button>
        </div>
      </form>

      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <h3 className="text-[17px] font-semibold text-fg">Compte gérant</h3>
        <p className="mt-1 text-[15px] text-fg-muted">Sur un appareil partagé, déconnectez-vous après vos réglages : le mot de passe sera redemandé la prochaine fois.</p>
        <Button variant="secondary" className="mt-4" onClick={() => setConfirmSignOut(true)} icon={<IconLogOut size={20} />}>
          Se déconnecter du compte gérant
        </Button>
      </div>
      <ConfirmModal
        open={confirmSignOut}
        title="Se déconnecter ?"
        confirmLabel="Se déconnecter"
        onClose={() => setConfirmSignOut(false)}
        onConfirm={async () => {
          await manager.signOut()
          onSignedOut()
        }}
      >
        <p>Les saisies et la synchronisation de l’appareil continuent normalement. Seul l’accès à la Gestion demandera à nouveau le mot de passe.</p>
      </ConfirmModal>
    </section>
  )
}
