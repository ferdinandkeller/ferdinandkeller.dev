// WebGPU backend for the dithered header (preferred when available).

import shaderSource from "./dither.wgsl?raw"
import type { Backend, Frame, Layout, Scene } from "./shared"

// Float32 offsets in the uniform buffer, matching `struct Uniforms` in dither.wgsl
const RES = 0
const FOCUS = 2
const ANCHOR = 4
const TEX_SIZE = 6
const INK = 8
const BG_LUM = 11
const TIME = 12
const CELL_CSS = 13
const IMG_ASPECT = 14
const SIDE = 15
const REVEAL = 16
const UNIFORM_FLOATS = 20 // 80 bytes, a multiple of 16

/** Resolves to null when WebGPU isn't available; throws if setup fails half-way. */
export async function createWebGPUBackend(
  canvas: HTMLCanvasElement,
  scene: Scene
): Promise<Backend | null> {
  if (!navigator.gpu) return null
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "low-power" })
  if (!adapter) return null
  const device = await adapter.requestDevice()
  device.lost.then((info) => {
    if (info.reason !== "destroyed") console.warn("WebGPU device lost:", info.message)
  })

  const context = canvas.getContext("webgpu")
  if (!context) {
    device.destroy()
    return null
  }
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: "premultiplied" })

  device.pushErrorScope("validation")
  const module = device.createShaderModule({ code: shaderSource })
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-list" }
  })
  const pipelineError = await device.popErrorScope()
  if (pipelineError) {
    device.destroy()
    throw new Error(`dither.wgsl: ${pipelineError.message}`)
  }

  // Photo texture with a full mip chain. WebGPU has no generateMipmap(), so the
  // levels are built by repeatedly halving the image on a 2D canvas.
  const { photo } = scene
  const width = photo.naturalWidth
  const height = photo.naturalHeight
  const mipLevelCount = Math.floor(Math.log2(Math.max(width, height))) + 1
  const texture = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    mipLevelCount,
    usage:
      GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
  })
  let level: ImageBitmap | HTMLCanvasElement = await createImageBitmap(photo)
  for (let i = 0; i < mipLevelCount; i++) {
    const w = Math.max(1, width >> i)
    const h = Math.max(1, height >> i)
    if (i > 0) {
      const next = document.createElement("canvas")
      next.width = w
      next.height = h
      const ctx = next.getContext("2d")!
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = "high"
      ctx.drawImage(level, 0, 0, w, h)
      level = next
    }
    device.queue.copyExternalImageToTexture({ source: level }, { texture, mipLevel: i }, [w, h])
  }

  const sampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    // past its edges the photo's border is stretched (and blurred in the shader)
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge"
  })

  const uniforms = new Float32Array(UNIFORM_FLOATS)
  uniforms[FOCUS] = scene.focus.x
  uniforms[FOCUS + 1] = scene.focus.y
  uniforms[TEX_SIZE] = width
  uniforms[TEX_SIZE + 1] = height
  uniforms[IMG_ASPECT] = scene.aspect
  const uniformBuffer = device.createBuffer({
    size: uniforms.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  })

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: texture.createView() },
      { binding: 2, resource: sampler }
    ]
  })

  let sized = false

  return {
    kind: "webgpu",

    resize(layout: Layout) {
      if (canvas.width !== layout.cols) canvas.width = layout.cols
      if (canvas.height !== layout.rows) canvas.height = layout.rows
      uniforms[RES] = layout.cols
      uniforms[RES + 1] = layout.rows
      uniforms[ANCHOR] = layout.anchor.x
      uniforms[ANCHOR + 1] = layout.anchor.y
      uniforms[CELL_CSS] = layout.cellCss
      uniforms[SIDE] = layout.side ? 1 : 0
      sized = true
    },

    draw(frame: Frame) {
      if (!sized) return
      uniforms.set(frame.ink, INK)
      uniforms[BG_LUM] = frame.bgLum
      uniforms[TIME] = frame.time
      uniforms[REVEAL] = frame.reveal
      device.queue.writeBuffer(uniformBuffer, 0, uniforms)

      const encoder = device.createCommandEncoder()
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            clearValue: [0, 0, 0, 0],
            loadOp: "clear",
            storeOp: "store"
          }
        ]
      })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bindGroup)
      pass.draw(3)
      pass.end()
      device.queue.submit([encoder.finish()])
    },

    destroy() {
      context.unconfigure()
      texture.destroy()
      uniformBuffer.destroy()
      device.destroy()
    }
  }
}
