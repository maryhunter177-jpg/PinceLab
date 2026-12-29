import type { Layer, Point, Project, Shape } from '../../core/model'
import { flatten, outline } from './geometry'

function xy(p: Point) {
  return p.x + ' ' + p.y
}

export function shapePath({ nodes, closed }: Shape): string {
  if (!nodes.length) return ''
  const commands = ['M' + xy(nodes[0])]
  for (let i = 1; i < nodes.length + Number(closed); i++) {
    const a = nodes[i - 1]
    const b = nodes[i % nodes.length]
    if (a.out || b.in) {
      commands.push('C' + xy(a.out ?? a) + ' ' + xy(b.in ?? b) + ' ' + xy(b))
    } else if (i < nodes.length) commands.push('L' + xy(b))
  }
  if (nodes.length === 1 && !closed) commands.push('L' + xy(nodes[0]))
  if (closed) commands.push('Z')
  return commands.join(' ')
}

function color(value: string | null): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : 'none'
}

function vector(shape: Shape): string {
  const path = shapePath(shape)
  if (!path) return ''
  const fill = color(shape.fill)
  const stroke = color(shape.stroke)
  if (stroke === 'none' || shape.width <= 0) {
    return fill === 'none' ? '' : `<path d="${path}" fill="${fill}"/>`
  }
  if (shape.nodes.some((node) => node.pressure !== undefined && node.pressure !== 1)) {
    const body = fill === 'none' ? '' : `<path d="${path}" fill="${fill}"/>`
    const contours = Array.from(
      outline(flatten(shape), shape.width),
      (points) => 'M' + points.map(xy).join('L') + 'Z',
    )
    return body + (contours.length ? `<path d="${contours.join('')}" fill="${stroke}"/>` : '')
  }
  return `<path d="${path}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.width}" stroke-linejoin="round" stroke-linecap="round"/>`
}

function text(name: string) {
  return name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/** Vector-only export. Do not expose clipped content if its base was omitted. */
export function svg(project: Project): string {
  const { width, height, white } = project
  const masks = new Map<string, string>()
  let serial = 0
  function layers(items: Layer[]): string {
    const parts: string[] = []
    let base: string | undefined
    for (const layer of items) {
      if (!layer.clip) base = undefined
      if (!layer.visible || layer.opacity <= 0 || layer.type === 'raster') continue
      if (layer.clip && !base) continue
      const children =
        layer.type === 'group'
          ? layers(layer.children ?? [])
          : (layer.shapes ?? []).map(vector).join('')
      if (!children) continue
      const id = 'layer' + serial++
      let mask = ''
      if (base && layer.clip) {
        masks.set(
          base,
          `<mask id="mask-${base}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" style="mask-type:alpha"><use xlink:href="#${base}"/></mask>`,
        )
        mask = ` mask="url(#mask-${base})"`
      } else base = id
      const style = `isolation:isolate;mix-blend-mode:${layer.blend}`
      parts.push(
        `<g id="${id}" opacity="${layer.opacity}" style="${style}"${mask}><title>${text(layer.name)}</title>${children}</g>`,
      )
    }
    return parts.join('')
  }
  const body = layers(project.layers)
  const paper = white ? '<rect width="100%" height="100%" fill="#ffffff"/>' : ''
  const defs = masks.size ? `<defs>${Array.from(masks.values()).join('')}</defs>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs}${paper}<g style="isolation:isolate">${body}</g></svg>`
}
