import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { StudioState, ImageSource, Placement } from '../application/studio'
import { Button } from './controls'
import { Icon } from './Icon'
import './place-image.css'

interface Props {
  image: ImageSource
  doc: StudioState
  mini: RefObject<HTMLCanvasElement | null>
  close: () => void
  submit: (placement: Placement) => void
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function track(percent: number) {
  return { '--pct': percent + '%' } as CSSProperties
}

// A bounded preview keeps large imports out of the UI canvas backing store.
// The original buffer stays untouched for the worker's import command.
function thumbnail(image: ImageSource) {
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, 1536 / Math.max(image.width, image.height))
  const w = (canvas.width = Math.max(1, Math.round(image.width * ratio)))
  const h = (canvas.height = Math.max(1, Math.round(image.height * ratio)))
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(w, h)
  if (ratio === 1) data.data.set(image.pixels)
  else {
    const source = image.pixels
    for (let y = 0; y < h; y++) {
      const row = Math.floor(((y + 0.5) * image.height) / h) * image.width
      for (let x = 0; x < w; x++) {
        const i = 4 * (row + Math.floor(((x + 0.5) * image.width) / w))
        const j = 4 * (y * w + x)
        data.data[j] = source[i]
        data.data[j + 1] = source[i + 1]
        data.data[j + 2] = source[i + 2]
        data.data[j + 3] = source[i + 3]
      }
    }
  }
  ctx.putImageData(data, 0, 0)
  return canvas
}

