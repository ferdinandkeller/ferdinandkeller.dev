// Full-bleed dithered header photo — WebGPU version.
// Keep in sync with dither.frag.glsl (the WebGL2 fallback): same maths.
//
// One fragment per dither dot (the canvas is one pixel per dot and is scaled
// up with `image-rendering: pixelated`). The whole photo is fitted to the
// canvas height with the face pinned to `anchor`, and quantized to 1-bit with
// an 8×8 Bayer matrix; a slowly drifting offset on the threshold makes the dots
// shimmer. Dots that land on the page colour are transparent. Where the photo
// ends, its blurred edge keeps going and the dots thin out gradually.

struct Uniforms {
  res: vec2f,       // canvas size, in dots
  focus: vec2f,     // face position in the photo (uv)
  anchor: vec2f,    // where the face goes on the canvas (0..1)
  texSize: vec2f,   // photo size in texels (for mip level selection)
  ink: vec3f,       // dot colour (text colour of the page)
  bgLum: f32,       // 1 on a light page, 0 on a dark page
  time: f32,        // seconds
  cellCss: f32,     // CSS px per dot
  imgAspect: f32,   // photo width / height
  side: f32,        // 1: text on the left (wide), 0: text at the bottom (narrow)
  reveal: f32,      // 0..1 "developing" intro
  _pad0: f32,
  _pad1: f32,
  _pad2: f32,
}

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var photo: texture_2d<f32>;
@group(0) @binding(2) var photoSampler: sampler;

@vertex
fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  // fullscreen triangle, no buffers needed
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}

// canvas position (0..1) → photo uv (the sampler clamps outside 0..1)
fn photoUV(p: vec2f) -> vec2f {
  let canvasAspect = u.res.x / u.res.y;
  return vec2f(
    u.focus.x + (p.x - u.anchor.x) * canvasAspect / u.imgAspect,
    u.focus.y + (p.y - u.anchor.y)
  );
}

// recursive Bayer matrix, returns [0, 1)
fn bayer2(a0: vec2f) -> f32 {
  let a = floor(a0);
  return fract(dot(a, vec2f(0.5, a.y * 0.75)));
}
fn bayer4(a: vec2f) -> f32 { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
fn bayer8(a: vec2f) -> f32 { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

// cheap value noise, enough for a slow drift of the threshold
fn hash(p0: vec2f) -> f32 {
  var p = fract(p0 * vec2f(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2f(1.0, 0.0)), w.x),
    mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), w.x),
    w.y
  );
}

fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn lumaAt(uv: vec2f, lod: f32) -> f32 {
  return luma(textureSampleLevel(photo, photoSampler, uv, lod).rgb);
}

@fragment
fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let cell = floor(pos.xy); // top-left origin
  let p = (cell + 0.5) / u.res;
  let uv = photoUV(p);
  let canvasAspect = u.res.x / u.res.y;

  // A dot covers several texels: sample the mip level that averages them.
  // Past the photo's edge, blur harder so the stretched border stays smooth.
  let dotUV = vec2f(canvasAspect / u.imgAspect, 1.0) / u.res;
  let outsidePhoto = max(-uv.x, uv.x - 1.0);
  let lod = log2(max(dotUV.x * u.texSize.x, 1.0)) + clamp(outsidePhoto * 30.0, 0.0, 5.0);

  let center = lumaAt(uv, lod);
  // unsharp mask against a blurrier ring, so features survive the low resolution
  let o = dotUV * 1.5;
  let ring = 0.25 * (
    lumaAt(uv + vec2f(o.x, 0.0), lod + 1.0) +
    lumaAt(uv - vec2f(o.x, 0.0), lod + 1.0) +
    lumaAt(uv + vec2f(0.0, o.y), lod + 1.0) +
    lumaAt(uv - vec2f(0.0, o.y), lod + 1.0)
  );
  let L = clamp(center + 0.6 * (center - ring), 0.0, 1.0);
  let tone = smoothstep(0.05, 0.95, L);

  // ---- how much of the photo shows ----------------------------------------
  // soft spotlight on the subject
  let d = (p - vec2f(u.anchor.x, u.anchor.y + 0.26)) * vec2f(canvasAspect, 0.85);
  let spot = 1.0 - smoothstep(0.22, 0.9, length(d));
  var strength = 0.32 + 0.68 * spot;

  // keep the text readable: bottom-left on wide screens, bottom on narrow ones
  let scrim = select(
    smoothstep(0.55, 0.78, p.y),
    (1.0 - smoothstep(0.32, 0.62, p.x)) * smoothstep(0.48, 0.68, p.y),
    u.side > 0.5
  );
  strength *= 1.0 - 0.9 * scrim;

  // clear band under the nav (in CSS px, so the head stays crisp on any height)
  strength *= smoothstep(48.0, 120.0, (cell.y + 0.5) * u.cellCss);

  // no hard photo edge: the dots keep going past it, thinning out gradually
  let imgW = u.imgAspect / canvasAspect; // photo width, in canvas widths
  let imgLeft = u.anchor.x - u.focus.x * imgW;
  let imgRight = imgLeft + imgW;
  let outside = min(0.22, imgW * 0.3);
  let inside = min(0.18, imgW * 0.25);
  if (imgLeft > 0.0) {
    strength *= pow(smoothstep(imgLeft - outside, imgLeft + inside, p.x), 1.5);
  }
  if (imgRight < 1.0) {
    strength *= pow(1.0 - smoothstep(imgRight - inside, imgRight + outside, p.x), 1.5);
  }

  // melt into the page at the bottom
  strength *= 1.0 - smoothstep(0.74, 0.97, p.y);

  var value = mix(u.bgLum, tone, strength);

  // developing intro: a soft scan line sweeps down
  let scan = u.reveal * 1.25 - 0.1;
  value = mix(u.bgLum, value, 1.0 - smoothstep(scan - 0.12, scan, p.y));

  // Bayer threshold with a slow drifting shimmer
  let drift = noise(cell * 0.09 + vec2f(u.time * 0.11, u.time * 0.07)) - 0.5;
  let threshold = clamp(bayer8(cell) + drift * 0.16, 0.001, 0.999);
  let light = step(threshold, value);

  // ink where the dot differs from the page tone, transparent elsewhere
  let ink = abs(light - u.bgLum);
  return vec4f(u.ink, 1.0) * ink; // premultiplied alpha
}
