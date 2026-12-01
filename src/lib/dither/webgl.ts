// WebGL2 backend for the dithered header (fallback when WebGPU isn't available).

import fragmentSource from "./dither.frag.glsl?raw"
import type { Backend, Frame, Layout, Scene } from "./shared"

const vertexSource = /* glsl */ `#version 300 es
void main() {
  // fullscreen triangle from gl_VertexID, no buffers needed
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const UNIFORMS = [
  "u_photo",
  "u_res",
  "u_focus",
  "u_anchor",
  "u_texSize",
  "u_ink",
  "u_bgLum",
  "u_time",
  "u_cellCss",
  "u_imgAspect",
  "u_side",
  "u_reveal"
] as const

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "shader compile failed")
  }
  return shader
}

/** Returns null when WebGL2 isn't available. */
export function createWebGLBackend(canvas: HTMLCanvasElement, scene: Scene): Backend | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power"
  })
  if (!gl) return null

  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? "program link failed")
  }
  gl.useProgram(program)
  const u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation | null
  >

  // raw values: no colour management, no premultiplication
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  const texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  // mipmaps: the shader samples the level matching the dot size
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  // past its edges the photo's border is stretched (and blurred in the shader)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene.photo)
  gl.generateMipmap(gl.TEXTURE_2D)

  gl.uniform1i(u.u_photo, 0)
  gl.uniform2f(u.u_focus, scene.focus.x, scene.focus.y)
  gl.uniform2f(u.u_texSize, scene.photo.naturalWidth, scene.photo.naturalHeight)
  gl.uniform1f(u.u_imgAspect, scene.aspect)

  let sized = false

  return {
    kind: "webgl",

    resize(layout: Layout) {
      // assigning a canvas size wipes it, even when the value doesn't change
      if (canvas.width !== layout.cols) canvas.width = layout.cols
      if (canvas.height !== layout.rows) canvas.height = layout.rows
      gl.viewport(0, 0, layout.cols, layout.rows)
      gl.uniform2f(u.u_res, layout.cols, layout.rows)
      gl.uniform2f(u.u_anchor, layout.anchor.x, layout.anchor.y)
      gl.uniform1f(u.u_cellCss, layout.cellCss)
      gl.uniform1f(u.u_side, layout.side ? 1 : 0)
      sized = true
    },

    draw(frame: Frame) {
      if (!sized) return
      gl.uniform3f(u.u_ink, ...frame.ink)
      gl.uniform1f(u.u_bgLum, frame.bgLum)
      gl.uniform1f(u.u_time, frame.time)
      gl.uniform1f(u.u_reveal, frame.reveal)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },

    destroy() {
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
    }
  }
}
