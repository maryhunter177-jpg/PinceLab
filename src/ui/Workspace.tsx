import { forwardRef, useImperativeHandle, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  shapePath,
  type View,
  type Sample,
  type Settings,
  type StudioState,
  type Reply,
} from '../application/studio'
import { Icon } from './Icon'
import { isBrush, isVector } from './controls'
export type Overlay = Extract<Reply, { type: 'overlay' }>
export function Workspace({
  doc: d,
  stage,
  paper,
  settings: s,
  view: v,
  grid,
  overlay,
  pan,
  alt,
}: {
  doc: StudioState
  stage: RefObject<HTMLDivElement | null>
  paper: RefObject<HTMLCanvasElement | null>
  settings: Settings
  view: View
  grid: boolean
  overlay: Overlay
  pan: boolean
  alt: boolean
}) {
  const { t } = useTranslation('studio')
  const cursor = useRef<HTMLDivElement>(null)
  const size = s.brush.size * v.scale
  const points = overlay.points,
    shape = overlay.shape
  const a = points[0],
    b = points[1]
  const r = 3.9 / v.scale
  const canEdit = !pan && !alt && (s.tool === 'line' || s.tool === 'nodes')
  const transform =
    'translate(-50%,-50%) translate(' +
    v.x +
    'px,' +
    v.y +
    'px) rotate(' +
    v.angle +
    'deg) scale(' +
    (v.mirror ? -v.scale : v.scale) +
    ',' +
    v.scale +
    ')'
  return (
    <div
      ref={stage}
      data-testid="stage"
      className={
        'stage ' +
        (pan
          ? 'pan'
          : alt || s.tool === 'picker'
            ? 'pick'
            : s.tool === 'move'
              ? 'move'
              : isBrush(s.tool)
                ? 'paint'
                : '')
      }
      onPointerDownCapture={() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        if (cursor.current)
          cursor.current.style.transform =
            'translate(' +
            (e.clientX - rect.left) +
            'px,' +
            (e.clientY - rect.top) +
            'px) translate(-50%,-50%)'
      }}
    >
      <div
        className={'paper ' + (d.white ? 'white' : 'checker')}
        style={{ width: d.width, height: d.height, transform }}
      >
        <canvas
          data-testid="paper"
          aria-label={t('artboard')}
          ref={paper}
          style={{ imageRendering: v.scale > 2 ? 'pixelated' : 'auto' }}
        />
        {grid && (
          <div
            className="drawingGrid"
            style={
              {
                backgroundSize:
                  (v.scale < 0.22 ? 128 : 32) + 'px ' + (v.scale < 0.22 ? 128 : 32) + 'px',
                '--hair': 1 / v.scale + 'px',
              } as React.CSSProperties
            }
          />
        )}
        <svg
          data-testid="overlay"
          className={canEdit ? 'editablePath' : undefined}
          viewBox={'0 0 ' + d.width + ' ' + d.height}
          fill="none"
          stroke="#0987d6"
          strokeWidth={1.4 / v.scale}
        >
          {shape && isVector(s.tool) && (
            <>
              <path d={shapePath(shape)} />
              {canEdit && (
                <path
                  className="insertPoint"
                  d={shapePath(shape)}
                  stroke="transparent"
                  strokeWidth={18 / v.scale + (shape.stroke ? shape.width : 0)}
                />
              )}
              {shape.nodes.map((n, i) => (
                <g key={i}>
                  {[n.in, n.out].map(
                    (h, j) =>
                      h && (
                        <g key={j}>
                          <line x1={n.x} y1={n.y} x2={h.x} y2={h.y} />
                          <circle cx={h.x} cy={h.y} r={r * 0.84} fill="#b7e5ff" />
                        </g>
                      ),
                  )}
                  <circle cx={n.x} cy={n.y} r={r} fill="white" />
                </g>
              ))}
            </>
          )}
          {a && b && (
            <g fill="#0886c01a" strokeDasharray={5 / v.scale} strokeWidth={1.5 / v.scale}>
              {s.tool === 'select' ? (
                <rect
                  x={Math.min(a.x, b.x)}
                  y={Math.min(a.y, b.y)}
                  width={Math.abs(a.x - b.x)}
                  height={Math.abs(a.y - b.y)}
                />
              ) : (
                <polygon points={points.map((p) => p.x + ',' + p.y).join(' ')} />
              )}
            </g>
          )}
        </svg>
      </div>
      <div
        ref={cursor}
        className="brushCursor"
        style={{ width: Math.max(size, 3), height: Math.max(size, 3) }}
      />
    </div>
  )
}
export type StatusHandle = { update: (p: Sample) => void }
export const Status = forwardRef<
  StatusHandle,
  { doc: StudioState; view: View; settings: Settings; gpu: 'ready' | 'gpu' | 'starting' }
>(function Status({ doc: d, view: v, settings: s, gpu }, ref) {
  const { t } = useTranslation('studio')
  const coords = useRef<HTMLSpanElement>(null),
    device = useRef<HTMLSpanElement>(null),
    pressure = useRef<HTMLElement>(null)
  useImperativeHandle(
    ref,
    () => ({
      update(p) {
        if (coords.current)
          coords.current.textContent = 'X  ' + Math.round(p.x) + '     Y  ' + Math.round(p.y)
        if (device.current)
          device.current.textContent = t(
            p.pointerType === 'pen' ? 'pen' : p.pointerType === 'touch' ? 'touch' : 'mouse',
          )
        if (pressure.current) pressure.current.textContent = Math.round(p.pressure * 100) + '%'
      },
    }),
    [t],
  )
  return (
    <footer data-testid="studio-status" data-status={gpu}>
      <span className="gpu">
        <i />
        {t(gpu)}
      </span>
      <span>
        {d.width}
        {' × '}
        {d.height}
        {' px'}
      </span>
      <span>
        {Math.round(v.scale * 100)}
        {'%'}
      </span>
      <span>
        <Icon name={s.tool} size={14} />
        {t(s.tool)}
      </span>
      {d.selection && <span>{t('hasSelection')}</span>}
      <span className="coords" ref={coords}>
        {'X  0     Y  0'}
      </span>
      <span ref={device} data-testid="device-studio">
        {t('mouse')}
      </span>
      <span>
        {t('pressure')}
        <b ref={pressure} data-testid="pressure-studio">
          {'0%'}
        </b>
      </span>
    </footer>
  )
})
