import { describe, expect, it } from 'vitest'
import { createLayer, fresh, History } from '../../src/core/document'

describe('histórico de revisões', () => {
  it('agrupa controles contínuos, preservando a revisão salva e o alvo ativo', () => {
    const history = new History()
    const doc = fresh(3, 2, false, 'Papel')
    const top = createLayer('raster', 'Tinta', 3, 2)
    doc.layers.push(top)
    history.reset(doc)
    const change = (opacity: number, active = top.id) => {
      const layers = history.current.doc.layers.map((l) =>
        l.id === active ? { ...l, opacity } : l,
      )
      history.commit({ doc: { ...doc, layers }, active }, 'opacity', true)
    }
    change(0.9)
    change(0.7)
    expect(history.index).toBe(1)
    expect(history.current.doc.layers[1].opacity).toBe(0.7)
    history.markSaved(history.current.revision)
    change(0.5)
    change(0.4)
    expect(history.index).toBe(2)
    change(0.1, doc.layers[0].id)
    expect(history.index).toBe(3)
    history.go(1)
    expect(history.current.revision).toBe(history.saved)
    expect(history.current.doc.layers[1].opacity).toBe(0.7)
    expect(history.current.doc.layers[0].opacity).toBe(1)
  })

  it('não colapsa o primeiro ajuste de um novo ramo e rejeita revisões de outros documentos', () => {
    const history = new History()
    const doc = fresh(3, 2, true, 'Papel')
    const active = doc.layers[0].id
    history.reset(doc)
    const first = history.current.revision
    history.commit({ doc, active }, 'opacity')
    const previous = history.current.revision
    history.commit({ doc, active }, 'paper')
    history.go(1)
    history.commit({ doc, active }, 'opacity', true)
    expect(history.entries[1].revision).toBe(previous)
    expect(history.index).toBe(2)
    history.reset(doc)
    history.markSaved(first)
    history.markSaved(history.serial + 1)
    history.go(NaN)
    expect(history.saved).toBe(history.current.revision)
  })

  it('descarta apenas o ramo desfeito, sem reutilizar o número de uma revisão', () => {
    const history = new History()
    const doc = fresh(4, 4, true, 'Camada')
    const active = doc.layers[0].id
    history.reset(doc)
    history.commit({ doc: { ...doc, white: false }, active }, 'paper')
    const discarded = history.current.revision
    history.go(-10)
    expect(history.current.doc.white).toBe(true)
    history.setActive('missing')
    expect(history.current.active).toBe(active)
    history.commit({ doc, active }, 'copy')
    history.go(20)
    expect(history.current.label).toBe('copy')
    expect(history.current.revision).toBeGreaterThan(discarded)
    expect(history.entries).toHaveLength(2)
    const latest = history.current.revision
    history.reset(doc, 'open')
    expect(history.current.revision).toBeGreaterThan(latest)
    expect(history.current.revision).toBe(history.saved)
  })

  it('limita a 200 passos e recusa uma operação inválida sem perder o refazer', () => {
    const history = new History()
    const doc = fresh(3, 2, true, 'Camada')
    const active = doc.layers[0].id
    history.reset(doc)
    for (let i = 1; i <= 215; i++) history.commit({ doc, active }, String(i))
    expect(history.entries).toHaveLength(201)
    history.go(0)
    expect(history.current.label).toBe('15')
    expect(() => history.commit({ doc: { ...doc, width: 8193 }, active }, 'resize')).toThrow(
      'limit',
    )
    expect(history.index).toBe(0)
    history.go(200)
    expect(history.current.label).toBe('215')
    expect(history.current.doc.layers[0].pixels).toBe(doc.layers[0].pixels)
  })
})
