import type { Layer, LayerInfo, Shape, Settings, Point } from './model'
export type Style = Pick<Shape, 'fill' | 'stroke' | 'width'>
export interface ImageSource {
  width: number
  height: number
  pixels: Uint8ClampedArray
  name: string
}
export interface Placement {
  x: number
  y: number
  width: number
  height: number
  opacity: number
  trace: boolean
}
export type Command =
  | { op: 'new'; width: number; height: number; white: boolean; name: string }
  | { op: 'open'; text: string }
  | { op: 'openImage'; image: ImageSource }
  | { op: 'openPsd'; bytes: Uint8Array; label: string; name: string }
  | { op: 'place'; image: ImageSource; placement: Placement; drawName: string }
  | {
      op: 'save'
      kind: 'pincelab' | 'png' | 'jpg' | 'svg' | 'webp' | 'bmp' | 'tiff'
      transparent: boolean
    }
  | { op: 'saved'; revision: number }
  | {
      op:
        | 'undo'
        | 'redo'
        | 'deselect'
        | 'deletePixels'
        | 'finish'
        | 'cancel'
        | 'paper'
        | 'deleteShape'
    }
  | { op: 'jump'; index: number }
  | { op: 'active'; id: string }
  | { op: 'reorder'; id: string; target: string; above: boolean }
  | {
      op: 'prop'
      id: string
      patch: Partial<
        Pick<Layer, 'name' | 'visible' | 'locked' | 'clip' | 'alphaLock' | 'opacity' | 'blend'>
      >
      merge?: boolean
    }
  | {
      op: 'layer'
      action: 'raster' | 'vector' | 'group' | 'copy' | 'remove' | 'up' | 'down' | 'out' | 'inside'
      name: string
    }
  | {
      op: 'canvas'
      mode: 'resize' | 'canvas' | 'cw' | 'ccw' | 'flipX' | 'flipY'
      width: number
      height: number
    }
  | { op: 'transform'; sx: number; sy: number; angle: number; dx: number; dy: number }
  | { op: 'style'; style: Style; merge?: boolean }
  | {
      op: 'gesture'
      phase: 'start' | 'move' | 'end' | 'cancel'
      points: ArrayBuffer
      settings: Settings
    }
export type StudioState = {
  width: number
  height: number
  white: boolean
  layers: LayerInfo[]
  active: string
  dirty: boolean
  revision: number
  history: string[]
  index: number
  selection: boolean
  shape: Shape | null
  building: boolean
}
export type Request =
  | { v: 1; type: 'init'; canvas: OffscreenCanvas; name: string }
  | { v: 1; type: 'command'; command: Command }
export type Reply = { v: 1 } & (
  | { type: 'navigate'; ctrl: boolean; at: { x: number; y: number } }
  | { type: 'state'; state: StudioState }
  | { type: 'mini'; pixels: Uint8ClampedArray; w: number; h: number }
  | { type: 'overlay'; shape: Shape | null; points: Point[] }
  | { type: 'ready'; ok: boolean }
  | { type: 'color'; color: string }
  | { type: 'error'; code: string }
  | { type: 'loaded'; psd?: 'merged' | 'clipped' }
  | { type: 'placed'; trace: boolean }
  | { type: 'file'; kind: string; bytes: Uint8Array; revision: number }
)
