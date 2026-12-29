import { useState, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Blend, Command, StudioState } from '../application/studio'
import {
  Button,
  Check,
  Heading,
  Range,
  disabled,
  layers,
  reveal,
  type Action,
  type Send,
} from './controls'
import { Icon } from './Icon'

type Drop = { target: string; above: boolean; marker: string; depth: number }

function useLayerDrag(doc: StudioState, send: Send) {
  const cancel = useRef<(() => void) | null>(null)
  const dragged = useRef(false)
  const [preview, setPreview] = useState<{ id: string; drop?: Drop } | null>(null)
  useEffect(() => () => cancel.current?.(), [doc.revision])

  function begin(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (cancel.current || event.button !== 0) return
    dragged.current = false
    if (event.pointerType === 'touch') return
    const button = event.currentTarget
    const panel = button.closest<HTMLElement>('.layerList')!
    const rows = [...doc.layers].reverse()
    const source = rows.findIndex((row) => row.id === id)
    function lastChild(index: number) {
      let end = index
      while (rows[end + 1]?.depth > rows[index].depth) end++
      return end
    }
    const end = lastChild(source)
    const { pointerId, clientX, clientY } = event
    let x = clientX,
      y = clientY,
      frame = 0
    const controller = new AbortController()
    const options = { signal: controller.signal }

    function destination(): Drop | undefined {
      const element = document.elementFromPoint(x, y)
      if (!panel.contains(element)) return
      const row = element?.closest<HTMLElement>('.layerRow') ?? panel.lastElementChild
      const index = rows.findIndex((item) => item.id === row?.getAttribute('data-layer'))
      if (!row || index < 0 || (index >= source && index <= end)) return
      const rect = row.getBoundingClientRect()
      const offset = y - rect.top - rect.height / 2
      const above = Math.abs(offset) <= 2 ? index < source : offset < 0
      // The lower edge of a folder means below its children, at the folder's depth.
      const marker = rows[above ? index : lastChild(index)].id
      return { target: rows[index].id, above, marker, depth: rows[index].depth }
    }

    function update() {
      const drop = destination()
      setPreview((old) =>
        old && old.drop?.target === drop?.target && old.drop?.above === drop?.above
          ? old
          : { id, drop },
      )
      const rect = panel.getBoundingClientRect()
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return
      const edge = Math.min(24, rect.height / 3)
      const dy = Math.max(0, y - rect.bottom + edge) - Math.max(0, rect.top + edge - y)
      if (dy && !frame) {
        frame = requestAnimationFrame(() => {
          frame = 0
          const start = panel.scrollTop
          panel.scrollTop += Math.sign(dy) * Math.ceil(Math.abs(dy) / 2)
          if (panel.scrollTop !== start) update()
        })
      }
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return
      if (!(e.buttons & 1)) return stop()
      x = e.clientX
      y = e.clientY
      if (!dragged.current && Math.hypot(x - clientX, y - clientY) < 5) return
      dragged.current = true
      cancelAnimationFrame(frame)
      frame = 0
      update()
    }
    function stop() {
      controller.abort()
      cancelAnimationFrame(frame)
      cancel.current = null
      if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId)
      setPreview(null)
    }
    function finish(e: PointerEvent) {
      if (e.pointerId !== pointerId) return
      x = e.clientX
      y = e.clientY
      const drop = dragged.current && e.type === 'pointerup' && e.button === 0 && destination()
      stop()
      if (drop) send({ op: 'reorder', id, target: drop.target, above: drop.above })
    }
    try {
      button.setPointerCapture(pointerId)
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error
    }
    cancel.current = stop
    window.addEventListener('pointermove', move, options)
    window.addEventListener('pointerup', finish, options)
    window.addEventListener('pointercancel', finish, options)
    button.addEventListener('lostpointercapture', finish, options)
    window.addEventListener('blur', stop, options)
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          stop()
        }
      },
      { ...options, capture: true },
    )
  }
  return { begin, preview, dragged }
}

