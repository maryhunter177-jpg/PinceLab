import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { appName, appTitle } from '../application/diagnostics'
import { projectStem, validProjectName } from '../application/projectName'
import {
  initialView,
  session,
  openDocument,
  saveFile,
  setWindowTitle,
  protect,
  closeWindow,
  zoom,
  type StudioState,
  type Settings,
  type Command,
  type Reply,
  type Brush,
  type Live,
  type View,
  type Tool,
} from '../application/studio'
import i18n, { type Label } from '../i18n'
import { importImage } from '../application/importImage'
import type { ImageSource } from '../application/studio'
import { PlaceImage } from './PlaceImage'
import { Icon } from './Icon'
import { App } from './App'
import { Colors } from './Colors'
import { Dialog, type Modal } from './Dialogs'
import { Layers } from './Layers'
import { Inspector, Tools } from './Panels'
import { Top } from './Top'
import { Status, Workspace, type StatusHandle, type Overlay } from './Workspace'
import {
  disabled,
  hotkeys,
  isVector,
  layers,
  needsStroke,
  preset,
  tools,
  type Action,
} from './controls'

const empty: StudioState = {
  width: 1600,
  height: 1200,
  white: true,
  layers: [],
  active: '',
  dirty: false,
  revision: 0,
  history: [],
  index: 0,
  selection: false,
  shape: null,
  building: false,
}
const normal: Settings = {
  tool: 'brush',
  brush: preset('brush'),
  color: '#1c3640',
  secondary: '#f6b549',
  fill: false,
  stroke: true,
  weight: 6,
  vectorPressure: true,
  tolerance: 22,
  scale: 1,
  straight: false,
}
type Continuation = 'close' | 'open' | 'new'
const shortcuts: Record<string, Action> = {
  n: 'new',
  o: 'open',
  i: 'importImage',
  s: 'save',
  z: 'undo',
  y: 'redo',
  d: 'deselect',
  t: 'transform',
  '0': 'fit',
  '+': 'zoomIn',
  '=': 'zoomIn',
  '-': 'zoomOut',
}
const cmdErrors: Record<string, Label> = {
  IMAGE_LIMIT: 'imageLimit',
  FILE_INVALID: 'badImage',
  FILE_TOO_LARGE: 'limit',
  file: 'badFile',
  badImage: 'badImage',
  missingCanvas: 'missingCanvas',
  imageLimit: 'imageLimit',
  unsafeSvg: 'unsafeSvg',
  version: 'version',
  limit: 'limit',
  locked: 'locked',
  last: 'last',
  groupBelow: 'groupBelow',
  needLayer: 'needLayer',
  noVector: 'noVector',
  gpu: 'gpu',
}
export function Studio() {
  const { t } = useTranslation('studio')
  const [doc, state] = useState(empty),
    [v, view] = useState(initialView)
  const [project, setProject] = useState({ name: '', saved: '' })
  const loading = useRef({ name: '', saved: '' })
  const projectName = project.name || t('untitled')
  const dirty = doc.dirty || project.name !== project.saved
  useEffect(() => {
    const title = appTitle + ' · ' + projectName + (dirty ? ' *' : '')
    void setWindowTitle(title).catch(() => console.warn('WINDOW_TITLE_FAILED'))
  }, [projectName, dirty])
  const [base, config] = useState(() => ({
      ...normal,
      vectorPressure: localStorage.getItem('pincelab.vectorPressure') !== 'false',
    })),
    [brushes, store] = useState<Partial<Record<Tool, Brush>>>({})
  const [overlay, show] = useState<Overlay>({ type: 'overlay', v: 1, shape: null, points: [] })
  const [gpu, status] = useState<'starting' | 'ready' | 'gpu'>('starting')
  const [collapsed, hide] = useState(window.innerWidth < 1020),
    [grid, lines] = useState(false)
  const [diag, diagnose] = useState(false),
    [modal, dialog] = useState<Modal | null>(null),
    [editingLayer, renameLayer] = useState(''),
    [busy, working] = useState(false)
  const [invertPen, setInvertPen] = useState(
    () => localStorage.getItem('pincelab.invertPen') === 'true',
  )
  const [image, preview] = useState<ImageSource | null>(null)
  const [dragging, highlight] = useState(false)
  const imageInput = useRef<HTMLInputElement>(null)
  const copyAction = useRef<'open' | 'import'>('open')
  const [notice, message] = useState<Label | null>(null)
  const [pan, hand] = useState(false),
    [alt, picker] = useState(false)
  const stage = useRef<HTMLDivElement>(null),
    paper = useRef<HTMLCanvasElement>(null),
    mini = useRef<HTMLCanvasElement>(null)
  const footer = useRef<StatusHandle>(null)
  const connection = useRef<ReturnType<typeof session> | null>(null)
  const continuation = useRef<Continuation | null>(null),
    afterSave = useRef<Continuation | null>(null)
  const saving = useRef(false)
  saving.current = busy
  const current = useRef(empty),
    fitNext = useRef(true),
    fitMode = useRef(true),
    timer = useRef(0)
  const live = useRef<Live>({
    settings: normal,
    width: 1600,
    height: 1200,
    view: initialView,
    blocked: true,
    pan: false,
    alt: false,
    shift: false,
    invertPen,
  })
  const brushNow = brushes[base.tool] ?? preset(base.tool)
  const settings = {
    ...base,
    stroke: base.stroke || needsStroke(base.tool, doc.shape),
    brush: brushNow,
    scale: v.scale,
  }
  Object.assign(live.current, {
    settings,
    eraser: brushes.eraser ?? preset('eraser'),
    width: doc.width,
    height: doc.height,
    view: v,
    blocked: diag || !!modal || !!image || busy || gpu !== 'ready',
    invertPen,
    pan,
    alt,
  })
  function send(c: Command) {
    connection.current?.execute(c)
  }
  function notify(key: Label) {
    message(key)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => message(null), 4200)
  }
  async function importFile(files: FileList | null) {
    if (live.current.blocked || !files?.length) return
    if (files.length > 1) {
      notify('oneImage')
      return
    }
    live.current.blocked = true
    connection.current?.cancel()
    hand(false)
    picker(false)
    live.current.shift = false
    message(null)
    working(true)
    try {
      if (/\.sai2?$/i.test(files[0].name)) {
        copyAction.current = 'import'
        dialog('saiCopy')
        return
      }
      const next = await importImage(files[0], t('reference'))
      preview(next)
    } catch (e) {
      notify(e instanceof Error ? (cmdErrors[e.message] ?? 'badImage') : 'badImage')
    } finally {
      working(false)
    }
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (
        live.current.blocked ||
        (e.target instanceof HTMLElement &&
          e.target.matches(
            'input:not([type]),input[type=text],input[type=number],textarea,[contenteditable=true]',
          ))
      )
        return
      const data = e.clipboardData
      if (!data) return
      if (data.files.length) {
        e.preventDefault()
        void importFile(data.files)
      } else if (data.types.includes('text/uri-list') || data.types.includes('text/html'))
        notify('localImage')
    }
    function over(e: DragEvent) {
      e.preventDefault()
      if (e.dataTransfer) {
        const ready = !live.current.blocked && e.dataTransfer.types.includes('Files')
        e.dataTransfer.dropEffect = ready ? 'copy' : 'none'
        highlight(ready)
      }
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget) highlight(false)
    }
    function drop(e: DragEvent) {
      e.preventDefault()
      highlight(false)
      if (live.current.blocked) return
      const files = e.dataTransfer?.files
      if (files?.length) void importFile(files)
      else notify('localImage')
    }
    function blur() {
      highlight(false)
    }
    window.addEventListener('paste', paste)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('blur', blur)
    }
  })
  function change(next: View) {
    fitMode.current = false
    live.current.view = next
    view(next)
  }
  function fit() {
    const el = stage.current
    if (!el) return
    const { width, height } = current.current
    const scale = Math.max(
      0.01,
      Math.min(32, (el.clientWidth - 64) / width, (el.clientHeight - 64) / height),
    )
    change({ ...initialView, scale })
    fitMode.current = true
  }
  function brush(patch: Partial<Brush>) {
    store((old) => ({
      ...old,
      [base.tool]: { ...(old[base.tool] ?? preset(base.tool)), ...patch },
    }))
  }
  function set(patch: Partial<Settings>) {
    if (patch.vectorPressure !== undefined)
      localStorage.setItem('pincelab.vectorPressure', String(patch.vectorPressure))
    const next = { ...settings, ...patch }
    config((old) => ({ ...old, ...patch }))
    if (
      doc.shape &&
      isVector(settings.tool) &&
      Object.keys(patch).some((key) =>
        ['color', 'secondary', 'weight', 'fill', 'stroke'].includes(key),
      )
    ) {
      send({
        op: 'style',
        style: {
          stroke: next.stroke ? next.color : null,
          fill: next.fill ? next.secondary : null,
          width: next.weight,
        },
        merge: patch.weight !== undefined || !!patch.color || !!patch.secondary,
      })
    }
  }
  function swap() {
    set({ color: base.secondary, secondary: base.color })
  }
  function choose(tool: Tool) {
    if (tool === base.tool) return
    if (doc.building) send({ op: 'finish' })
    if (doc.shape && tool !== 'move' && tool !== 'nodes') send({ op: 'active', id: doc.active })
    set({ tool })
  }
  function save(kind: Extract<Command, { op: 'save' }>['kind'], transparent = false) {
    working(true)
    send({ op: 'save', kind, transparent })
  }
  async function proceed(action: Continuation) {
    continuation.current = null
    dialog(null)
    try {
      if (action === 'close') {
        await closeWindow()
        return
      }
      if (action === 'new') {
        dialog('new')
        return
      }
      working(true)
      const file = await openDocument({ allFiles: t('allFiles'), images: t('images') })
      if (!file) {
        working(false)
      } else if ('image' in file) {
        if (/\.sai2?$/i.test(file.name)) {
          working(false)
          copyAction.current = 'open'
          dialog('saiCopy')
          return
        }
        if (/\.psd$/i.test(file.name)) {
          if (file.image.size > 128 * 1024 * 1024) throw Error('imageLimit')
          const name = file.name.slice(0, -4).trim() || t('layer') + ' 1'
          const bytes = new Uint8Array(await file.image.arrayBuffer())
          loading.current = { name, saved: name }
          send({ op: 'openPsd', bytes, name, label: t('layer') })
          return
        }
        const image = await importImage(file.image, t('layer') + ' 1')
        const name = file.name.replace(/\.[^.]+$/, '').trim() || image.name
        loading.current = { name, saved: name }
        send({ op: 'openImage', image })
      } else {
        const name = projectStem(file.name)
        loading.current = { name, saved: name }
        send({ op: 'open', text: file.text })
      }
    } catch (error) {
      working(false)
      const code = error instanceof Error ? error.message : String(error)
      notify(cmdErrors[code] ?? 'busyFile')
    }
  }
  function request(action: Continuation) {
    if (dirty) {
      continuation.current = action
      dialog('unsaved')
    } else void proceed(action)
  }
  async function write(file: Extract<Reply, { type: 'file' }>) {
    const next = afterSave.current
    afterSave.current = null
    try {
      const suggestion = validProjectName(project.name) ? project.name : appName
      const written = await saveFile(suggestion + '.' + file.kind, file.bytes)
      working(false)
      if (!written) return
      if (file.kind === 'pincelab') {
        const name = projectStem(written)
        setProject({ name, saved: name })
        send({ op: 'saved', revision: file.revision })
        notify('saved')
        if (next && current.current.revision === file.revision) void proceed(next)
      } else notify('exported')
    } catch {
      working(false)
      notify('busyFile')
    }
  }
  function receive(reply: Reply) {
    switch (reply.type) {
      case 'ready':
        status(reply.ok ? 'ready' : 'gpu')
        break
      case 'placed':
        working(false)
        config((old) => ({ ...old, tool: 'brush' }))
        notify(reply.trace ? 'traceReady' : 'imageReady')
        break
      case 'loaded':
        if (reply.psd) notify(reply.psd === 'merged' ? 'mergedPsd' : 'clippedPsd')
        setProject(loading.current)
        fitNext.current = true
        working(false)
        break
      case 'state': {
        const d = reply.state,
          old = current.current
        current.current = d
        state(d)
        show({ type: 'overlay', v: 1, shape: d.shape, points: [] })
        if (d.shape && old.shape?.id !== d.shape.id) {
          const sh = d.shape
          config((b) => ({
            ...b,
            color: sh.stroke ?? b.color,
            secondary: sh.fill ?? b.secondary,
            fill: !!sh.fill,
            stroke: !!sh.stroke,
            weight: sh.width,
          }))
        }
        if (fitNext.current || d.width !== old.width || d.height !== old.height) {
          fitNext.current = false
          fit()
        }
        break
      }
      case 'mini': {
        const el = mini.current
        if (el) {
          el.width = reply.w
          el.height = reply.h
          el.getContext('2d')?.putImageData(
            new ImageData(new Uint8ClampedArray(reply.pixels), reply.w, reply.h),
            0,
            0,
          )
        }
        break
      }
      case 'overlay':
        show(reply)
        break
      case 'color':
        config((old) => ({ ...old, color: reply.color }))
        break
      case 'file':
        void write(reply)
        break
      case 'error':
        working(false)
        afterSave.current = null
        notify(cmdErrors[reply.code] ?? 'failed')
        break
    }
  }
  // The worker and close listener live for the entire session, including renames.
  const onReply = useEffectEvent(receive)
  const onClose = useEffectEvent(() => {
    if (saving.current) return true
    if (!dirty) return false
    if (!live.current.blocked) request('close')
    else diagnose(false)
    return true
  })
  useEffect(() => {
    const el = stage.current!
    const handle = session(
      paper.current!,
      el,
      live.current,
      onReply,
      change,
      (p) => footer.current?.update(p),
      i18n.t('studio:layer') + ' 1',
    )
    connection.current = handle
    const observer = new ResizeObserver(() => {
      if (fitMode.current) fit()
      else view((old) => ({ ...old }))
    })
    observer.observe(el)
    const stop = protect(onClose)
    return () => {
      handle.destroy()
      observer.disconnect()
      stop()
      window.clearTimeout(timer.current)
    }
  }, [])
  function act(key: Action) {
    if (disabled(key, doc)) return
    const layerAction = layers.find((a) => a === key)
    if (layerAction) {
      const active = doc.layers.find((l) => l.id === doc.active)!
      const name =
        key === 'copy'
          ? active.name.slice(0, 84) + ' · ' + t('copyName')
          : t(key === 'group' ? 'folder' : key === 'vector' ? 'vector' : 'raster') +
            ' ' +
            (doc.layers.length + 1)
      send({ op: 'layer', action: layerAction, name })
      if (key === 'raster' || key === 'vector')
        config((b) => ({ ...b, tool: key === 'raster' ? 'brush' : 'bezier' }))
      return
    }
    switch (key) {
      case 'name':
        renameLayer(doc.active)
        break
      case 'importImage':
        imageInput.current?.click()
        break
      case 'new':
      case 'open':
        request(key)
        break
      case 'save':
        save('pincelab')
        break
      case 'exportBMP':
        save('bmp')
        break
      case 'exportJPG':
        save('jpg')
        break
      case 'renameProject':
      case 'saveAs':
      case 'exportWEBP':
      case 'exportTIFF':
      case 'exportPNG':
      case 'exportSVG':
      case 'shortcuts':
      case 'resize':
      case 'resizeCanvas':
      case 'transform':
        dialog(key)
        break
      case 'undo':
      case 'redo':
      case 'paper':
      case 'deselect':
      case 'deletePixels':
        send({ op: key })
        break
      case 'cw':
      case 'ccw':
      case 'flipX':
      case 'flipY': {
        const swap = key === 'cw' || key === 'ccw'
        send({
          op: 'canvas',
          mode: key,
          width: swap ? doc.height : doc.width,
          height: swap ? doc.width : doc.height,
        })
        break
      }
      case 'fit':
        fit()
        break
      case 'zoomIn':
      case 'zoomOut':
        change(zoom(v, key === 'zoomIn' ? 1.25 : 0.8))
        break
      case 'mirror':
        change({ ...v, mirror: !v.mirror })
        break
      case 'grid':
        lines(!grid)
        break
      case 'collapse':
        hide(!collapsed)
        break
      case 'diagnostic':
        connection.current?.cancel()
        diagnose(true)
        break
    }
  }
  useEffect(() => {
    function release() {
      hand(false)
      picker(false)
      Object.assign(live.current, { pan: false, alt: false, shift: false })
    }
    function keys(e: KeyboardEvent) {
      const down = e.type === 'keydown',
        key = e.key.toLowerCase()
      if (!down) {
        if (key === ' ') hand((live.current.pan = false))
        if (key === 'alt') picker((live.current.alt = false))
        if (key === 'shift') live.current.shift = false
        return
      }
      if (
        diag ||
        image ||
        busy ||
        modal ||
        (e.defaultPrevented && !(e.ctrlKey && ['0', '+', '=', '-'].includes(key)))
      )
        return
      const target = e.target
      if (
        target instanceof HTMLElement &&
        target.matches(
          'input[type=text],input:not([type]),input[type=number],textarea,[contenteditable=true]',
        )
      )
        return
      if (key === 'f2' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault()
        if (!e.repeat) act('name')
        return
      }
      if ((key === 'f7' || key === 'f8') && !e.altKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault()
        if (!e.repeat) connection.current?.navigate(key === 'f8' ? 1 : -1, e.ctrlKey)
        return
      }
      if (e.ctrlKey || e.metaKey) {
        const action =
          key === 's' && e.shiftKey ? 'saveAs' : key === 'z' && e.shiftKey ? 'redo' : shortcuts[key]
        if (action) {
          e.preventDefault()
          if (!e.repeat || ['undo', 'redo', 'zoomIn', 'zoomOut'].includes(action)) act(action)
        }
        return
      }
      if (key === 'shift') {
        live.current.shift = true
        return
      }
      if (key === 'alt') {
        e.preventDefault()
        picker((live.current.alt = true))
        return
      }
      if (key === ' ') {
        e.preventDefault()
        hand((live.current.pan = true))
        return
      }
      if (e.altKey) return
      const tool = tools.find((k) => hotkeys[k]?.toLowerCase() === key)
      if (tool) choose(tool)
      else if (key === 'x' && !e.repeat) swap()
      else if (key === 'h' && !e.repeat) act('mirror')
      else if (
        key === '[' ||
        key === ']' ||
        e.code === 'BracketLeft' ||
        e.code === 'BracketRight'
      ) {
        const dir = key === '[' || e.code === 'BracketLeft' ? -1 : 1
        if (isVector(base.tool)) set({ weight: Math.max(1, Math.min(160, base.weight + dir)) })
        else
          brush({
            size: Math.max(
              1,
              Math.min(500, brushNow.size + dir * Math.max(1, Math.round(brushNow.size * 0.1))),
            ),
          })
      } else if (key === 'escape')
        send({ op: doc.selection && !doc.building ? 'deselect' : 'cancel' })
      else if (key === 'enter' && doc.building) send({ op: 'finish' })
      else if (key === 'delete' && !e.repeat) act('deletePixels')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('keyup', keys)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('keyup', keys)
      window.removeEventListener('blur', release)
    }
  })
  const options = { settings, set, choose, doc, send, brush, act }
  return (
    <>
      <div className="studio" inert={diag}>
        <input
          type="file"
          ref={imageInput}
          hidden
          data-testid="image-input"
          aria-label={t('importImage')}
          onChange={(e) => {
            const input = e.currentTarget
            void importFile(input.files)
            input.value = ''
          }}
        />
        {dragging && (
          <div className="dropImage">
            <Icon name="importImage" size={25} />
            {t('dropImage')}
          </div>
        )}
        <Top
          {...options}
          projectName={projectName}
          dirty={dirty}
          view={v}
          grid={grid}
          change={change}
          collapsed={collapsed}
        />
        <main>
          <aside className="left">
            <Colors
              color={base.color}
              secondary={base.secondary}
              change={(hex, second) => set(second ? { secondary: hex } : { color: hex })}
              swap={swap}
            />
            <Tools {...options} />
            <Layers doc={doc} act={act} send={send} edit={editingLayer} setEdit={renameLayer} />
          </aside>
          <Workspace
            doc={doc}
            stage={stage}
            paper={paper}
            view={v}
            settings={settings}
            overlay={overlay}
            grid={grid}
            pan={pan}
            alt={alt}
          />
          <Inspector
            {...options}
            collapsed={collapsed}
            stage={stage}
            mini={mini}
            view={v}
            change={change}
          />
        </main>
        <Status ref={footer} settings={settings} doc={doc} view={v} gpu={gpu} />
        {(notice || busy || gpu === 'gpu') && (
          <div className={'toast' + (busy ? ' busy' : '')} role="status">
            {t(busy ? 'busy' : gpu === 'gpu' ? 'gpu' : notice!)}
          </div>
        )}
        {image && (
          <PlaceImage
            image={image}
            doc={doc}
            mini={mini}
            close={() => preview(null)}
            submit={(placement) => {
              preview(null)
              working(true)
              send({
                op: 'place',
                image,
                placement,
                drawName: t('traceLayer') + ' ' + (doc.layers.length + 1),
              })
            }}
          />
        )}
        {modal && (
          <Dialog
            key={modal}
            chooseCopy={() => {
              dialog(null)
              if (copyAction.current === 'open') void proceed('open')
              else imageInput.current?.click()
            }}
            mode={modal}
            doc={doc}
            projectName={project.name}
            rename={(name) => {
              setProject((old) => ({ ...old, name }))
              dialog(null)
            }}
            invertPen={invertPen}
            onInvertPen={(value) => {
              localStorage.setItem('pincelab.invertPen', String(value))
              setInvertPen(value)
            }}
            close={() => {
              continuation.current = null
              dialog(null)
            }}
            submit={(c, name = '') => {
              dialog(null)
              if (c.op === 'new') loading.current = { name, saved: '' }
              if (c.op === 'save' || c.op === 'new') working(true)
              send(c)
            }}
            discard={() => {
              if (continuation.current) void proceed(continuation.current)
            }}
            save={() => {
              afterSave.current = continuation.current
              continuation.current = null
              dialog(null)
              save('pincelab')
            }}
          />
        )}
      </div>
      {diag && (
        <div className="diagnostics">
          <App onBack={() => diagnose(false)} />
        </div>
      )}
    </>
  )
}
