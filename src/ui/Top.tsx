import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { appName, appVersion } from '../application/diagnostics'
import { rotateView, zoom, type View } from '../application/studio'
import logo from '../../src-tauri/icons/icon.svg'
import { Button, menus, disabled, hotkeys, isBrush, type Action } from './controls'
import { Icon } from './Icon'
import type { Options } from './Panels'
function NumberField({
  value,
  min,
  max,
  unit,
  label,
  set,
}: {
  value: number
  min: number
  max: number
  unit: string
  label: string
  set: (v: number) => void
}) {
  const [edit, editing] = useState<string | null>(null)
  return (
    <label className="numberField">
      <input
        aria-label={label}
        title={label}
        type="number"
        value={edit ?? value}
        min={min}
        max={max}
        onFocus={(e) => e.target.select()}
        onChange={(e) => editing(e.target.value)}
        onBlur={(e) => {
          if (e.target.value !== '') set(Math.min(max, Math.max(min, e.target.valueAsNumber)))
          editing(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = String(value)
            e.currentTarget.blur()
          }
        }}
      />
      {unit}
    </label>
  )
}
export function Top({
  doc,
  projectName,
  dirty,
  act,
  view: v,
  change,
  collapsed,
  grid,
  settings: s,
  brush,
}: Options & {
  projectName: string
  dirty: boolean
  view: View
  change: (v: View) => void
  collapsed: boolean
  grid: boolean
}) {
  const { t, i18n } = useTranslation('studio')
  const [dark, night] = useState(document.documentElement.dataset.theme === 'dark')
  const [menu, open] = useState<keyof typeof menus | null>(null)
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    function away(e: Event) {
      if (!(e.target instanceof Node) || !nav.current?.contains(e.target)) {
        if (menu && e.target instanceof Element && e.target.closest('.stage')) e.stopPropagation()
        open(null)
      }
    }
    function esc(e: KeyboardEvent) {
      if (menu && e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        open(null)
      }
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc, true)
    window.addEventListener('blur', away)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc, true)
      window.removeEventListener('blur', away)
    }
  }, [menu])
  const toggle = { paper: doc.white, grid, mirror: v.mirror, collapse: collapsed }
  function rotate(delta: number) {
    change(rotateView(v, delta))
  }
  return (
    <>
      <header>
        <div className="brand">
          <img src={logo} alt={''} />
          <b>
            {appName} <small>{appVersion}</small>
          </b>
        </div>
        <nav ref={nav}>
          {(Object.keys(menus) as (keyof typeof menus)[]).map((key) => (
            <div key={key} className="menu">
              <button
                data-testid={'menu-' + key}
                aria-expanded={menu === key}
                onPointerEnter={() => {
                  if (menu) open(key)
                }}
                onClick={() => open(menu === key ? null : key)}
              >
                {t(key)}
              </button>
              {menu === key && (
                <div className="popup" role="menu">
                  {menus[key].map((action: Action) => (
                    <button
                      key={action}
                      role="menuitem"
                      data-testid={'action-' + action}
                      disabled={disabled(action, doc)}
                      onClick={() => {
                        open(null)
                        act(action)
                      }}
                    >
                      <span>
                        <Icon
                          name={toggle[action as keyof typeof toggle] ? 'check' : action}
                          size={15}
                        />
                      </span>
                      {t(action === 'collapse' && collapsed ? 'expand' : action)}
                      <kbd>{hotkeys[action]}</kbd>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="end">
          <button
            className="importAction"
            data-testid="import-image"
            title={t('importImage') + ' · ' + hotkeys.importImage}
            aria-label={t('importImage')}
            onClick={() => act('importImage')}
          >
            <Icon name="importImage" size={17} />
            <span>{t('importImage')}</span>
          </button>
          <button
            className="save"
            data-testid="save-project"
            onClick={() => act('save')}
            title={t('save')}
          >
            <Icon name="save" size={16} />
            <span>{t('save')}</span>
          </button>
          <select
            value={i18n.language}
            aria-label={t('language')}
            data-testid="language"
            onChange={(e) => {
              void i18n.changeLanguage(e.target.value)
              e.target.blur()
            }}
          >
            {['pt-BR', 'en-US', 'es'].map((k) => (
              <option key={k} value={k}>
                {k.toUpperCase()}
              </option>
            ))}
          </select>
          <Button
            id="theme"
            label={dark ? 'light' : 'dark'}
            icon={dark ? 'sun' : 'moon'}
            onClick={() => {
              const theme = dark ? 'light' : 'dark'
              localStorage.setItem('pincelab.theme', theme)
              document.documentElement.dataset.theme = theme
              night(!dark)
            }}
          />
        </div>
      </header>
      <div className="quick">
        <div className="documentName">
          <button
            data-testid="project-name"
            aria-label={t('renameProject') + ' · ' + projectName}
            title={projectName + ' · ' + t('renameProject')}
            onClick={() => act('renameProject')}
          >
            <Icon name="file" size={15} />
            <span>{projectName}</span>
            {dirty && '*'}
          </button>
          <small>
            {doc.width}
            {' × '}
            {doc.height}
            {' px'}
          </small>
        </div>
        {(['undo', 'redo'] as const).map((k) => (
          <Button
            key={k}
            label={k}
            id={'action-' + k}
            disabled={disabled(k, doc)}
            onClick={() => act(k)}
          />
        ))}
        <i />
        <Button label="zoomOut" icon="minus" onClick={() => act('zoomOut')} />
        <NumberField
          value={Math.round(v.scale * 100)}
          min={1}
          max={3200}
          unit="%"
          label={t('zoom')}
          set={(n) => change(zoom(v, n / 100 / v.scale))}
        />
        <Button label="zoomIn" icon="plus" onClick={() => act('zoomIn')} />
        <Button label="fit" onClick={() => act('fit')} />
        <i />
        <Button label="viewLeft" icon="rotateLeft" onClick={() => rotate(-15)} />
        <NumberField
          value={v.angle}
          min={-180}
          max={180}
          unit="°"
          label={t('angle')}
          set={(angle) => change({ ...v, angle })}
        />
        <Button label="viewRight" icon="rotateRight" onClick={() => rotate(15)} />
        <Button label="mirror" icon="flipX" active={v.mirror} onClick={() => act('mirror')} />
        <Button label="grid" active={grid} onClick={() => act('grid')} />
        <i />
        <label className="stabilizer">
          {t('stabilizer')}
          <select
            aria-label={t('stabilizer')}
            value={s.brush.stabilizer}
            disabled={!isBrush(s.tool)}
            onChange={(e) => {
              brush({ stabilizer: Number(e.target.value) })
              e.target.blur()
            }}
          >
            {Array.from({ length: 11 }, (_, i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        <Button
          id="toggle-inspector"
          label={collapsed ? 'expand' : 'collapse'}
          onClick={() => act('collapse')}
        />
      </div>
    </>
  )
}