export function Layers({
  doc,
  send,
  act,
  edit,
  setEdit,
}: {
  doc: StudioState
  send: Send
  act: (key: Action) => void
  edit: string
  setEdit: (id: string) => void
}) {
  const { t } = useTranslation('studio')
  const item = doc.layers.find((l) => l.id === doc.active)
  const active = useRef<HTMLDivElement>(null)
  const { begin, preview, dragged } = useLayerDrag(doc, send)
  useEffect(() => {
    reveal(active.current)
  }, [doc.active, item?.index, item?.parent])
  if (!item) return null
  function prop(patch: Extract<Command, { op: 'prop' }>['patch'], id = doc.active, merge = false) {
    send({ op: 'prop', id, patch, merge })
  }
  return (
    <section className="layers">
      <Heading label="layers">
        <small>{doc.layers.length}</small>
      </Heading>
      <div className="layerOps">
        {layers.map((key) => (
          <Button
            key={key}
            label={key}
            id={'layer-' + key}
            disabled={disabled(key, doc)}
            onClick={() => act(key)}
          />
        ))}
      </div>
      <div className="layerOptions">
        <select
          aria-label={t('blend')}
          value={item.blend}
          onChange={(e) => prop({ blend: e.target.value as Blend })}
        >
          {(['normal', 'multiply', 'screen', 'overlay', 'lighten', 'darken'] as const).map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </select>
        <Range
          label="opacity"
          value={Math.round(item.opacity * 100)}
          onChange={(n) => prop({ opacity: n / 100 }, item.id, true)}
        />
      </div>
      <div className="checks">
        <Check label="clip" checked={item.clip} change={(clip) => prop({ clip })} />
        <Check
          label="alphaLock"
          checked={item.alphaLock}
          disabled={!item.hasPixels}
          change={(alphaLock) => prop({ alphaLock })}
        />
      </div>
      <div className={'layerList' + (preview ? ' reordering' : '')}>
        {[...doc.layers].reverse().map((l) => (
          <div
            key={l.id}
            className={'layerRow' + (item.id === l.id ? ' chosen' : '')}
            data-testid="layer-row"
            data-layer={l.id}
            data-dragging={preview?.id === l.id || undefined}
            ref={item.id === l.id ? active : undefined}
            style={{ paddingLeft: Math.min(l.depth * 12, 62) }}
          >
            {preview?.drop?.marker === l.id && (
              <span
                aria-hidden="true"
                className={'layerDrop ' + (preview.drop.above ? 'above' : 'below')}
                style={{ left: Math.min(preview.drop.depth * 12, 62) }}
              />
            )}
            <Button
              label="visible"
              icon={l.visible ? 'eye' : 'hidden'}
              onClick={() => prop({ visible: !l.visible }, l.id)}
            />
            {edit === l.id ? (
              <input
                className="rename"
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
                maxLength={1024}
                autoComplete="off"
                data-testid="layer-name-input"
                aria-label={t('name')}
                defaultValue={l.name}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  if (name && name !== l.name) prop({ name }, l.id)
                  setEdit('')
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Enter' || e.key === 'Escape') e.preventDefault()
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') {
                    e.currentTarget.value = l.name
                    e.currentTarget.blur()
                  }
                }}
              />
            ) : (
              <button
                className="layerName"
                aria-pressed={item.id === l.id}
                title={[
                  l.name,
                  l.hasPixels && l.hasShapes && t('mixedLayer'),
                  t('name'),
                  t('reorder'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPointerDown={(e) => begin(e, l.id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  if (!preview) setEdit(l.id)
                }}
                onClick={(e) => {
                  if (!dragged.current || e.detail === 0) send({ op: 'active', id: l.id })
                }}
                onDoubleClick={() => {
                  if (!dragged.current) setEdit(l.id)
                }}
              >
                <span className={'layerKind ' + l.type}>
                  <Icon name={l.type} size={17} />
                </span>
                <span>
                  {l.clip ? '↳ ' : ''}
                  {l.name}
                  <small>
                    {t(l.blend)}
                    {' · '}
                    {Math.round(l.opacity * 100)}
                    {'%'}
                    {l.hasPixels && l.hasShapes && ' · ' + t('mixedLabel')}
                  </small>
                </span>
              </button>
            )}
            {edit !== l.id && (
              <Button label="name" id="layer-rename" onClick={() => setEdit(l.id)} />
            )}
            <Button
              label={l.locked ? 'unlock' : 'lock'}
              icon={l.locked ? 'lock' : 'unlock'}
              onClick={() => prop({ locked: !l.locked }, l.id)}
            />
          </div>
        ))}
      </div>
    </section>
  )
}
