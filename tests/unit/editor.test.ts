import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Command, Reply } from '../../src/core/actions'
import { find, list } from '../../src/core/document'
import type { Point, Settings, Tool } from '../../src/core/model'
import { Editor } from '../../src/engine/worker/editor'
import { compose } from '../../src/engine/compositor'

const defaults: Settings = {
  tool: 'pencil',
  color: '#e74b21',
  secondary: '#157ff5',
  fill: true,
  stroke: true,
  weight: 2,
  vectorPressure: true,
  tolerance: 0,
  scale: 1,
  straight: false,
  brush: {
    size: 1,
    opacity: 1,
    hardness: 1,
    mix: 0.4,
    stabilizer: 0,
    pressureSize: false,
    pressureOpacity: true,
  },
}
const red = [231, 75, 33, 255]
const blank = [0, 0, 0, 0]
const a = { x: 2.5, y: 3.5 }
const b = { x: 19.5, y: 3.5 }
const project: Command = { op: 'new', width: 24, height: 16, white: false, name: 'Papel' }

async function setup() {
  const messages: Reply[] = []
  const editor = new Editor(
    (reply) => messages.push(reply),
    () => {},
    'Camada',
  )
  const run = (command: Command) => editor.run(command)
  await run(project)
  const reply = <T extends Reply['type']>(type: T) =>
    messages.findLast((r) => r.type === type) as Extract<Reply, { type: T }>
  const pixel = (x: number, y: number) => {
    const layer = find(editor.project.layers, editor.current.active)!
    const offset = (y * editor.project.width + x) * 4
    return [...layer.pixels!.subarray(offset, offset + 4)]
  }
  const layer = (action: Extract<Command, { op: 'layer' }>['action'], name = 'Tinta') =>
    run({ op: 'layer', action, name })
  const gesture = (
    tool: Tool,
    phase: Extract<Command, { op: 'gesture' }>['phase'],
    points: Point[],
    settings: Partial<Settings> = {},
  ) =>
    run({
      op: 'gesture',
      phase,
      settings: { ...defaults, ...settings, tool },
      points: new Float64Array(points.flatMap((p) => [p.x, p.y, p.pressure ?? 1, 0, 0, 0, 0, 0]))
        .buffer,
    })
  const draw = async (tool: Tool, first: Point, last = first, settings: Partial<Settings> = {}) => {
    await gesture(tool, 'start', [first], settings)
    await gesture(tool, 'end', [last], settings)
  }
  return { editor, run, reply, pixel, layer, gesture, draw }
}

