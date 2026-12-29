import { reveal } from './controls'
import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Blend, Command, StudioState } from '../application/studio'
import { Button, Check, Heading, Range, disabled, layers, type Action, type Send } from './controls'
import { Icon } from './Icon'
export function Layers({
  doc,
  send,
  act,
}: {
  doc: StudioState
  send: Send
  act: (key: Action) => void
}) {
  const { t } = useTranslation('studio')
  const item = doc.layers.find((l) => l.id === doc.active)
  const [edit, setEdit] = useState('')
  const active = useRef<HTMLDivElement>(null)
  useEffect(() => {
    reveal(active.current)
  }, [doc.active])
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
          disabled={item.type !== 'raster'}
          change={(alphaLock) => prop({ alphaLock })}
        />
      </div>
      <div className="layerList">
        {[...doc.layers].reverse().map((l) => (
          <div
            key={l.id}
            className={'layerRow' + (item.id === l.id ? ' chosen' : '')}
            data-testid="layer-row"
            ref={item.id === l.id ? active : undefined}
            style={{ paddingLeft: Math.min(l.depth * 12, 62) }}
          >
            <Button
              label="visible"
              icon={l.visible ? 'eye' : 'hidden'}
              onClick={() => prop({ visible: !l.visible }, l.id)}
            />
            {edit === l.id ? (
              <input
                className="rename"
                autoFocus
                maxLength={100}
                aria-label={t('name')}
                defaultValue={l.name}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  if (name && name !== l.name) prop({ name }, l.id)
                  setEdit('')
                }}
                onKeyDown={(e) => {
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
                title={l.name + ' · ' + t('name')}
                onClick={() => send({ op: 'active', id: l.id })}
                onDoubleClick={() => setEdit(l.id)}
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
                  </small>
                </span>
              </button>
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
