import type { StaffMember } from '../../../shared/types.ts'
import { BrandLogo, BrandStripe } from './brand.tsx'
import { Button } from './components/index.ts'
import { useNow } from './hooks/useNow.ts'
import { formatLongDate, formatShortDate, formatTime, initials } from './format.ts'
import { IconHelp, IconLock } from './icons.tsx'
import { SyncIndicator } from './SyncIndicator.tsx'

export interface AppHeaderProps {
  establishmentName?: string
  timeZone?: string
  staff: StaffMember
  onLock: () => void
  /** Ouvre l'écran Aide (timeline + guide PDF). */
  onHelp?: () => void
  persistentStorage: boolean | null
}

/** Boutons de l'en-tête : carrés de 44 px sur téléphone, pour que tout tienne sur une ligne. */
const ACTION = 'max-sm:min-h-11 max-sm:w-11 max-sm:min-w-11 max-sm:px-0'

/** En-tête de l'app déverrouillée : établissement, date/heure, équipier, synchro, Aide, Verrouiller. */
export function AppHeader({ establishmentName, timeZone, staff, onLock, onHelp, persistentStorage }: AppHeaderProps) {
  const now = useNow(15_000)
  return (
    <header className="bg-surface">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2 sm:gap-4 sm:px-6 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <BrandLogo size={44} glow title={null} className="shrink-0 max-sm:h-9 max-sm:w-9" />
          <div className="min-w-0">
            <div className="truncate text-[17px] leading-tight font-semibold tracking-[-0.01em] text-fg">{establishmentName ?? 'HACCP'}</div>
            {/* Téléphone : l'heure est déjà dans la barre d'état ; on garde qui est connecté. */}
            <div className="mt-0.5 truncate text-[13px] text-fg-muted sm:hidden">
              <span className="font-medium text-fg">{staff.display_name}</span> · {formatShortDate(now, timeZone)}
            </div>
            <div className="mt-0.5 hidden min-w-0 text-[14px] text-fg-muted sm:flex">
              <span className="block min-w-0 truncate first-letter:uppercase">{formatLongDate(now, timeZone)}</span>
              <span className="shrink-0 whitespace-pre">
                {' · '}
                <span className="font-medium tabular-nums text-fg">{formatTime(now, timeZone)}</span>
              </span>
            </div>
          </div>
        </div>
        <SyncIndicator timeZone={timeZone} persistentStorage={persistentStorage} />
        <span className="hidden items-center gap-2.5 sm:flex" aria-label={`Connecté : ${staff.display_name}`}>
          <span className="hidden text-[15px] font-medium text-fg lg:inline">{staff.display_name}</span>
          <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-sunken text-[14px] font-semibold text-fg-muted">
            {initials(staff.display_name)}
          </span>
        </span>
        {onHelp && (
          <Button variant="secondary" onClick={onHelp} icon={<IconHelp size={20} />} aria-label="Aide" className={`px-4 lg:px-5 ${ACTION}`}>
            <span className="hidden lg:inline">Aide</span>
          </Button>
        )}
        <Button variant="secondary" onClick={onLock} icon={<IconLock size={20} />} aria-label="Verrouiller" className={`px-4 sm:px-5 ${ACTION}`}>
          <span className="hidden sm:inline">Verrouiller</span>
        </Button>
      </div>
      <BrandStripe />
    </header>
  )
}
