export interface Point {
  x: number
  y: number
  pressure?: number
}
export interface PathNode extends Point {
  in?: Point
  out?: Point
  /** Interior width samples on the outgoing segment, independent of its editable anchors. */
  pressureStops?: { t: number; pressure: number }[]
}
export interface Shape {
  id: string
  nodes: PathNode[]
  closed: boolean
  stroke: string | null
  fill: string | null
  width: number
}
export type Blend = 'normal' | 'multiply' | 'screen' | 'overlay' | 'lighten' | 'darken'
export interface Layer {
  id: string
  name: string
  type: 'raster' | 'vector' | 'group'
  pixels?: Uint8ClampedArray
  shapes?: Shape[]
  children?: Layer[]
  visible: boolean
  locked: boolean
  clip: boolean
  alphaLock: boolean
  opacity: number
  blend: Blend
}
export interface Project {
  width: number
  height: number
  white: boolean
  layers: Layer[]
}
export const paintTools = [
  'pencil',
  'ink',
  'brush',
  'airbrush',
  'watercolor',
  'marker',
  'eraser',
] as const
export type PaintTool = (typeof paintTools)[number]
export interface Brush {
  size: number
  opacity: number
  hardness: number
  mix: number
  stabilizer: number
  pressureSize: boolean
  pressureOpacity: boolean
}
export const vectorTools = ['bezier', 'line', 'rectangle', 'ellipse', 'nodes'] as const
export type Tool =
  | PaintTool
  | (typeof vectorTools)[number]
  | 'bucket'
  | 'picker'
  | 'select'
  | 'lasso'
  | 'wand'
  | 'move'
export type Settings = {
  tool: Tool
  brush: Brush
  color: string
  secondary: string
  fill: boolean
  stroke: boolean
  weight: number
  vectorPressure: boolean
  tolerance: number
  scale: number
  straight: boolean
  ctrl?: boolean
  secondaryAt?: { x: number; y: number }
}
export type LayerInfo = Omit<Layer, 'children' | 'shapes' | 'pixels'> & {
  hasPixels?: boolean
  hasShapes?: boolean
  depth: number
  parent: string | null
  index: number
  count: number
}
export const maxSide = 8192
export const maxBytes = 384 * 1024 * 1024
export function validSize(w: number, h: number) {
  return (
    Number.isInteger(w) && Number.isInteger(h) && w >= 1 && h >= 1 && w <= maxSide && h <= maxSide
  )
}
