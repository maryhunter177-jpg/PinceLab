import type { Request, Reply } from '../../core/actions'
import { Editor } from './editor'
import { Paper, thumbnail } from './paper'
import { compose } from '../compositor'

function send(data: Reply, transfer: Transferable[] = []) {
  self.postMessage(data, { transfer })
}
let editor: Editor, paper: Paper | undefined
let pending = false,
  refreshMini = false,
  lastMini = 0
function draw() {
  pending = false
  if (!paper) return
  try {
    const doc = editor.project
    const layer = doc.layers[0]
    // A single layer may contain both pixels and editable paths.
    const rgba =
      doc.layers.length === 1 &&
      layer.visible &&
      !layer.clip &&
      layer.opacity === 1 &&
      !layer.shapes?.length &&
      layer.pixels
        ? layer.pixels
        : compose(doc, false)
    paper.render(doc.width, doc.height, rgba, editor.selection)
    if (refreshMini || performance.now() - lastMini > 180) {
      refreshMini = false
      lastMini = performance.now()
      const mini = thumbnail(rgba, doc.width, doc.height)
      send({ v: 1, type: 'mini', ...mini }, [mini.pixels.buffer])
    }
  } catch {
    send({ v: 1, type: 'error', code: 'gpu' })
  }
}
function dirty(mini: boolean) {
  refreshMini ||= mini
  if (!pending) {
    pending = true
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(draw)
    else setTimeout(draw, 8)
  }
}
function start(canvas: OffscreenCanvas, name: string) {
  editor = new Editor(send, dirty, name)
  function setup() {
    try {
      paper = new Paper(canvas)
      send({ v: 1, type: 'ready', ok: true })
      dirty(true)
    } catch {
      send({ v: 1, type: 'ready', ok: false })
    }
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    paper = undefined
    send({ v: 1, type: 'ready', ok: false })
  })
  canvas.addEventListener('webglcontextrestored', setup)
  setup()
  editor.state()
}
let queue = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Request>) => {
  queue = queue
    .then(async () => {
      if (data.v !== 1) throw Error('protocol')
      if (data.type === 'init') start(data.canvas, data.name)
      else await editor.run(data.command)
    })
    .catch((error: unknown) => {
      editor?.abort()
      editor?.state()
      send({ v: 1, type: 'error', code: error instanceof Error ? error.message : 'failed' })
    })
}
