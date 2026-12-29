import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { appTitle, attach, emptyMetrics, type State } from '../application/diagnostics'
import logo from '../../src-tauri/icons/icon.svg'

const icons = {
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  clear: 'm3 14 10-10q1.5-1.5 3 0l5 5q1.5 1.5 0 3l-9 9H8l-5-5q-1-1 0-2Zm4-4 8 8m-3 3h10',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6q-1.5.9-1.5 2.4m0 3h.01',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  pen: 'm3 21 1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20Zm11-15 4 4M4 16l4 4',
  mouse: 'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0Zm7-3v4',
  wave: 'M2 19v-3m5 3V9m5 10V3m5 16V6m5 13V4',
  tilt: 'M2 20h20M4 20 19 5M14 20a10 10 0 0 0-3-7',
  twist: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  cross: 'M2 12h5m10 0h5M12 2v5m0 10v5M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7Z',
  samples:
    'M3 12h.1m5.9 0h.1m5.9 0h.1m5.9 0h.1M3 7h.1m5.9 0h.1m5.9 0h.1m5.9 0h.1M3 17h.1m5.9 0h.1m5.9 0h.1m5.9 0h.1',
}
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  )
}
function Graph({ graph }: { graph: number[] }) {
  const { t } = useTranslation()
  const curve = graph.map((p, i) => (144 - graph.length + i) * 2 + ',' + (75 - p * 72)).join(' ')
  return (
    <svg
      className="graph"
      role="img"
      aria-label={t('graph')}
      viewBox="0 0 288 78"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
        </linearGradient>
      </defs>
      <path
        className="grid"
        d="M0 3h288M0 27h288M0 51h288M0 75h288M48 3v72M96 3v72M144 3v72M192 3v72M240 3v72"
      />
      <polygon fill="url(#wash)" points={(144 - graph.length) * 2 + ',75 ' + curve + ' 288,75'} />
      <polyline
        points={'0,75 ' + (144 - graph.length) * 2 + ',75 ' + curve}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="285" cy={75 - (graph.at(-1) ?? 0) * 72} r="3" fill="currentColor" />
    </svg>
  )
}
function Readings({ data }: { data: State }) {
  const { t } = useTranslation()
  const point = data.point
  const device = point?.pointerType
  const buttons = ['tip', 'side', 'middle', 'back', 'forward', 'eraser'] as const
  const active = buttons
    .filter((_, i) => (point?.buttons ?? 0) & (1 << i))
    .map((key) => t(key))
    .join(' + ')
  const degrees = (value?: number) => (value ?? 0) + t('degree')
  return (
    <aside aria-labelledby="readings">
      <h2 id="readings">
        <Icon name="pulse" />
        {t('live')}
      </h2>
      <div className="row">
        <span>{t('device')}</span>
        <strong data-testid="device">
          {t(device === 'pen' || device === 'touch' || device === 'mouse' ? device : 'unknown')}
        </strong>
      </div>
      <section className="pressure">
        <h3>{t('pressure')}</h3>
        <div className="numbers">
          <b data-testid="pressure">
            {Math.round((point?.pressure ?? 0) * 100)}
            <small>{t('percent')}</small>
          </b>
          <span>
            {t('peak')}{' '}
            <strong data-testid="peak">
              {Math.round(data.peak * 100)}
              {t('percent')}
            </strong>
          </span>
        </div>
        <Graph graph={data.graph} />
      </section>
      <section>
        <div className="row">
          <span>
            <Icon name="tilt" />
            {t('tilt')}
          </span>
          <strong data-testid="tilt">
            <i>{t('x')}</i> {degrees(point?.tiltX)} <i>{t('y')}</i> {degrees(point?.tiltY)}
          </strong>
        </div>
        <div className="row">
          <span>
            <Icon name="twist" />
            {t('twist')}
          </span>
          <strong>{degrees(point?.twist)}</strong>
        </div>
        <div className="row">
          <span>
            <Icon name="wave" />
            {t('hz')}
          </span>
          <strong>
            {data.hz} {t('hertz')}
          </strong>
        </div>
      </section>
      <section>
        <div className="row">
          <span>
            <Icon name="mouse" />
            {t('buttons')}
          </span>
          <strong>{active || t('none')}</strong>
        </div>
        <div className="row">
          <span>
            <Icon name="clear" />
            {t('eraser')}
          </span>
          <strong data-testid="eraser">{point?.eraser ? t('on') : t('off')}</strong>
        </div>
      </section>
      <p className="ink">
        <Icon name="help" />
        {t('ink')}
      </p>
    </aside>
  )
}
export function App({ onBack }: { onBack: () => void }) {
  const { t, i18n } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const session = useRef<ReturnType<typeof attach> | null>(null)
  const [data, setData] = useState<State>({
    ...emptyMetrics(),
    mode: '',
    status: 'waiting',
    buffer: '',
  })
  const [message, notify] = useState('')
  const [help, setHelp] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const element = canvas.current!
    session.current = attach(element, setData)
    return () => session.current?.dispose()
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => notify(''), 6500)
    return () => window.clearTimeout(timer)
  }, [message])
  async function save() {
    if (!session.current) return
    setBusy(true)
    try {
      const path = await session.current.save()
      notify(t('saved', { path }))
    } catch {
      notify(t('failed'))
    } finally {
      setBusy(false)
    }
  }
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })
  const error = data.status === 'error' || data.status === 'lost'
  return (
    <>
      <header>
        <img src={logo} alt="" />
        <b>{appTitle}</b>
        <h1>{t('title')}</h1>
        <button
          className="help"
          aria-label={t('help')}
          title={t('help')}
          onClick={() => {
            setHelp(true)
            dialog.current?.showModal()
          }}
        >
          <Icon name="help" />
        </button>
        <button className="primary" onClick={save} disabled={busy}>
          <Icon name="download" />
          {t('export')}
        </button>
        <button onClick={onBack}>{t('close')}</button>
      </header>
      <main>
        <article>
          <div className="toolbar">
            <h2>
              <Icon name="pen" />
              {t('pad')}
            </h2>
            <span>{t('stroke', { count: data.strokes })}</span>
            <button
              title={t('clearAll')}
              disabled={!data.total}
              onClick={() => {
                setHelp(false)
                dialog.current?.showModal()
              }}
            >
              <Icon name="clear" />
              {t('clear')}
            </button>
          </div>
          <div className="paper">
            <canvas ref={canvas} aria-label={t('pad')} />
            {(!data.strokes || error) && (
              <div className="hint">
                {!error && (
                  <svg viewBox="0 0 128 56" aria-hidden="true">
                    <path
                      d="M5 45C49 -5 100 -7 54 27S32 59 76 31 58 60 98 36Q110 29 123 36"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
                <strong>{data.status === 'ready' ? t('hint') : t(data.status)}</strong>
                {!error && <span>{t('sub')}</span>}
              </div>
            )}
          </div>
          <div className="under">
            <span>{t('temporary')}</span>
            <code>{data.mode}</code>
          </div>
        </article>
        <Readings data={data} />
      </main>
      <footer>
        <span data-testid="status" data-status={data.status} title={data.buffer}>
          <em />
          {error ? t('engine') : t(data.status)}
        </span>
        <span>
          <Icon name="samples" />
          {t('samples')} <b>{number.format(data.total)}</b>
        </span>
        <span>
          <Icon name="bolt" />
          {t('worker')}{' '}
          <b>{data.lastMs === null ? t('empty') : number.format(data.lastMs) + ' ' + t('ms')}</b>
        </span>
        <span>
          <Icon name="cross" />
          {t('x')} <b>{Math.round(data.point?.x ?? 0)}</b>
          {t('y')} <b>{Math.round(data.point?.y ?? 0)}</b>
        </span>
      </footer>
      {message && <output role="status">{message}</output>}
      <dialog ref={dialog} aria-labelledby="dialog-title">
        <h2 id="dialog-title">{t(help ? 'help' : 'clearConfirm')}</h2>
        <p>{t(help ? 'helpText' : 'clearNote')}</p>
        {help && <p>{t('helpLog')}</p>}
        <div className="actions">
          <button onClick={() => dialog.current?.close()}>{t(help ? 'close' : 'cancel')}</button>
          {!help && (
            <button
              className="primary"
              onClick={() => {
                session.current?.clear()
                dialog.current?.close()
              }}
            >
              {t('clear')}
            </button>
          )}
        </div>
      </dialog>
    </>
  )
}
