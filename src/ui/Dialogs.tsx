import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StudioState, Command } from '../application/studio'
import { projectStem, validProjectName } from '../application/projectName'
import { Button, Check, hotkeys } from './controls'
import type { Label } from '../i18n'
export type Modal =
  | 'saiCopy'
  | 'new'
  | 'renameProject'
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
  chooseCopy,
  mode,
  doc,
  projectName,
  rename,
  close,
  submit,
  discard,
  save,
  invertPen,
  onInvertPen,
}: {
  mode: Modal
  chooseCopy: () => void
  doc: StudioState
  close: () => void
  projectName: string
  rename: (name: string) => void
  submit: (c: Command, name?: string) => void
  discard: () => void
  save: () => void
  invertPen: boolean
  onInvertPen: (value: boolean) => void
}) {
  const { t } = useTranslation('studio')
  const dialog = useRef<HTMLDialogElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(mode === 'renameProject' ? projectName : '')
  const name = projectStem(draft.trim()).trim()
  const invalid = (mode === 'renameProject' || !!draft.trim()) && !validProjectName(name)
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
    if (mode === 'renameProject') {
      nameField.current?.focus()
      nameField.current?.select()
    }
    return () => el.close()
  }, [mode])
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
          if (invalid) return
          const data = new FormData(e.currentTarget)
          const n = (key: string) => Number(data.get(key))
          switch (mode) {
            case 'saiCopy':
              chooseCopy()
              break
            case 'new':
              submit(
                { op: 'new', width: w, height: h, white: !clear, name: t('layer') + ' 1' },
                name,
              )
              break
            case 'renameProject':
              rename(name)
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
          {mode === 'saiCopy' && (
            <>
              <p>{t('saiExport')}</p>
              <p>{t('saiOpen')}</p>
            </>
          )}
          {(mode === 'new' || mode === 'renameProject') && (
            <>
              <label className="projectField">
                {t('projectName')}
                <input
                  ref={nameField}
                  className="rename"
                  type="text"
                  data-testid="project-name-input"
                  value={draft}
                  placeholder={t('untitled')}
                  autoComplete="off"
                  aria-invalid={invalid && !!draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
              </label>
              {invalid && draft ? (
                <p role="alert">{t('invalidProjectName')}</p>
              ) : mode === 'renameProject' ? (
                <p>{t('renameHint')}</p>
              ) : null}
            </>
          )}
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
            <section className="penButtons" aria-labelledby="pen-buttons-title">
              <strong id="pen-buttons-title">{t('penButtons')}</strong>
              <table aria-labelledby="pen-buttons-title">
                <thead>
                  <tr>
                    <th scope="col">{t('penPosition')}</th>
                    <th scope="col">{t('penPress')}</th>
                    <th scope="col">{t('penCtrl')}</th>
                    <th scope="col">{t('penClick')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">
                      <span className="penRed">{t('penRed')}</span>
                    </th>
                    <td>
                      {t('zoom') + ' +'} <kbd>{'F8'}</kbd>
                    </td>
                    <td>{t('viewLeft')}</td>
                    <td>{t(invertPen ? 'penRight' : 'penMiddle')}</td>
                  </tr>
                  <tr>
                    <th scope="row">
                      <span className="penBlue">{t('penBlue')}</span>
                    </th>
                    <td>
                      {t('zoom') + ' −'} <kbd>{'F7'}</kbd>
                    </td>
                    <td>{t('viewRight')}</td>
                    <td>{t(invertPen ? 'penMiddle' : 'penRight')}</td>
                  </tr>
                </tbody>
              </table>
              <p>{t('penNative')}</p>
              <p>{t('penDriver')}</p>
              <label className="check">
                <input
                  data-testid="invert-pen"
                  type="checkbox"
                  checked={invertPen}
                  aria-describedby="pen-inversion-hint"
                  onChange={(e) => onInvertPen(e.target.checked)}
                />
                {t('invertPen')}
              </label>
              <p id="pen-inversion-hint">{t('penInversionHint')}</p>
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
          <button className="solid" data-testid="confirm" type="submit" disabled={invalid}>
            {t(
              mode === 'saiCopy'
                ? 'chooseCopy'
                : mode === 'shortcuts'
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