export function PlaceImage({ image, doc, mini, close, submit }: Props) {
  const { t } = useTranslation('studio')
  const modal = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const source = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{
    id: number
    clientX: number
    clientY: number
    x: number
    y: number
  } | null>(null)
  const fit = 100 * Math.min(doc.width / image.width, doc.height / image.height)
  const maximum = Math.floor((81920 * 100000) / Math.max(image.width, image.height)) / 1000
  const [percent, setPercent] = useState(Math.min(100, fit))
  const [draft, edit] = useState<string | null>(null)
  const [opacity, setOpacity] = useState(100)
  const [trace, setTrace] = useState(false)
  const target = doc.layers.find((layer) => layer.id === doc.active)
  const layerOpacity = target?.opacity ?? 1
  const [center, setCenter] = useState({ x: doc.width / 2, y: doc.height / 2 })
  const width = clamp(Math.round((image.width * percent) / 100), 1, 81920)
  const height = clamp(Math.round((image.height * percent) / 100), 1, 81920)
  // Permit a crop on any edge, but never allow the entire image to disappear.
  const x = clamp(Math.round(center.x - width / 2), 1 - width, doc.width - 1)
  const y = clamp(Math.round(center.y - height / 2), 1 - height, doc.height - 1)
  const ratio = doc.width / doc.height
  const previewScale = Math.min(1040 / doc.width, 560 / doc.height)
  const sliderMax = Math.min(maximum, Math.max(400, fit * 1.5, percent))
  const slider = Math.sqrt(percent / sliderMax) * 100

  function move(left: number, top: number) {
    setCenter({
      x: clamp(left, 1 - width, doc.width - 1) + width / 2,
      y: clamp(top, 1 - height, doc.height - 1) + height / 2,
    })
  }

  function resize(scale: number, recenter = false) {
    setPercent(clamp(scale, 0.001, maximum))
    edit(null)
    if (recenter) setCenter({ x: doc.width / 2, y: doc.height / 2 })
  }

  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    preview.current?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])

  useLayoutEffect(() => {
    source.current = thumbnail(image)
    return () => {
      source.current = null
    }
  }, [image])

  useLayoutEffect(() => {
    const canvas = preview.current!
    const ctx = canvas.getContext('2d')!
    const existing = mini.current
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    if (existing?.width && existing.height)
      ctx.drawImage(existing, 0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.scale(canvas.width / doc.width, canvas.height / doc.height)
    ctx.globalAlpha = (opacity / 100) * layerOpacity
    ctx.drawImage(source.current!, x, y, width, height)
    ctx.restore()
  }, [doc.width, doc.height, image, mini, x, y, width, height, opacity, layerOpacity])

  return (
    <dialog
      className="placeImage"
      ref={modal}
      data-testid="place-image"
      aria-label={t('placeTitle')}
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit({ x, y, width, height, opacity: opacity / 100, trace })
        }}
      >
        <h3>
          {t('placeTitle')}
          <Button label="close" onClick={close} />
        </h3>
        <div className="placeBody">
          <div className="placeInfo">
            <strong title={image.name}>{image.name}</strong>
            <span>{image.width + ' × ' + image.height + ' px'}</span>
          </div>
          <div className="placeInfo">
            <strong data-testid="place-target" title={target?.name}>
              {target?.name}
            </strong>
            <span>{t('layer') + ' · ' + Math.round(layerOpacity * 100) + '%'}</span>
          </div>
          <div className="placeStage">
            <div
              className={'placeSheet ' + (doc.white ? 'white' : 'checker')}
              style={{ aspectRatio: String(ratio), width: 'min(100cqw, ' + 100 * ratio + 'cqh)' }}
            >
              <canvas
                ref={preview}
                width={Math.max(1, Math.round(doc.width * previewScale))}
                height={Math.max(1, Math.round(doc.height * previewScale))}
                tabIndex={0}
                aria-label={t('placePreview')}
                aria-describedby="place-hint"
                onPointerDown={(event) => {
                  if (event.button !== 0 || !event.isPrimary || drag.current) return
                  event.currentTarget.focus({ preventScroll: true })
                  event.currentTarget.setPointerCapture(event.pointerId)
                  drag.current = {
                    id: event.pointerId,
                    clientX: event.clientX,
                    clientY: event.clientY,
                    x,
                    y,
                  }
                }}
                onPointerMove={(event) => {
                  const start = drag.current
                  if (!start || start.id !== event.pointerId || !(event.buttons & 1)) return
                  const box = event.currentTarget.getBoundingClientRect()
                  move(
                    start.x + ((event.clientX - start.clientX) * doc.width) / box.width,
                    start.y + ((event.clientY - start.clientY) * doc.height) / box.height,
                  )
                }}
                onLostPointerCapture={(event) => {
                  if (event.pointerId === drag.current?.id) drag.current = null
                }}
                onKeyDown={(event) => {
                  const step = event.shiftKey ? 10 : 1
                  switch (event.key) {
                    case 'ArrowLeft':
                      move(x - step, y)
                      break
                    case 'ArrowRight':
                      move(x + step, y)
                      break
                    case 'ArrowUp':
                      move(x, y - step)
                      break
                    case 'ArrowDown':
                      move(x, y + step)
                      break
                    default:
                      return
                  }
                  event.preventDefault()
                }}
              />
              <span
                className="placeBounds"
                style={{
                  left: (100 * x) / doc.width + '%',
                  top: (100 * y) / doc.height + '%',
                  width: (100 * width) / doc.width + '%',
                  height: (100 * height) / doc.height + '%',
                }}
              />
            </div>
          </div>
          <div className="placeInfo" id="place-hint">
            <span>{t('placeHint')}</span>
            <output>{width + ' × ' + height + ' px'}</output>
          </div>
          <div className="placeOptions">
            <button type="button" onClick={() => resize(fit, true)}>
              <Icon name="fit" size={15} />
              {t('placeFit')}
            </button>
            <button type="button" onClick={() => resize(100)}>
              {'100%'}
            </button>
            <button type="button" onClick={() => resize(percent, true)}>
              {t('placeCenter')}
            </button>
          </div>
          <div className="placeControl">
            <label htmlFor="place-size">{t('placeScale')}</label>
            <input
              type="range"
              min={0}
              max={100}
              step="any"
              aria-label={t('placeScale')}
              value={slider}
              style={track(slider)}
              aria-valuetext={Number(percent.toFixed(3)) + '%'}
              onChange={(event) =>
                resize(sliderMax * (event.currentTarget.valueAsNumber / 100) ** 2)
              }
            />
            <div className="placePercent">
              <input
                id="place-size"
                data-testid="place-size"
                required
                type="number"
                min={0.001}
                max={maximum}
                step="any"
                value={draft ?? Number(percent.toFixed(3))}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => {
                  const field = event.currentTarget
                  edit(field.value)
                  if (field.validity.valid) setPercent(field.valueAsNumber)
                }}
                onBlur={() => edit(null)}
              />
              <span>{'%'}</span>
            </div>
          </div>
          <div className="placeControl">
            <label htmlFor="place-opacity">{t('opacity')}</label>
            <input
              id="place-opacity"
              data-testid="place-opacity"
              type="range"
              min={0}
              max={100}
              value={opacity}
              style={track(opacity)}
              onChange={(event) => setOpacity(event.currentTarget.valueAsNumber)}
            />
            <output>{opacity + '%'}</output>
          </div>
          <label className="check">
            <input
              data-testid="place-trace"
              type="checkbox"
              checked={trace}
              onChange={(event) => setTrace(event.currentTarget.checked)}
            />
            {t('placeTrace')}
          </label>
        </div>
        <div className="dialogActions">
          <button type="button" onClick={close}>
            {t('cancel')}
          </button>
          <button type="submit" data-testid="place-confirm" className="solid">
            {t('placeImport')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
