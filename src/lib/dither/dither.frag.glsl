#version 300 es
// Full-bleed dithered header photo — WebGL2 fallback.
// Keep in sync with dither.wgsl (the WebGPU version): same maths.
//
// One fragment per dither dot (the canvas is one pixel per dot and is scaled
// up with `image-rendering: pixelated`). The whole photo is fitted to the
// canvas height with the face pinned to u_anchor, and quantized to 1-bit with
// an 8×8 Bayer matrix; a slowly drifting offset on the threshold makes the dots
// shimmer. Dots that land on the page colour are transparent. Where the photo
// ends, its blurred edge keeps going and the dots thin out gradually.

precision highp float;

uniform sampler2D u_photo;
uniform vec2 u_res;         // canvas size, in dots
uniform vec2 u_focus;       // face position in the photo (uv)
uniform vec2 u_anchor;      // where the face goes on the canvas (0..1)
uniform vec2 u_texSize;     // photo size in texels (for mip level selection)
uniform vec3 u_ink;         // dot colour (text colour of the page)
uniform float u_bgLum;      // 1 on a light page, 0 on a dark page
uniform float u_time;       // seconds
uniform float u_cellCss;    // CSS px per dot
uniform float u_imgAspect;  // photo width / height
uniform float u_side;       // 1: text on the left (wide), 0: text at the bottom (narrow)
uniform float u_reveal;     // 0..1 "developing" intro

out vec4 outColor;

// canvas position (0..1) → photo uv (the sampler clamps outside 0..1)
vec2 photoUV(vec2 p) {
  float canvasAspect = u_res.x / u_res.y;
  return vec2(
    u_focus.x + (p.x - u_anchor.x) * canvasAspect / u_imgAspect,
    u_focus.y + (p.y - u_anchor.y)
  );
}

// recursive Bayer matrix, returns [0, 1)
float bayer2(vec2 a) {
  a = floor(a);
  return fract(dot(a, vec2(0.5, a.y * 0.75)));
}
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

// cheap value noise, enough for a slow drift of the threshold
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x),
    w.y
  );
}

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float lumaAt(vec2 uv, float lod) { return luma(textureLod(u_photo, uv, lod).rgb); }

void main() {
  vec2 cell = floor(vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y)); // top-left origin
  vec2 p = (cell + 0.5) / u_res;
  vec2 uv = photoUV(p);
  float canvasAspect = u_res.x / u_res.y;

  // A dot covers several texels: sample the mip level that averages them.
  // Past the photo's edge, blur harder so the stretched border stays smooth.
  vec2 dotUV = vec2(canvasAspect / u_imgAspect, 1.0) / u_res;
  float outsidePhoto = max(-uv.x, uv.x - 1.0);
  float lod = log2(max(dotUV.x * u_texSize.x, 1.0)) + clamp(outsidePhoto * 30.0, 0.0, 5.0);

  float center = lumaAt(uv, lod);
  // unsharp mask against a blurrier ring, so features survive the low resolution
  vec2 o = dotUV * 1.5;
  float ring = 0.25 * (
    lumaAt(uv + vec2(o.x, 0.0), lod + 1.0) +
    lumaAt(uv - vec2(o.x, 0.0), lod + 1.0) +
    lumaAt(uv + vec2(0.0, o.y), lod + 1.0) +
    lumaAt(uv - vec2(0.0, o.y), lod + 1.0)
  );
  float L = clamp(center + 0.6 * (center - ring), 0.0, 1.0);
  float tone = smoothstep(0.05, 0.95, L);

  // ---- how much of the photo shows ----------------------------------------
  // soft spotlight on the subject
  vec2 d = (p - vec2(u_anchor.x, u_anchor.y + 0.26)) * vec2(canvasAspect, 0.85);
  float spot = 1.0 - smoothstep(0.22, 0.9, length(d));
  float strength = 0.32 + 0.68 * spot;

  // keep the text readable: bottom-left on wide screens, bottom on narrow ones
  float scrim = u_side > 0.5
    ? (1.0 - smoothstep(0.32, 0.62, p.x)) * smoothstep(0.48, 0.68, p.y)
    : smoothstep(0.55, 0.78, p.y);
  strength *= 1.0 - 0.9 * scrim;

  // clear band under the nav (in CSS px, so the head stays crisp on any height)
  strength *= smoothstep(48.0, 120.0, (cell.y + 0.5) * u_cellCss);

  // no hard photo edge: the dots keep going past it, thinning out gradually
  float imgW = u_imgAspect / canvasAspect; // photo width, in canvas widths
  float imgLeft = u_anchor.x - u_focus.x * imgW;
  float imgRight = imgLeft + imgW;
  float outside = min(0.22, imgW * 0.3);
  float inside = min(0.18, imgW * 0.25);
  if (imgLeft > 0.0) strength *= pow(smoothstep(imgLeft - outside, imgLeft + inside, p.x), 1.5);
  if (imgRight < 1.0) strength *= pow(1.0 - smoothstep(imgRight - inside, imgRight + outside, p.x), 1.5);

  // melt into the page at the bottom
  strength *= 1.0 - smoothstep(0.74, 0.97, p.y);

  float value = mix(u_bgLum, tone, strength);

  // developing intro: a soft scan line sweeps down
  float scan = u_reveal * 1.25 - 0.1;
  value = mix(u_bgLum, value, 1.0 - smoothstep(scan - 0.12, scan, p.y));

  // Bayer threshold with a slow drifting shimmer
  float drift = noise(cell * 0.09 + vec2(u_time * 0.11, u_time * 0.07)) - 0.5;
  float threshold = clamp(bayer8(cell) + drift * 0.16, 0.001, 0.999);
  float light = step(threshold, value);

  // ink where the dot differs from the page tone, transparent elsewhere
  float ink = abs(light - u_bgLum);
  outColor = vec4(u_ink, 1.0) * ink; // premultiplied alpha
}
