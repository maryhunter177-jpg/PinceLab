import { useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'
import './colors.css'

interface HSV {
  h: number
  s: number
  v: number
}
interface ColorProps {
  color: string
  secondary: string
  change: (hex: string, second: boolean) => void
  swap: () => void
}
const paletteKey = 'pincelab.palette.v1'
const defaults = [
  '#212530',
  '#7e8999',
  '#c7d0dd',
  '#ffffff',
  '#dc4255',
  '#f2873c',
  '#f1c942',
  '#56aa69',
  '#239c9a',
  '#347ddd',
  '#825dcc',
  '#dc76a7',
]

function loadPalette(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(paletteKey) ?? 'null')
    if (
      Array.isArray(stored) &&
      stored.length === defaults.length &&
      stored.every((item) => typeof item === 'string' && /^#[0-9a-f]{6}$/i.test(item))
    )
      return stored
  } catch {
    // A disabled or corrupt storage area must not disable color selection.
  }
  return defaults
}

function toHSV(color: string, memory?: HSV): HSV {
  const rgb = parseInt(color.slice(1), 16)
  const r = (rgb >> 16) / 255
  const g = ((rgb >> 8) & 255) / 255
  const b = (rgb & 255) / 255
  const v = Math.max(r, g, b)
  const delta = v - Math.min(r, g, b)
  const sector = v === r ? g - b : v === g ? b - r : r - g
  const offset = v === r ? 0 : v === g ? 2 : 4
  const h = delta ? ((sector / delta + offset) * 60 + 360) % 360 : (memory?.h ?? 0)
  return { h, s: v ? delta / v : (memory?.s ?? 0), v }
}

function toHex({ h, s, v }: HSV): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    const value = v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return '#' + channel(5) + channel(3) + channel(1)
}

function pad(select: (x: number, y: number) => void) {
  const update = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const clamp = (n: number) => Math.max(0, Math.min(1, n))
    select(
      clamp((event.clientX - rect.left) / rect.width),
      clamp((event.clientY - rect.top) / rect.height),
    )
  }
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || !event.isPrimary) return
      event.preventDefault()
      event.currentTarget.querySelector('input')?.focus({ preventScroll: true })
      event.currentTarget.setPointerCapture(event.pointerId)
      update(event)
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (event.currentTarget.hasPointerCapture(event.pointerId) && event.buttons & 1) update(event)
    },
  }
}

export function Colors({ color, secondary, change, swap }: ColorProps) {
  const { t } = useTranslation('studio')
  const [palette, setPalette] = useState(loadPalette)
  const [draft, setDraft] = useState<string | null>(null)
  const [memory, remember] = useState(() => ({ color: color.toLowerCase(), ...toHSV(color) }))
  const primary = color.toLowerCase()
  // Keep hue at gray, and saturation at black. Avoid jumping to the nearest
  // representable 8-bit hue between successive points of a drag.
  const hsv = memory.color === primary ? memory : toHSV(primary, memory)
  const angle = (hsv.h * Math.PI) / 180
  function adjust(delta: Partial<HSV>) {
    const next = { ...hsv, ...delta }
    const hex = toHex(next)
    remember({ ...next, color: hex })
    change(hex, false)
  }
  function save() {
    const items = [primary, ...palette.filter((c) => c !== primary)].slice(0, defaults.length)
    setPalette(items)
    try {
      localStorage.setItem(paletteKey, JSON.stringify(items))
    } catch {
      /* Continue using the in-memory palette if storage is unavailable. */
    }
  }
  function commit(value: string) {
    const digits = value.trim().replace(/^#/, '')
    const full = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits
    const hex = '#' + full.toLowerCase()
    if (hex !== primary && /^[0-9a-f]{6}$/i.test(full)) change(hex, false)
    setDraft(null)
  }
  const swapHint = t('swap') + ' (X)'
  return (
    <div className="pl-colors" role="group" aria-label={t('color')}>
      <div className="pl-wheel">
        <div
          className="pl-hue"
          title={t('hue')}
          {...pad((x, y) =>
            adjust({ h: ((Math.atan2(x - 0.5, 0.5 - y) * 180) / Math.PI + 360) % 360 }),
          )}
        >
          <input
            type="range"
            aria-label={t('hue')}
            min={0}
            max={359}
            value={Math.min(359, Math.round(hsv.h))}
            onChange={(event) => adjust({ h: event.currentTarget.valueAsNumber })}
          />
          <span
            className="pl-target"
            style={{ left: 50 + 45 * Math.sin(angle) + '%', top: 50 - 45 * Math.cos(angle) + '%' }}
          />
        </div>
        <div
          className="pl-sv"
          title={t('sat')}
          style={{ backgroundColor: toHex({ h: hsv.h, s: 1, v: 1 }) }}
          {...pad((x, y) => adjust({ s: x, v: 1 - y }))}
        >
          <input
            type="range"
            aria-label={t('saturation')}
            min={0}
            max={100}
            value={Math.round(hsv.s * 100)}
            onChange={(event) => adjust({ s: event.currentTarget.valueAsNumber / 100 })}
          />
          <input
            type="range"
            aria-label={t('value')}
            min={0}
            max={100}
            value={Math.round(hsv.v * 100)}
            onChange={(event) => adjust({ v: event.currentTarget.valueAsNumber / 100 })}
          />
          <span
            className="pl-target"
            style={{
              left: hsv.s * 100 + '%',
              top: (1 - hsv.v) * 100 + '%',
              backgroundColor: primary,
            }}
          />
        </div>
      </div>
      <div className="pl-color-controls">
        <div className="pl-paints">
          <input
            type="color"
            aria-label={t('primary')}
            title={t('primary')}
            value={primary}
            onChange={(event) => change(event.currentTarget.value, false)}
          />
          <button type="button" title={swapHint} aria-label={swapHint} onClick={swap}>
            <Icon name="swap" size={16} />
          </button>
          <input
            type="color"
            aria-label={t('secondary')}
            title={t('secondary')}
            value={secondary}
            onChange={(event) => change(event.currentTarget.value, true)}
          />
        </div>
        <div className="pl-hex">
          <input
            type="text"
            aria-label={t('hex')}
            title={t('hex')}
            value={draft ?? primary.toUpperCase()}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onBlur={(event) => commit(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Escape') event.currentTarget.value = primary
              if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                event.currentTarget.blur()
              }
            }}
          />
          <button type="button" title={t('saveColor')} aria-label={t('saveColor')} onClick={save}>
            <Icon name="plus" size={16} />
          </button>
        </div>
        <div className="pl-palette" role="group" aria-label={t('palette')}>
          {palette.map((hex, index) => (
            <button
              key={index}
              type="button"
              style={{ backgroundColor: hex }}
              title={hex.toUpperCase() + ' · Shift ⇧ ' + t('secondary')}
              aria-label={hex.toUpperCase()}
              aria-pressed={hex === primary}
              onClick={(event) => change(hex, event.shiftKey)}
              onContextMenu={(event) => {
                event.preventDefault()
                change(hex, true)
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
