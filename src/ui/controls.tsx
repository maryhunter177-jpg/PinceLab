import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import type { Label } from '../i18n'
import { Icon } from './Icon'
import {
  paintTools,
  vectorTools,
  type Tool,
  type Brush,
  type Command,
  type StudioState,
} from '../application/studio'
export type Send = (c: Command) => void
export const layers = [
  'raster',
  'vector',
  'group',
  'copy',
  'up',
  'down',
  'inside',
  'out',
  'remove',
] as const
export const menus = {
  file: [
    'new',
    'open',
    'renameProject',
    'importImage',
    'save',
    'saveAs',
    'exportPNG',
    'exportJPG',
    'exportWEBP',
    'exportBMP',
    'exportTIFF',
    'exportSVG',
  ],
  edit: ['undo', 'redo', 'transform', 'deselect', 'deletePixels'],
  canvas: ['resize', 'resizeCanvas', 'cw', 'ccw', 'flipX', 'flipY', 'paper'],
  layer: ['name', ...layers],
  view: ['zoomIn', 'zoomOut', 'fit', 'mirror', 'grid', 'collapse'],
  help: ['shortcuts', 'diagnostic'],
} as const
export type Action = (typeof menus)[keyof typeof menus][number]
export const tools: Tool[] = [
  ...paintTools,
  'bucket',
  'picker',
  'select',
  'lasso',
  'wand',
  'move',
  ...vectorTools,
]
export const hotkeys: Partial<Record<Label, string>> = {
  new: 'Ctrl+N',
  open: 'Ctrl+O',
  importImage: 'Ctrl+I',
  pasteImage: 'Ctrl+V',
  save: 'Ctrl+S',
  saveAs: 'Ctrl+Shift+S',
  name: 'F2',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
  fit: 'Ctrl+0',
  zoomIn: 'Ctrl++',
  zoomOut: 'Ctrl+−',
  transform: 'Ctrl+T',
  deselect: 'Ctrl+D',
  deletePixels: 'Del',
  pencil: 'N',
  ink: 'K',
  brush: 'B',
  watercolor: 'W',
  eraser: 'E',
  bucket: 'G',
  picker: 'I',
  select: 'M',
  lasso: 'L',
  move: 'V',
  bezier: 'P',
  rectangle: 'U',
  nodes: 'A',
  mirror: 'H',
  swap: 'X',
  finish: 'Enter',
  brushSize: '[  ]',
}
export function isVector(tool: Tool) {
  return vectorTools.some((key) => key === tool)
}
export function needsStroke(tool: Tool, shape: StudioState['shape']) {
  if (!shape) return tool === 'line'
  return !shape.closed && shape.nodes.length === 2 && !shape.nodes[0].out && !shape.nodes[1].in
}
export function isBrush(tool: Tool) {
  return paintTools.some((key) => key === tool)
}
export function preset(tool: Tool): Brush {
  const [size, opacity, hardness, mix] = (
    {
      pencil: [4, 1, 0.88, 0],
      ink: [8, 1, 1, 0],
      brush: [24, 1, 0.82, 0],
      airbrush: [90, 0.45, 0.05, 0],
      watercolor: [55, 0.67, 0.39, 0.72],
      marker: [32, 0.6, 1, 0],
      eraser: [42, 1, 0.98, 0],
    } as Partial<Record<Tool, number[]>>
  )[tool] ?? [16, 1, 1, 0]
  return {
    size,
    opacity,
    hardness,
    mix,
    stabilizer: tool === 'ink' ? 4 : 2,
    pressureSize: true,
    pressureOpacity: tool === 'watercolor' || tool === 'airbrush',
  }
}
export function disabled(key: Action, d: StudioState) {
  const active = d.layers.find((l) => l.id === d.active)
  if (!active) return true
  switch (key) {
    case 'undo':
      return !d.index
    case 'redo':
      return d.index === d.history.length - 1
    case 'deselect':
      return !d.selection && !d.shape
    case 'up':
      return active.index === active.count - 1
    case 'down':
      return active.index === 0
    case 'inside':
      return !d.layers.some(
        (l) => l.parent === active.parent && l.index === active.index - 1 && l.type === 'group',
      )
    case 'out':
      return !active.parent
    case 'remove':
      return active.locked || (!active.parent && active.count === 1)
    default:
      return false
  }
}
export function Button({
  label,
  icon = label,
  onClick,
  active,
  disabled,
  id,
  children,
}: {
  label: Label
  icon?: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
  id?: string
  children?: ReactNode
}) {
  const { t } = useTranslation('studio')
  return (
    <button
      type="button"
      className="command"
      title={[t(label), hotkeys[label]].filter(Boolean).join(' · ')}
      aria-label={t(label)}
      aria-pressed={active}
      disabled={disabled}
      data-testid={id}
      onClick={onClick}
    >
      <Icon name={icon} />
      {children}
    </button>
  )
}
export function Range({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  unit = '%',
  step = 1,
}: {
  label: Label
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  unit?: string
  step?: number
}) {
  const { t } = useTranslation('studio')
  return (
    <label className="range">
      <span>{t(label)}</span>
      <input
        type="range"
        style={{ '--pct': ((value - min) * 100) / (max - min) + '%' } as React.CSSProperties}
        aria-label={t(label)}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <output>
        {Math.round(value * 10) / 10}
        {unit}
      </output>
    </label>
  )
}
export function Check({
  label,
  checked,
  change,
  disabled,
}: {
  label: Label
  checked: boolean
  change: (n: boolean) => void
  disabled?: boolean
}) {
  const { t } = useTranslation('studio')
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => change(e.target.checked)}
      />
      {t(label)}
    </label>
  )
}
export function Heading({
  label,
  icon = label,
  children,
}: {
  label: Label
  icon?: string
  children?: ReactNode
}) {
  const { t } = useTranslation('studio')
  return (
    <h2>
      <Icon name={icon} size={15} />
      {t(label)}
      {children}
    </h2>
  )
}

export function reveal(row: HTMLElement | null) {
  const list = row?.parentElement
  if (!row || !list) return
  const delta = row.getBoundingClientRect().top - list.getBoundingClientRect().top
  if (delta < 0) list.scrollTop += delta
  else if (delta + row.clientHeight > list.clientHeight)
    list.scrollTop += delta + row.clientHeight - list.clientHeight
}