describe('comandos do estúdio', () => {
  it('grava a pressão ao longo da reta, preserva o pico e ignora a soltura da ponta', async () => {
    const { editor, gesture, run, reply, draw } = await setup()
    const options = { weight: 6, straight: true, scale: 4 }
    await gesture('line', 'start', [{ ...a, pressure: 0.2 }], options)
    await gesture(
      'line',
      'move',
      [
        { x: 11, y: 3.5, pressure: 1 },
        { ...b, pressure: 0.25 },
      ],
      options,
    )
    await gesture('line', 'end', [{ x: 20.5, y: 3.7, pressure: 0 }], options)
    const line = editor.activeShape!
    expect(line.nodes.map((n) => n.pressure ?? 1)).toEqual([0.2, 0.25])
    expect(line.nodes[0].pressureStops).toEqual([{ t: 8.5 / Math.hypot(18, 0.2), pressure: 1 }])
    expect(line.nodes.every((n) => n.y === a.y)).toBe(true)
    const pixels = compose(editor.project)
    expect(pixels[(5 * 24 + 11) * 4 + 3]).toBe(255)
    expect(pixels[(5 * 24 + 2) * 4 + 3]).toBe(0)
    await draw(
      'line',
      { x: 11, y: 3.5, pressure: 0.1 },
      { x: 11, y: 8, pressure: 0.3 },
      { scale: 4, ctrl: true },
    )
    expect(editor.activeShape!.nodes[1].in).toBeDefined()
    expect(editor.activeShape!.nodes.map((n) => n.pressure ?? 1)).toEqual([0.2, 1, 0.25])
    await run({ op: 'undo' })
    expect(editor.project.layers[0].shapes![0]).toEqual(line)
    await run({ op: 'redo' })
    await run({ op: 'canvas', mode: 'flipX', width: 24, height: 16 })
    const edited = editor.project.layers[0].shapes![0]
    expect(edited.nodes.map((n) => n.pressure ?? 1)).toEqual([0.2, 1, 0.25])
    await run({ op: 'save', kind: 'pincelab', transparent: true })
    await run({ op: 'open', text: new TextDecoder().decode(reply('file').bytes) })
    expect(editor.project.layers[0].shapes![0]).toEqual(edited)
    await run({ op: 'save', kind: 'svg', transparent: true })
    const svg = new TextDecoder().decode(reply('file').bytes)
    expect(svg).toContain('fill="#e74b21"')
    expect(svg).not.toContain('stroke-width=')
  })

  it('Bézier usa o pico de cada toque, inclusive sem movimento, e mantém a pressão ao fechar', async () => {
    const { editor, gesture, draw } = await setup()
    const options = { scale: 4, fill: false }
    await gesture('bezier', 'start', [{ ...a, pressure: 0 }], options)
    await gesture(
      'bezier',
      'move',
      [
        { ...a, pressure: 0.25 },
        { ...a, pressure: 0.1 },
      ],
      options,
    )
    await gesture('bezier', 'end', [{ ...a, pressure: 0 }], options)
    await gesture('bezier', 'start', [{ ...b, pressure: 0.2 }], options)
    await gesture(
      'bezier',
      'move',
      [
        { x: 20, y: 5, pressure: 0.9 },
        { x: 20, y: 6, pressure: 0.3 },
      ],
      options,
    )
    await gesture('bezier', 'end', [{ x: 20, y: 6, pressure: 0 }], options)
    await draw('bezier', { x: 10, y: 13, pressure: 0.4 }, undefined, options)
    await draw('bezier', { ...a, pressure: 1 }, undefined, options)
    const curve = editor.activeShape!
    expect(curve.closed).toBe(true)
    expect(curve.nodes.map((n) => n.pressure)).toEqual([0.25, 0.9, 0.4])
    expect(curve.nodes[1].out).toEqual({ x: 20, y: 6 })
    expect(curve.nodes[0].in).toBeUndefined()
  })

  it('a opção de pressão não altera formas nem traços com pressão desligada ou ausente', async () => {
    const { editor, draw, run, gesture } = await setup()
    for (const tool of ['line', 'bezier', 'ellipse', 'rectangle'] as const) {
      await run(project)
      await draw(
        tool,
        { ...a, pressure: 0.12 },
        { ...b, pressure: 0.87 },
        {
          vectorPressure: tool === 'ellipse' || tool === 'rectangle',
        },
      )
      expect(editor.activeShape!.nodes.every((n) => n.pressure === undefined)).toBe(true)
    }
    await run(project)
    await draw('line', { ...a, pressure: 0 }, { ...b, pressure: 0 })
    expect(editor.activeShape!.nodes).toEqual([a, b])
    await run(project)
    await gesture('line', 'start', [{ ...a, pressure: 0 }])
    await gesture('line', 'move', [{ x: 10, y: a.y, pressure: 0.35 }])
    await gesture('line', 'end', [{ ...b, pressure: 0 }])
    expect(editor.activeShape!.nodes.map((n) => n.pressure)).toEqual([0.35, 0.35])
  })

  it('pinta, modela e apaga trechos na primeira camada sem perder o restante do desenho', async () => {
    const { editor, draw, reply, run, pixel } = await setup()
    const id = editor.current.active
    await draw('pencil', { x: 4.5, y: 10.5 })
    const center = { x: 11.5, y: 3.5 }
    await draw('pencil', center)
    await draw('line', a, b, { color: '#00ff00' })
    const before = editor.project
    const rgba = (x: number) => [...compose(editor.project).slice((72 + x) * 4, (73 + x) * 4)]
    expect(rgba(11)).toEqual([0, 255, 0, 255])
    await draw('eraser', center, center, { brush: { ...defaults.brush, size: 5 } })
    expect(rgba(11)).toEqual(blank)
    expect(rgba(5)).toEqual([0, 255, 0, 255])
    expect(pixel(4, 10)).toEqual(red)
    expect(editor.current.active).toBe(id)
    expect(editor.project.layers).toHaveLength(1)
    expect(editor.project.layers[0].shapes).toHaveLength(2)
    const after = editor.current
    await draw('eraser', center)
    expect(editor.current).toBe(after)
    await run({ op: 'undo' })
    expect(editor.project).toBe(before)
    await run({ op: 'redo' })
    expect(editor.current).toBe(after)
    await run({ op: 'save', kind: 'pincelab', transparent: true })
    const text = new TextDecoder().decode(reply('file').bytes)
    expect(JSON.parse(text).version).toBe(2)
    await run({ op: 'open', text })
    expect(editor.project).toEqual(after.doc)
    await run({ op: 'canvas', mode: 'flipX', width: 24, height: 16 })
    expect(pixel(19, 10)).toEqual(red)
    expect(editor.project.layers[0].shapes![0].nodes[0].x).toBe(24 - a.x)
  })

  it('a borracha em uma camada vetorial antiga não cria pixels e o gesto pode ser cancelado', async () => {
    const { editor, layer, gesture, draw, run, pixel } = await setup()
    await layer('vector', 'Contorno')
    const id = editor.current.active
    await draw('line', a, b)
    const original = editor.current
    const mid = { x: 10.5, y: 3.5 }
    await gesture('eraser', 'start', [mid])
    expect(editor.project.layers[1].shapes).toHaveLength(2)
    await gesture('eraser', 'cancel', [])
    expect(editor.current).toBe(original)
    await draw('eraser', mid)
    expect(editor.project.layers[1].pixels).toBeUndefined()
    expect(editor.project.layers[1].shapes).toHaveLength(2)
    await draw('pencil', a)
    expect(pixel(2, 3)).toEqual(red)
    expect(editor.current.active).toBe(id)
    expect(editor.project.layers).toHaveLength(2)
    await layer('group')
    const group = editor.current
    await expect(draw('eraser', a)).rejects.toThrow('needLayer')
    await expect(draw('line', a, b)).rejects.toThrow('needLayer')
    expect(editor.current).toBe(group)
    await run({ op: 'active', id })
    await run({ op: 'prop', id, patch: { locked: true } })
    await expect(draw('eraser', a)).rejects.toThrow('locked')
    expect(pixel(2, 3)).toEqual(red)
  })

  it('insere uma curva no traço, edita a alça e preserva os pontos ao reabrir', async () => {
    const { draw, editor, run, reply } = await setup()
    const settings = { scale: 8 }
    await draw('line', a, b, settings)
    const original = editor.activeShape!
    const middle = { x: 11, y: a.y }
    const corner = { x: 11, y: 12 }
    await draw('line', middle, corner, { ...settings, ctrl: true, secondaryAt: middle })
    const edited = editor.activeShape!
    expect(edited.id).toBe(original.id)
    expect(original.nodes).toHaveLength(2)
    expect(edited.nodes).toHaveLength(3)
    expect(edited.nodes[1]).toMatchObject(corner)
    expect(edited.nodes[1].in!.x).toBeLessThan(11)
    expect(edited.nodes[1].out!.x).toBeGreaterThan(11)
    expect(editor.history.index).toBe(2)
    await run({ op: 'undo' })
    expect(editor.activeShape).toEqual(original)
    await run({ op: 'redo' })
    expect(editor.activeShape).toEqual(edited)
    const handle = { x: 15, y: 14 }
    await draw('line', edited.nodes[1].out!, handle, settings)
    expect(editor.activeShape!.nodes[1].out).toEqual(handle)
    const saved = structuredClone(editor.activeShape!)
    await run({ op: 'save', kind: 'pincelab', transparent: true })
    await run({ op: 'open', text: new TextDecoder().decode(reply('file').bytes) })
    expect(editor.project.layers[0].shapes).toEqual([saved])
    await run({ op: 'active', id: editor.project.layers[0].id })
    await draw('nodes', corner, middle, settings)
    expect(editor.activeShape!.nodes[1]).toMatchObject(middle)
    expect(editor.activeShape!.nodes).toHaveLength(3)
  })

  it('cancela a inserção sem alterar o histórico e protege a camada bloqueada', async () => {
    const { draw, editor, run, gesture } = await setup()
    const settings = { scale: 8 }
    await draw('line', a, b, settings)
    const old = editor.current
    const p = { x: 11, y: a.y }
    await gesture('line', 'start', [p], settings)
    expect(editor.project.layers[0].shapes![0].nodes).toHaveLength(3)
    await gesture('line', 'move', [{ x: 10, y: 9 }], settings)
    await gesture('line', 'cancel', [], settings)
    expect(editor.current).toBe(old)
    expect(editor.preview).toBeNull()
    await run({ op: 'prop', id: old.active, patch: { locked: true } })
    await expect(draw('line', p, p, settings)).rejects.toThrow('locked')
    expect(editor.activeShape!.nodes).toHaveLength(2)
  })

  it('recusa escala nula e propriedades inválidas sem destruir o documento', async () => {
    const { editor, run, draw, pixel } = await setup()
    await draw('pencil', a)
    const id = editor.current.active
    await expect(run({ op: 'transform', sx: 0, sy: 1, angle: 0, dx: 0, dy: 0 })).rejects.toThrow(
      'limit',
    )
    await expect(run({ op: 'prop', id, patch: { opacity: NaN } })).rejects.toThrow('limit')
    await expect(run({ op: 'prop', id, patch: { name: 'x'.repeat(1025) } })).rejects.toThrow(
      'limit',
    )
    expect(editor.history.index).toBe(1)
    expect(pixel(2, 3)).toEqual(red)
  })

  it('ignora a confirmação de gravação de um projeto anterior após criar ou abrir', async () => {
    const { editor, run, draw, reply } = await setup()
    await draw('pencil', a, b)
    await run({ op: 'save', kind: 'pincelab', transparent: true })
    const saved = reply('file')
    const text = new TextDecoder().decode(saved.bytes)
    for (const next of [project, { op: 'open', text } as const]) {
      await run(next)
      await run({ op: 'saved', revision: saved.revision })
      expect(reply('state').state.dirty).toBe(false)
      expect(editor.history.saved).toBe(editor.current.revision)
    }
  })

  it('não mistura ajustes de opacidade de camadas diferentes com a mesma camada ativa', async () => {
    const { editor, run, layer } = await setup()
    const bottom = editor.current.active
    await layer('raster')
    const top = editor.current.active
    for (const id of [bottom, top]) {
      await run({ op: 'prop', id, patch: { opacity: 0.5 }, merge: true })
    }
    await run({ op: 'undo' })
    expect(editor.project.layers.map((l) => l.opacity)).toEqual([0.5, 1])
    await run({ op: 'undo' })
    expect(editor.project.layers.map((l) => l.opacity)).toEqual([1, 1])
  })

  it('nunca apaga pixels ao tentar excluir uma forma vetorial sem seleção', async () => {
    const { editor, run, draw, pixel } = await setup()
    await draw('pencil', a)
    await run({ op: 'deleteShape' })
    expect(editor.history.index).toBe(1)
    expect(pixel(2, 3)).toEqual(red)
  })

  it('cancela uma Bézier em construção e preserva um caminho já finalizado', async () => {
    const { editor, run, draw } = await setup()
    await draw('bezier', a)
    await draw('bezier', b)
    await run({ op: 'cancel' })
    expect(editor.project.layers).toHaveLength(1)
    expect(editor.history.index).toBe(0)
    expect(editor.building).toBe(false)
    await draw('bezier', a)
    await draw('bezier', b)
    await run({ op: 'finish' })
    await run({ op: 'cancel' })
    expect(editor.project.layers[0].shapes).toHaveLength(1)
    await draw('bezier', a)
    await run({ op: 'paper' })
    await run({ op: 'cancel' })
    expect(editor.project.white).toBe(true)
    expect(editor.project.layers[0].shapes).toHaveLength(1)
  })

  it('escolhe o alvo mais próximo quando as alças estão dentro do raio do nó', async () => {
    const { editor, draw, run } = await setup()
    await draw('bezier', { x: 5, y: 6 }, { x: 8, y: 6 })
    await run({ op: 'finish' })
    await draw('nodes', { x: 5.25, y: 6 }, { x: 7.25, y: 7 })
    expect(editor.activeShape?.nodes[0]).toMatchObject({
      x: 7,
      y: 7,
      in: { x: 4, y: 7 },
      out: { x: 10, y: 7 },
    })
    await draw('nodes', { x: 10, y: 7 }, { x: 11, y: 8 })
    expect(editor.activeShape?.nodes[0]).toMatchObject({
      x: 7,
      y: 7,
      in: { x: 4, y: 7 },
      out: { x: 11, y: 8 },
    })
  })

  it('descarta a prévia quando o arraste vetorial retorna ao ponto de partida', async () => {
    const { editor, gesture } = await setup()
    await gesture('rectangle', 'start', [a])
    await gesture('rectangle', 'move', [b])
    expect(editor.preview).not.toBeNull()
    await gesture('rectangle', 'end', [a])
    expect(editor.preview).toBeNull()
    expect(editor.project.layers).toHaveLength(1)
    expect(editor.history.index).toBe(0)
  })

  it('separa a prévia do documento, aceita pressão inicial zero e mantém a pressão ao soltar', async () => {
    const { editor, gesture, pixel, run, reply } = await setup()
    const original = editor.current.doc.layers[0].pixels!
    await gesture('pencil', 'start', [{ ...a, pressure: 0 }])
    expect(pixel(2, 3)).toEqual(red)
    expect(original.some(Boolean)).toBe(false)
    await gesture('pencil', 'move', [
      { x: 10.5, y: 3.5, pressure: 0.5 },
      { x: 13.5, y: 3.5, pressure: 0.5 },
    ])
    await gesture('pencil', 'end', [{ ...b, pressure: 0 }])
    expect(pixel(19, 3)).toEqual([231, 75, 33, 128])
    expect(editor.history.index).toBe(1)
    expect(editor.preview).toBeNull()
    expect(reply('state').state.dirty).toBe(true)
    await run({ op: 'undo' })
    expect(pixel(2, 3)).toEqual(blank)
    expect(reply('state').state.dirty).toBe(false)
    await run({ op: 'redo' })
    expect(pixel(2, 3)).toEqual(red)
    expect(pixel(19, 3)[3]).toBe(128)
  })

  it('interrompe gestos sem registrar uma entrada parcial nem atingir o trabalho anterior', async () => {
    const { editor, gesture, draw, run, pixel } = await setup()
    await draw('pencil', a)
    await gesture('brush', 'start', [b])
    await run({ op: 'undo' })
    expect(editor.gesture).toBeUndefined()
    expect(editor.preview).toBeNull()
    expect(pixel(2, 3)).toEqual(red)
    expect(pixel(19, 3)).toEqual(blank)
    await gesture('eraser', 'start', [a])
    await gesture('eraser', 'cancel', [])
    await gesture('eraser', 'end', [b])
    expect(pixel(2, 3)).toEqual(red)
    expect(editor.history.index).toBe(1)
  })

  it('constrói grupos, reordena, insere, extrai e duplica camadas sem partilhar edições', async () => {
    const { editor, layer, run, draw, pixel } = await setup()
    const bottom = editor.current.active
    await draw('pencil', a)
    await layer('group', 'Pasta')
    const group = editor.current.active
    await run({ op: 'active', id: bottom })
    await layer('raster', 'Luz')
    const light = editor.current.active
    const order = () => list(editor.project.layers).map((item) => item.id)
    expect(order()).toEqual([bottom, light, group])
    await layer('down')
    expect(order()).toEqual([light, bottom, group])
    await layer('up')
    await layer('out')
    expect(order()).toEqual([bottom, group, light])
    await layer('inside')
    expect(list(editor.project.layers).find((l) => l.id === light)?.parent).toBe(group)
    await run({ op: 'active', id: bottom })
    await layer('copy', 'Cópia')
    expect(pixel(2, 3)).toEqual(red)
    await draw('eraser', a)
    expect(pixel(2, 3)).toEqual(blank)
    await layer('remove')
    await run({ op: 'active', id: bottom })
    expect(pixel(2, 3)).toEqual(red)
    await run({ op: 'prop', id: group, patch: { locked: true } })
    await expect(draw('pencil', b)).rejects.toThrow('locked')
    await run({ op: 'prop', id: group, patch: { locked: false, visible: false } })
    await expect(draw('pencil', b)).rejects.toThrow('locked')
    expect(pixel(19, 3)).toEqual(blank)
    await run({ op: 'active', id: group })
    await expect(layer('remove')).rejects.toThrow('last')
  })

  it('agrupa alterações de opacidade e permite saltar, desfazer e criar outro ramo', async () => {
    const { editor, run, reply } = await setup()
    const id = editor.current.active
    for (const opacity of [0.1, 0.25, 0.5]) {
      await run({ op: 'prop', id, patch: { opacity }, merge: true })
    }
    expect(editor.history.index).toBe(1)
    await run({ op: 'paper' })
    expect(editor.project.white).toBe(true)
    await run({ op: 'jump', index: 0 })
    expect(reply('state').state.layers[0].opacity).toBe(1)
    await run({ op: 'redo' })
    expect(editor.project.layers[0].opacity).toBe(0.5)
    await run({
      op: 'prop',
      id,
      patch: { name: 'Lápis', blend: 'multiply', alphaLock: true, clip: true },
    })
    await run({ op: 'redo' })
    expect(editor.project.white).toBe(false)
    expect(reply('state').state.layers[0]).toMatchObject({
      name: 'Lápis',
      blend: 'multiply',
      alphaLock: true,
      clip: true,
    })
  })

  it('move somente a região selecionada e restaura pixels no desfazer', async () => {
    const { editor, draw, pixel, run, reply } = await setup()
    await draw('pencil', a)
    await draw('pencil', b)
    await draw('select', { x: 1, y: 2 }, { x: 5, y: 6 })
    expect(reply('state').state.selection).toBe(true)
    await draw('move', a, { x: 6.5, y: 5.5 })
    expect(editor.selection).toBeNull()
    expect(pixel(2, 3)).toEqual(blank)
    expect(pixel(6, 5)).toEqual(red)
    expect(pixel(19, 3)).toEqual(red)
    await run({ op: 'undo' })
    expect(pixel(2, 3)).toEqual(red)
    expect(pixel(6, 5)).toEqual(blank)
    await run({ op: 'redo' })
    expect(pixel(6, 5)).toEqual(red)
    await draw('wand', b)
    await run({ op: 'deletePixels' })
    expect(pixel(19, 3)).toEqual(blank)
    expect(pixel(6, 5)).toEqual(red)
    await run({ op: 'deselect' })
    expect(editor.selection).toBeNull()
  })

  it('recorta o balde pelo laço e envia a cor composta ao conta-gotas', async () => {
    const { gesture, draw, pixel, reply } = await setup()
    await gesture('lasso', 'start', [{ x: 1, y: 1 }])
    await gesture('lasso', 'move', [
      { x: 8, y: 1 },
      { x: 8, y: 7 },
    ])
    await gesture('lasso', 'end', [{ x: 1, y: 7 }])
    await draw('bucket', a)
    expect(pixel(2, 3)).toEqual(red)
    expect(pixel(19, 3)).toEqual(blank)
    await draw('picker', a)
    expect(reply('color').color).toBe(defaults.color)
  })

  it('transforma camada e documento com dimensões não quadradas sem perder orientação', async () => {
    const { editor, draw, pixel, run } = await setup()
    await draw('pencil', a)
    await run({ op: 'transform', sx: -1, sy: 1, angle: 0, dx: -1, dy: 2 })
    expect(pixel(20, 5)).toEqual(red)
    await run({ op: 'canvas', mode: 'cw', width: 16, height: 24 })
    expect(pixel(10, 20)).toEqual(red)
    await run({ op: 'canvas', mode: 'ccw', width: 24, height: 16 })
    expect(pixel(20, 5)).toEqual(red)
    await run({ op: 'canvas', mode: 'resize', width: 48, height: 32 })
    expect(pixel(40, 10)).toEqual(red)
    expect(pixel(41, 11)).toEqual(red)
    await run({ op: 'canvas', mode: 'canvas', width: 52, height: 36 })
    expect(pixel(42, 12)).toEqual(red)
    await run({ op: 'jump', index: 1 })
    expect(editor.project.width).toBe(24)
    expect(pixel(2, 3)).toEqual(red)
  })

  it('salva e reabre pixels, vetores, propriedades e ordem através dos comandos reais', async () => {
    const { editor, run, layer, draw, reply } = await setup()
    await draw('pencil', a, b)
    await layer('group', 'Estudo nº 1')
    await layer('vector', 'Contorno')
    await draw('rectangle', a, { x: 14, y: 12 })
    await run({ op: 'style', style: { fill: '#d0ef98', stroke: '#733669', width: 0.7 } })
    await run({
      op: 'prop',
      id: editor.current.active,
      patch: { clip: true, blend: 'screen', opacity: 0.5 },
    })
    const before = structuredClone(editor.project)
    await run({ op: 'save', kind: 'pincelab', transparent: true })
    const file = reply('file')
    const text = new TextDecoder().decode(file.bytes)
    expect(file.kind).toBe('pincelab')
    expect(reply('state').state.dirty).toBe(true)
    await run({ op: 'paper' })
    await run({ op: 'saved', revision: file.revision })
    expect(reply('state').state.dirty).toBe(true)
    await run({ op: 'undo' })
    expect(reply('state').state.dirty).toBe(false)
    await run(project)
    await run({ op: 'open', text })
    expect(editor.project).toEqual(before)
    expect(editor.history.index).toBe(0)
    expect(reply('state').state.dirty).toBe(false)
    await expect(run({ op: 'open', text: text.slice(0, -3) })).rejects.toThrow('file')
    expect(editor.project).toEqual(before)
    await run({ op: 'save', kind: 'png', transparent: true })
    expect([...reply('file').bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    // A clipped object without its raster base would yield a blank file.
    await expect(run({ op: 'save', kind: 'svg', transparent: true })).rejects.toThrow('noVector')
    await run({ op: 'prop', id: editor.current.active, patch: { clip: false } })
    await run({ op: 'save', kind: 'svg', transparent: true })
    expect(new TextDecoder().decode(reply('file').bytes)).toContain('<path')
  })

  it('mantém as alças Bézier ao mover nós, editar estilo, excluir e desfazer', async () => {
    const { editor, draw, run } = await setup()
    const settings = { scale: 4 }
    await draw('bezier', { x: 4, y: 4 }, { x: 7, y: 4 }, settings)
    await draw('bezier', { x: 16, y: 4 }, { x: 16, y: 7 }, settings)
    await draw('bezier', { x: 16, y: 12 }, { x: 16, y: 12 }, settings)
    expect(editor.building).toBe(true)
    await draw('bezier', { x: 4, y: 4 }, { x: 4, y: 4 }, settings)
    expect(editor.building).toBe(false)
    expect(editor.activeShape?.closed).toBe(true)
    expect(editor.activeShape?.nodes).toHaveLength(3)
    await draw('nodes', { x: 4, y: 4 }, { x: 5, y: 6 }, settings)
    expect(editor.activeShape?.nodes[0]).toMatchObject({
      x: 5,
      y: 6,
      in: { x: 2, y: 6 },
      out: { x: 8, y: 6 },
    })
    await draw('nodes', { x: 8, y: 6 }, { x: 9, y: 8 }, settings)
    expect(editor.activeShape?.nodes[0].out).toEqual({ x: 9, y: 8 })
    await run({ op: 'style', style: { fill: null, width: 3, stroke: '#445566' } })
    const saved = structuredClone(editor.activeShape)
    await run({ op: 'deleteShape' })
    expect(editor.project.layers[0].shapes).toHaveLength(0)
    await run({ op: 'undo' })
    expect(editor.project.layers[0].shapes).toEqual([saved])
  })

  it('restaura o documento completo em sequências aleatórias de pincéis e comandos', async () => {
    const { editor, run, draw } = await setup()
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            kind: fc.constantFrom(
              'pencil',
              'ink',
              'eraser',
              'bucket',
              'rectangle',
              'paper',
              'flipX',
            ),
            x: fc.integer({ min: 0, max: 22 }),
            y: fc.integer({ min: 0, max: 14 }),
          }),
          { minLength: 2, maxLength: 16 },
        ),
        async (actions) => {
          await run(project)
          const initial = structuredClone(editor.project)
          for (const { kind, x, y } of actions) {
            if (kind === 'paper') await run({ op: 'paper' })
            else if (kind === 'flipX')
              await run({ op: 'canvas', mode: 'flipX', width: 24, height: 16 })
            else await draw(kind, { x, y }, { x: x + 1, y: y + 1 })
          }
          const final = structuredClone(editor.project)
          const steps = editor.history.index
          for (let i = 0; i < steps; i++) await run({ op: 'undo' })
          expect(editor.project).toEqual(initial)
          for (let i = 0; i < steps; i++) await run({ op: 'redo' })
          expect(editor.project).toEqual(final)
        },
      ),
      { numRuns: 30 },
    )
  })
})
