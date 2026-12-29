import { reveal } from './controls'
import { useEffect, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  localPoint,
  zoom,
  type Tool,
  type View,
  type StudioState,
  type Settings,
  type Brush,
} from '../application/studio'
import { Icon } from './Icon'
import {
  Button,
  Check,
  Heading,
  Range,
  isVector,
  needsStroke,
  isBrush,
  tools,
  preset,
  type Send,
  type Action,
} from './controls'
import type { Label } from '../i18n'
export type Options = {
  settings: Settings
  set: (patch: Partial<Settings>) => void
  brush: (patch: Partial<Brush>) => void
  choose: (tool: Tool) => void
  doc: StudioState
  act: (key: Action) => void
  send: Send
}
export function Tools({ settings: s, brush, choose, set, act, doc, send }: Options) {
  const { t } = useTranslation('studio')
  const { tool, brush: b } = s
  return (
    <section className="toolPanel">
      <Heading label="tools" icon="brush">
        <strong>{t(tool)}</strong>
      </Heading>
      <div className="tools">
        {tools.map((k) => (
          <Button
            key={k}
            id={'tool-' + k}
            label={k}
            active={k === tool}
            onClick={() => choose(k)}
          />
        ))}
      </div>
      <div className="brushOptions">
        {isBrush(tool) && (
          <>
            <Range
              label="size"
              value={b.size}
              min={1}
              max={500}
              unit=" px"
              onChange={(size) => brush({ size })}
            />
            <Range
              label="opacity"
              value={Math.round(b.opacity * 100)}
              onChange={(n) => brush({ opacity: n / 100 })}
            />
            {tool !== 'ink' && tool !== 'marker' && (
              <Range
                label="hardness"
                value={Math.round(b.hardness * 100)}
                onChange={(n) => brush({ hardness: n / 100 })}
              />
            )}
            {(tool === 'brush' || tool === 'watercolor') && (
              <Range
                label="mix"
                value={Math.round(b.mix * 100)}
                onChange={(n) => brush({ mix: n / 100 })}
              />
            )}
            <div className="pressureChecks">
              <Check
                label="pressureSize"
                checked={b.pressureSize}
                change={(pressureSize) => brush({ pressureSize })}
              />
              <Check
                label="pressureOpacity"
                checked={b.pressureOpacity}
                change={(pressureOpacity) => brush({ pressureOpacity })}
              />
            </div>
          </>
        )}
        {(tool === 'wand' || tool === 'bucket') && (
          <Range
            label="tolerance"
            value={s.tolerance}
            max={255}
            unit=""
            onChange={(tolerance) => set({ tolerance })}
          />
        )}
        {tool === 'bucket' && (
          <Range
            label="opacity"
            value={Math.round(b.opacity * 100)}
            onChange={(n) => brush({ opacity: n / 100 })}
          />
        )}
        {isVector(tool) && (
          <>
            <Range
              label="weight"
              value={s.weight}
              min={1}
              max={160}
              unit=" px"
              onChange={(weight) => set({ weight })}
            />
            {(tool === 'line' || tool === 'bezier') && (
              <Check
                label="vectorPressure"
                checked={s.vectorPressure}
                change={(vectorPressure) => set({ vectorPressure })}
              />
            )}
            <div className="checks">
              <Check
                label="stroke"
                disabled={needsStroke(tool, doc.shape)}
                checked={s.stroke}
                change={(stroke) => set({ stroke, fill: s.fill || !stroke })}
              />
              <Check
                label="fill"
                checked={s.fill}
                change={(fill) => set({ fill, stroke: s.stroke || !fill })}
              />
            </div>
          </>
        )}
        {tool === 'move' && (
          <button onClick={() => act('transform')}>
            <Icon name="transform" />
            {t('transform')}
          </button>
        )}
        {doc.selection && <button onClick={() => send({ op: 'deselect' })}>{t('deselect')}</button>}
      </div>
    </section>
  )
}
function Mini({
  doc: d,
  mini,
  view: v,
  change,
  stage,
}: {
  doc: StudioState
  mini: RefObject<HTMLCanvasElement | null>
  view: View
  change: (v: View) => void
  stage: RefObject<HTMLDivElement | null>
}) {
  const { t } = useTranslation('studio')
  function center(e: React.PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect(),
      x =
        (0.5 - (e.clientX - bounds.left) / bounds.width) * d.width * v.scale * (v.mirror ? -1 : 1),
      y = (0.5 - (e.clientY - bounds.top) / bounds.height) * d.height * v.scale
    const a = (v.angle * Math.PI) / 180
    change({ ...v, x: x * Math.cos(a) - y * Math.sin(a), y: y * Math.cos(a) + x * Math.sin(a) })
  }
  const w = (stage.current?.clientWidth ?? 0) / 2,
    h = (stage.current?.clientHeight ?? 0) / 2
  const quad = [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ]
    .map(([x, y]) => {
      const p = localPoint(x, y, v)
      return p.x + d.width / 2 + ',' + (p.y + d.height / 2)
    })
    .join(' ')
  return (
    <section className="navigator">
      <Heading label="navigator">
        <small>
          {d.width}
          {' × '}
          {d.height}
        </small>
      </Heading>
      <div className="miniFrame">
        <div
          title={t('navigate')}
          className={'mini ' + (d.white ? 'white' : 'checker')}
          style={{
            aspectRatio: d.width + '/' + d.height,
            width: 'min(100%, ' + (138 * d.width) / d.height + 'px)',
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            center(e)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) center(e)
          }}
        >
          <canvas ref={mini} />
          <svg viewBox={'0 0 ' + d.width + ' ' + d.height}>
            <polygon
              points={quad}
              fill="none"
              stroke="#eb5b49"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      </div>
      <Range
        label="zoom"
        value={Math.round(v.scale * 100)}
        min={1}
        max={Math.max(400, Math.round(v.scale * 100))}
        onChange={(n) => change(zoom(v, n / 100 / v.scale))}
      />
      <Range
        label="angle"
        value={v.angle}
        min={-180}
        max={180}
        unit="°"
        onChange={(angle) => change({ ...v, angle })}
      />
    </section>
  )
}
function Properties({ settings: s, set, brush, doc, act, send }: Options) {
  const { t } = useTranslation('studio')
  const { tool, brush: b } = s
  const hint: Partial<Record<Tool, Label>> = {
    wand: 'wandHint',
    bucket: 'bucketHint',
    select: 'selectionHint',
    lasso: 'selectionHint',
    move: 'moveHint',
    picker: 'pickHint',
    bezier: 'penHint',
    line: 'lineHint',
    nodes: 'nodeHint',
  }
  return (
    <section className="properties">
      <Heading label="properties" icon="settings" />
      <div className="propBody">
        <div className="toolName">
          <Icon name={tool} />
          {t(tool)}
        </div>
        {isBrush(tool) ? (
          <>
            <div className="brushExample checker" title={t('brushPreview')}>
              <svg viewBox="0 0 200 60">
                <path
                  d="M18 37 Q 43 8 82 28 T 178 22"
                  stroke={tool === 'eraser' ? '#fff' : s.color}
                  strokeLinecap="round"
                  fill="none"
                  strokeWidth={Math.min(b.size, 34)}
                  opacity={b.opacity}
                  style={{ filter: 'blur(' + (1 - b.hardness) * 3 + 'px)' }}
                />
              </svg>
            </div>
            <div className="sizeList">
              {[2, 5, 10, 16, 24, 36, 50, 80, 120, 200].map((size) => (
                <button key={size} aria-pressed={b.size === size} onClick={() => brush({ size })}>
                  <i style={{ width: Math.sqrt(size) * 1.4 + 1 }} />
                  {size}
                </button>
              ))}
            </div>
            <button className="textButton" onClick={() => brush(preset(tool))}>
              {t('reset')}
            </button>
          </>
        ) : (
          <>
            <p>{t(hint[tool] ?? 'shapeHint')}</p>
            {isVector(tool) && (
              <>
                {(['stroke', 'fill'] as const).map((k) => (
                  <div key={k} className="styleRow">
                    <Check
                      label={k}
                      disabled={k === 'stroke' && needsStroke(tool, doc.shape)}
                      checked={s[k]}
                      change={(n) =>
                        set(
                          k === 'fill'
                            ? { fill: n, stroke: !n || s.stroke }
                            : { stroke: n, fill: !n || s.fill },
                        )
                      }
                    />
                    <input
                      type="color"
                      aria-label={t(k)}
                      value={k === 'fill' ? s.secondary : s.color}
                      onChange={(e) =>
                        set(
                          k === 'fill' ? { secondary: e.target.value } : { color: e.target.value },
                        )
                      }
                    />
                  </div>
                ))}
                {doc.building && (
                  <button className="solid" onClick={() => send({ op: 'finish' })}>
                    {t('finish')}
                  </button>
                )}
                {doc.shape && (
                  <button onClick={() => send({ op: 'deleteShape' })}>{t('deleteShape')}</button>
                )}
              </>
            )}
            {(doc.shape || doc.selection || tool === 'move') && (
              <button onClick={() => act('transform')}>{t('transform')}</button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
function History({ doc: d, send }: { doc: StudioState; send: Send }) {
  const { t } = useTranslation('studio')
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    reveal(current.current)
  }, [d.index, d.revision])
  return (
    <section className="history">
      <Heading label="history">
        <small>
          {d.index + 1}
          {' / '}
          {d.history.length}
        </small>
      </Heading>
      <div>
        {d.history.map((entry, i) => {
          const key =
            entry === 'locked'
              ? 'lockChange'
              : entry === 'canvas'
                ? 'resizeCanvas'
                : (entry as Label)
          return (
            <button
              ref={i === d.index ? current : undefined}
              className={i > d.index ? 'future' : ''}
              aria-pressed={i === d.index}
              data-testid="history-entry"
              key={i}
              onClick={() => send({ op: 'jump', index: i })}
            >
              <span>{i + 1}</span>
              <Icon name={key === 'new' ? 'file' : key} size={15} />
              {t(key)}
            </button>
          )
        })}
      </div>
    </section>
  )
}
export function Inspector(props: Options & Parameters<typeof Mini>[0] & { collapsed: boolean }) {
  return (
    <aside className="inspector" hidden={props.collapsed}>
      <Mini {...props} />
      <Properties {...props} />
      <History {...props} />
    </aside>
  )
}
