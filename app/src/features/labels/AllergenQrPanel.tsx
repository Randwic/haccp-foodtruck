// QR code des allergènes (lot 10) : le gérant publie le tableau actuel ; le QR code imprimé sur le comptoir
// ouvre la page publique /allergenes sur le téléphone du client. Publier à nouveau après chaque changement de carte.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { renderSVG } from 'uqr'
import type { PublishedAllergenBoard } from '../../manager/api.ts'
import { errorText } from '../../manager/api.ts'
import { Badge, Button, Notice, useToast } from '../../ui/components/index.ts'
import { useOnline } from '../../ui/hooks/useOnline.ts'
import { IconPrint, IconQr } from '../../ui/icons.tsx'
import { ManagerReauth, useManagerSession } from '../management/useManagerSession.tsx'
import type { AllergenTableGroup } from './allergenTable.ts'
import { publicAllergenUrl, sameBoard, toBoardData } from './board.ts'
import { printSheet } from './LabelPreview.tsx'

export function AllergenQrPanel({ groups, updatedLabel, establishmentName, timeZone }: { groups: AllergenTableGroup[]; updatedLabel: string; establishmentName: string; timeZone: string }) {
  const { auth, setAuth, guarded } = useManagerSession()
  const online = useOnline()
  const toast = useToast()
  const [board, setBoard] = useState<PublishedAllergenBoard | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [login, setLogin] = useState(false)
  const url = publicAllergenUrl(location.origin)
  const svg = useMemo(() => renderSVG(url, { border: 2, ecc: 'M' }), [url])
  const current = useMemo(() => toBoardData(groups, updatedLabel, establishmentName), [groups, updatedLabel, establishmentName])
  const supported = typeof guarded.getAllergenBoard === 'function' && typeof guarded.publishAllergenBoard === 'function'

  const load = useCallback(async () => {
    if (!supported || auth.kind !== 'ok' || !online) return
    try {
      setBoard(await guarded.getAllergenBoard!())
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [guarded, auth.kind, online, supported])
  useEffect(() => {
    void load()
  }, [load])

  const publish = async () => {
    setBusy(true)
    setError(null)
    try {
      setBoard(await guarded.publishAllergenBoard!(current))
      toast('Tableau publié : le QR code affiche la nouvelle version', 'ok')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (!supported) return null
  const upToDate = board ? sameBoard(board.data, current) : false
  const publishedOn = board ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(board.published_at)) : ''

  return (
    <section aria-labelledby="qr-title" className="mt-8 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-1 basis-72">
          <h2 id="qr-title" className="flex items-center gap-2 text-[20px] font-bold text-fg">
            <IconQr size={22} className="text-accent" />
            QR code pour les clients
          </h2>
          <p className="mt-1.5 text-[15px] text-fg-muted">
            Posé sur le comptoir, il ouvre ce tableau sur le téléphone du client, sans application ni compte. Le client voit la version que vous avez publiée : publiez à nouveau après chaque changement de carte
            (plat du mois…).
          </p>
          <div className="mt-4">
            {!online ? (
              <Notice tone="info">Connexion Internet nécessaire pour publier.</Notice>
            ) : auth.kind === 'checking' ? (
              <p className="text-[15px] text-fg-muted">Vérification de la session…</p>
            ) : auth.kind === 'needed' ? (
              login ? (
                <ManagerReauth
                  notice={auth.notice}
                  intro="Publier le tableau demande le mot de passe de votre compte gérant."
                  onDone={() => {
                    setAuth({ kind: 'ok' })
                    setLogin(false)
                  }}
                />
              ) : (
                <Button variant="secondary" onClick={() => setLogin(true)}>
                  Se connecter pour publier
                </Button>
              )
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {board === undefined ? (
                  <span className="text-[15px] text-fg-muted">Lecture…</span>
                ) : board === null ? (
                  <Badge tone="warn">Pas encore publié</Badge>
                ) : upToDate ? (
                  <Badge tone="ok">À jour · publié le {publishedOn}</Badge>
                ) : (
                  <Badge tone="warn">Carte modifiée depuis le {publishedOn}</Badge>
                )}
                {board !== undefined && (!upToDate || board === null) && (
                  <Button onClick={publish} disabled={busy || groups.length === 0} icon={<IconQr size={18} />}>
                    {busy ? 'Publication…' : board === null ? 'Publier le tableau' : 'Publier la mise à jour'}
                  </Button>
                )}
              </div>
            )}
            {error && (
              <div className="mt-3">
                <Notice>{error}</Notice>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col items-center gap-3">
          <div className="h-44 w-44 rounded-xl bg-white p-1 [&>svg]:h-full [&>svg]:w-full" role="img" aria-label={`QR code vers ${url}`} dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="max-w-48 text-center text-[13px] break-all text-fg-muted">{url}</p>
          <Button variant="secondary" onClick={() => printSheet('qr')} icon={<IconPrint size={18} />}>
            Imprimer le QR code
          </Button>
        </div>
      </div>
      <QrPrintSheet svg={svg} url={url} name={establishmentName} />
    </section>
  )
}

/** Feuille A4 imprimée : grand QR code, noir sur blanc, à plastifier et poser sur le comptoir. */
function QrPrintSheet({ svg, url, name }: { svg: string; url: string; name: string }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div id="qr-print-root" aria-hidden="true" style={{ width: '210mm', minHeight: '280mm', background: '#fff', color: '#000', fontFamily: 'system-ui, sans-serif', textAlign: 'center', paddingTop: '25mm' }}>
      <style>{'@page { size: A4 portrait; margin: 10mm } #qr-print-root svg { width: 100%; height: 100% }'}</style>
      <div style={{ fontSize: '40pt', fontWeight: 800 }}>Allergènes</div>
      <div style={{ fontSize: '18pt', marginTop: '6mm' }}>Scannez avec l’appareil photo de votre téléphone</div>
      <div style={{ width: '120mm', height: '120mm', margin: '14mm auto 0' }} dangerouslySetInnerHTML={{ __html: svg }} />
      <div style={{ fontSize: '12pt', marginTop: '8mm' }}>{url}</div>
      <div style={{ fontSize: '16pt', marginTop: '14mm', fontWeight: 700 }}>Une allergie ? Parlez-nous-en avant de commander.</div>
      {name && <div style={{ fontSize: '14pt', marginTop: '6mm' }}>{name}</div>}
    </div>,
    document.body,
  )
}
