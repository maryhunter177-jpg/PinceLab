import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StudioState, Command } from '../application/studio'
import { Button, Check, hotkeys } from './controls'
import type { Label } from '../i18n'
export type Modal =
  | 'new'
  | 'resize'
  | 'resizeCanvas'
  | 'saveAs'
  | 'exportWEBP'
  | 'exportTIFF'
  | 'exportPNG'
  | 'exportSVG'
  | 'shortcuts'
  | 'transform'
  | 'unsaved'
export function Dialog({
  mode,
  doc,
  close,
  submit,
  discard,
  save,
  invertPen,
  onInvertPen,
}: {
  mode: Modal
  doc: StudioState
  close: () => void
  submit: (c: Command) => void
  discard: () => void
  save: () => void
  invertPen: boolean
  onInvertPen: (value: boolean) => void
}) {
  const { t } = useTranslation('studio')
  const dialog = useRef<HTMLDialogElement>(null)
  const [w, width] = useState(mode === 'new' ? 1600 : doc.width),
    [h, height] = useState(mode === 'new' ? 1200 : doc.height)
  type Format = Extract<Command, { op: 'save' }>['kind']
  const formats: Format[] = ['pincelab', 'png', 'jpg', 'webp', 'bmp', 'tiff', 'svg']
  const [format, select] = useState<Format>(
    mode === 'exportPNG'
      ? 'png'
      : mode === 'exportWEBP'
        ? 'webp'
        : mode === 'exportTIFF'
          ? 'tiff'
          : mode === 'exportSVG'
            ? 'svg'
            : 'pincelab',
  )
  const alpha = ['png', 'webp', 'tiff'].includes(format)
  const [clear, transparent] = useState(mode === 'new' ? !doc.white : true)
  const sizes = mode === 'new' || mode === 'resize' || mode === 'resizeCanvas'
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={t(mode)}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const n = (key: string) => Number(data.get(key))
          switch (mode) {
            case 'new':
              submit({ op: 'new', width: w, height: h, white: !clear, name: t('layer') + ' 1' })
              break
            case 'resize':
            case 'resizeCanvas':
              submit({
                op: 'canvas',
                mode: mode === 'resize' ? 'resize' : 'canvas',
                width: w,
                height: h,
              })
              break
            case 'transform':
              submit({
                op: 'transform',
                sx: n('scaleX') / 100,
                sy: n('scaleY') / 100,
                angle: n('angle'),
                dx: n('offsetX'),
                dy: n('offsetY'),
              })
              break
            case 'saveAs':
            case 'exportWEBP':
            case 'exportTIFF':
            case 'exportPNG':
            case 'exportSVG':
              submit({ op: 'save', kind: format, transparent: alpha && clear })
              break
            case 'shortcuts':
              close()
              break
            case 'unsaved':
              save()
              break
          }
        }}
      >
        <h3>
          {t(mode)}
          <Button label="close" onClick={close} />
        </h3>
        <div className="dialogBody">
          {mode === 'unsaved' && <p>{t('unsavedText')}</p>}
          {mode === 'saveAs' && (
            <label>
              {t('format')}
              <select
                data-testid="format"
                value={format}
                onChange={(e) => select(e.target.value as Format)}
              >
                {formats.map((f) => (
                  <option key={f} value={f}>
                    {f === 'pincelab' ? '.pincelab' : f === 'webp' ? 'WebP' : f.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          )}
          {format === 'svg' && <p>{t('svgHint')}</p>}
          {mode === 'saveAs' && format !== 'svg' && (
            <p>{t(format === 'pincelab' ? 'projectHint' : alpha ? 'alphaHint' : 'flatHint')}</p>
          )}
          {sizes && (
            <>
              <label>
                {t('preset')}
                <select
                  value={w + 'x' + h}
                  onChange={(e) => {
                    if (!e.target.value) return
                    const [x, y] = e.target.value.split('x').map(Number)
                    width(x)
                    height(y)
                  }}
                >
                  {![
                    '1600x1200',
                    '1920x1080',
                    '1080x1080',
                    '1080x1920',
                    '2480x3508',
                    '3840x2160',
                  ].includes(w + 'x' + h) && <option value={w + 'x' + h}>{t('custom')}</option>}
                  {[
                    '1600x1200',
                    '1920x1080',
                    '1080x1080',
                    '1080x1920',
                    '2480x3508',
                    '3840x2160',
                  ].map((v) => (
                    <option key={v} value={v}>
                      {v.replace('x', ' × ')}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('width')}
                <input
                  required
                  type="number"
                  value={w || ''}
                  min={1}
                  max={8192}
                  onChange={(e) => width(Number(e.target.value))}
                />
              </label>
              <label>
                {t('height')}
                <input
                  required
                  type="number"
                  value={h || ''}
                  min={1}
                  max={8192}
                  onChange={(e) => height(Number(e.target.value))}
                />
              </label>
              {w * h >= 8000000 && <p>{t('large', { mb: Math.ceil((w * h) / 262144) })}</p>}
            </>
          )}
          {(mode === 'new' || alpha) && (
            <Check label="transparent" checked={clear} change={transparent} />
          )}
          {mode === 'transform' &&
            (['scaleX', 'scaleY', 'angle', 'offsetX', 'offsetY'] as const).map((k) => {
              const scale = k.startsWith('scale')
              return (
                <label key={k}>
                  {t(k)}
                  {scale ? ' (%)' : k === 'angle' ? ' (°)' : ' (px)'}
                  <input
                    required
                    type="number"
                    name={k}
                    defaultValue={scale ? 100 : 0}
                    min={scale ? 1 : -8192}
                    max={scale ? 1000 : 8192}
                    step={scale || k === 'angle' ? 0.1 : 1}
                  />
                </label>
              )
            })}
          {mode === 'shortcuts' && (
            <section className="penButtons">
              <div>
                <strong>{t('penButtons')}</strong>
                <label className="check">
                  <input
                    data-testid="invert-pen"
                    type="checkbox"
                    checked={invertPen}
                    onChange={(e) => onInvertPen(e.target.checked)}
                  />
                  {t('invertPen')}
                </label>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>{t('penClick')}</th>
                    <th>{t('zoom')}</th>
                    <th>{t('penCtrl')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(['penMiddle', 'penRight'] as const).map((key, index) => {
                    const up = (index === 0) !== invertPen
                    return (
                      <tr key={key}>
                        <td>{t(key)}</td>
                        <td>{t(up ? 'zoomIn' : 'zoomOut')}</td>
                        <td>{t(up ? 'viewRight' : 'viewLeft')}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p>{t('penDriver')}</p>
            </section>
          )}
          {mode === 'shortcuts' && (
            <div className="shortcuts">
              {Object.entries({
                ...hotkeys,
                straight: 'Shift',
                pan: t('space'),
                zoom: t('wheel'),
                angle: 'Ctrl + ' + t('wheel'),
              }).map(([k, v]) => (
                <div key={k}>
                  <span>{t(k as Label)}</span>
                  <kbd>
                    {k === 'picker' ? 'Alt / ' : ''}
                    {v}
                  </kbd>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="dialogActions">
          {mode !== 'shortcuts' && (
            <button type="button" onClick={close}>
              {t('cancel')}
            </button>
          )}
          {mode === 'unsaved' && (
            <button type="button" className="danger" data-testid="discard" onClick={discard}>
              {t('discard')}
            </button>
          )}
          <button className="solid" data-testid="confirm" type="submit">
            {t(
              mode === 'shortcuts'
                ? 'close'
                : mode === 'new'
                  ? 'create'
                  : mode === 'saveAs'
                    ? 'saveAs'
                    : mode === 'unsaved'
                      ? 'save'
                      : mode.startsWith('export')
                        ? 'export'
                        : 'apply',
            )}
          </button>
        </div>
      </form>
    </dialog>
  )
}
