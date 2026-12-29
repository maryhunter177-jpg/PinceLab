import type { SurfaceSize } from '../protocol'
import { inkFragment, inkVertex } from '../shaders/ink'
import { SEGMENT_STRIDE, type Batch } from './journal'

type GL = WebGL2RenderingContext

function inkProgram(gl: GL): WebGLProgram {
  const program = gl.createProgram()
  if (!program) throw new Error('program')
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, inkVertex],
    [gl.FRAGMENT_SHADER, inkFragment],
  ] as const) {
    const shader = gl.createShader(kind)
    if (!shader) throw new Error('shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program))
    throw new Error('shader')
  }
  return program
}

/** Retain the test pad on a renderbuffer and present only affected pixels. */
export class InkSurface {
  private readonly gl: GL
  private readonly target: WebGLFramebuffer
  private readonly storage: WebGLRenderbuffer
  private readonly surface: WebGLUniformLocation
  private scale = 1
  private floatTarget: boolean

  constructor(canvas: OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      depth: false,
      stencil: false,
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
    })
    if (!gl) throw new Error('webgl2')
    this.gl = gl
    this.floatTarget = !!gl.getExtension('EXT_color_buffer_float')
    const program = inkProgram(gl)
    gl.useProgram(program)
    const surface = gl.getUniformLocation(program, 'surface')
    if (!surface) throw new Error('shader')
    this.surface = surface
    gl.enable(gl.BLEND)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    for (const location of [1, 2]) {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, SEGMENT_STRIDE * 4, (location - 1) * 12)
      gl.vertexAttribDivisor(location, 1)
    }
    this.target = gl.createFramebuffer()
    this.storage = gl.createRenderbuffer()
  }

  resize({ width, height, dpr }: SurfaceSize): boolean {
    const gl = this.gl
    const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number
    this.scale = Math.min(dpr, limit / Math.max(width, height, 1))
    gl.canvas.width = Math.max(1, Math.round(width * this.scale))
    gl.canvas.height = Math.max(1, Math.round(height * this.scale))
    const w = gl.drawingBufferWidth
    const h = gl.drawingBufferHeight
    gl.viewport(0, 0, w, h)
    gl.uniform3f(this.surface, w, h, this.scale)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.storage)
    const allocate = (format: number) => {
      gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h)
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.RENDERBUFFER,
        this.storage,
      )
      return (
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE &&
        gl.getRenderbufferParameter(gl.RENDERBUFFER, gl.RENDERBUFFER_WIDTH) === w &&
        gl.getRenderbufferParameter(gl.RENDERBUFFER, gl.RENDERBUFFER_HEIGHT) === h
      )
    }
    this.floatTarget = this.floatTarget && allocate(gl.RGBA16F)
    if (!this.floatTarget && !allocate(gl.RGBA8)) throw new Error('framebuffer')
    return this.floatTarget
  }

  private draw({ segments, eraser }: Batch): void {
    const gl = this.gl
    gl.blendFunc(eraser ? gl.ZERO : gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bufferData(gl.ARRAY_BUFFER, segments, gl.STREAM_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, segments.length / SEGMENT_STRIDE)
  }

  private present(left: number, top: number, right: number, bottom: number): void {
    const gl = this.gl
    const y0 = gl.drawingBufferHeight - bottom
    const y1 = gl.drawingBufferHeight - top
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    gl.blitFramebuffer(left, y0, right, y1, left, y0, right, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.target)
    gl.flush()
  }

  replay(batches: Iterable<Batch>): void {
    const gl = this.gl
    gl.clear(gl.COLOR_BUFFER_BIT)
    for (const batch of batches) this.draw(batch)
    this.present(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
  }

  append(batch: Batch): void {
    const data = batch.segments
    if (!data.length) return
    let left = this.gl.drawingBufferWidth
    let top = this.gl.drawingBufferHeight
    let right = 0
    let bottom = 0
    for (let i = 0; i < data.length; i += 3) {
      const x = data[i]! * this.scale
      const y = data[i + 1]! * this.scale
      const r = data[i + 2]! * this.scale + 1
      left = Math.min(left, Math.floor(x - r))
      top = Math.min(top, Math.floor(y - r))
      right = Math.max(right, Math.ceil(x + r))
      bottom = Math.max(bottom, Math.ceil(y + r))
    }
    left = Math.max(0, left)
    top = Math.max(0, top)
    right = Math.min(this.gl.drawingBufferWidth, right)
    bottom = Math.min(this.gl.drawingBufferHeight, bottom)
    if (left >= right || top >= bottom) return
    this.draw(batch)
    this.present(left, top, right, bottom)
  }
}
