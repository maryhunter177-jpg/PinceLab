const vertex = `#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,1.-p.y);
 gl_Position=vec4(2.*p-1.,0.,1.);
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D image;
uniform sampler2D mask;
uniform bool selected;
out vec4 color;
void main(){
 color=texture(image,uv);
 if(selected){
  ivec2 size=textureSize(mask,0), p=ivec2(uv*vec2(size));
  if(texelFetch(mask,p,0).r>.0 && (p.x==0||p.y==0||p.x==size.x-1||p.y==size.y-1||
    texelFetch(mask,p+ivec2(-1,0),0).r==0.||texelFetch(mask,p+ivec2(1,0),0).r==0.||
    texelFetch(mask,p+ivec2(0,-1),0).r==0.||texelFetch(mask,p+ivec2(0,1),0).r==0.)){
   color=vec4(vec3(float(((p.x+p.y)/5)%2)),1.);
  }
 }
}`
export class Paper {
  private gl: WebGL2RenderingContext
  private program: WebGLProgram
  private w = 0
  private h = 0
  private last: Uint8Array | null = null
  constructor(private canvas: OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      depth: false,
    })
    if (!gl) throw Error('gpu')
    this.gl = gl
    const prog = gl.createProgram()!
    this.program = prog
    for (const [kind, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('gpu')
      gl.attachShader(prog, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error('gpu')
    gl.useProgram(prog)
    for (const unit of [0, 1]) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.uniform1i(gl.getUniformLocation(prog, unit ? 'mask' : 'image'), unit)
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  }
  render(w: number, h: number, rgba: Uint8ClampedArray, mask: Uint8Array | null) {
    const gl = this.gl
    const resize = this.w !== w || this.h !== h
    if (resize) {
      this.canvas.width = this.w = w
      this.canvas.height = this.h = h
      gl.viewport(0, 0, w, h)
    }
    gl.activeTexture(gl.TEXTURE0)
    const bytes = new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)
    if (resize) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    if (resize || mask !== this.last) {
      gl.activeTexture(gl.TEXTURE1)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        mask ? w : 1,
        mask ? h : 1,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        mask,
      )
      gl.uniform1i(gl.getUniformLocation(this.program, 'selected'), mask ? 1 : 0)
      this.last = mask
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
export function thumbnail(src: Uint8ClampedArray, width: number, height: number) {
  const scale = Math.min(1, 320 / width, 240 / height)
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale))
  const pixels = new Uint8ClampedArray(w * h * 4)
  const input = new Uint32Array(src.buffer, src.byteOffset, width * height),
    output = new Uint32Array(pixels.buffer)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      output[y * w + x] =
        input[Math.floor(((y + 0.5) * height) / h) * width + Math.floor(((x + 0.5) * width) / w)]
  return { pixels, w, h }
}
