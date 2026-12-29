import { checkLimits, editList, find, list, type Snapshot } from './document'

// Layers are stored bottom to top. A drop is relative to the target's siblings,
// so moving a folder also moves its whole subtree, even between different parents.
export function reorder(s: Snapshot, id: string, target: string, above: boolean): Snapshot {
  const { layers } = s.doc
  const source = find(layers, id)
  if (!source || id === target || (source.children && find(source.children, target))) return s
  const rows = list(layers)
  const from = rows.find((row) => row.id === id)!
  const to = rows.find((row) => row.id === target)
  if (!to || (from.parent === to.parent && from.index === to.index + (above ? 1 : -1))) return s

  const remaining = editList(layers, id, (items, i) => items.splice(i, 1))
  const ordered = editList(remaining, target, (items, i) =>
    items.splice(i + Number(above), 0, source),
  )
  const doc = { ...s.doc, layers: ordered }
  checkLimits(doc)
  return { doc, active: id }
}
