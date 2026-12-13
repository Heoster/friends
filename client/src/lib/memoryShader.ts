// GLSL for the memory viewer, kept in a dedicated typed module so React
// components stay free of shader source (strict decoupling).
//
// The fragment shader cover-fits each memory into the stage, cross-fades
// between two memories with uProgress, and bends the image with the shared
// scroll/flick velocity: a gentle UV wave warp plus a subtle RGB split on
// fast flicks. All motion is uniform-driven — compositor-friendly and
// reduced-motion safe (velocity is zeroed by the host when reduced).

/** Fullscreen quad vertex shader — NDC positions, interpolated UVs. */
export const memoryVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Cross-fade + velocity warp fragment shader for two memory textures. */
export const memoryFragmentShader = /* glsl */ `
precision highp float;

uniform sampler2D uTexA;     // current memory
uniform sampler2D uTexB;     // neighbour memory (swipe target)
uniform vec2 uRes;           // stage size in CSS px
uniform vec2 uImgA;          // memory A intrinsic size (px)
uniform vec2 uImgB;          // memory B intrinsic size (px)
uniform float uProgress;     // 0..1 cross-fade A -> B
uniform float uVelocity;     // signed, smoothed (~-1..1)
uniform float uTime;         // seconds (gsap ticker time)
uniform float uDir;          // swipe dir: 1 = next (left), -1 = previous (right)
varying vec2 vUv;

// Map stage UV to texture UV with object-fit: cover semantics.
vec2 coverUv(vec2 uv, vec2 img) {
  float s = max(uRes.x / max(img.x, 1.0), uRes.y / max(img.y, 1.0));
  vec2 size = img * s;
  vec2 offset = (size - uRes) * 0.5;
  return (uv * uRes + offset) / size;
}

vec4 sampleMemory(sampler2D tex, vec2 img, vec2 uv, float velocity, vec2 push) {
  vec2 c = coverUv(uv, img) + push;
  // Velocity-driven UV wave warp — gentle, emotional, never loud.
  c.x += sin(c.y * 9.0 + uTime * 1.4) * velocity * 0.012;
  c.y += sin(c.x * 7.0 - uTime * 1.1) * velocity * 0.009;
  // Subtle RGB split scales with speed.
  float shift = clamp(abs(velocity), 0.0, 1.0) * 0.006;
  float r = texture2D(tex, clamp(c + vec2(shift, 0.0), 0.001, 0.999)).r;
  vec4 g = texture2D(tex, clamp(c, 0.001, 0.999));
  float b = texture2D(tex, clamp(c - vec2(shift, 0.0), 0.001, 0.999)).b;
  return vec4(r, g.g, b, g.a);
}

void main() {
  float p = smoothstep(0.0, 1.0, uProgress);
  float burst = sin(p * 3.14159265); // strongest mid-transition, zero at rest
  vec2 push = vec2(uDir * 0.05 * burst, 0.0);
  vec4 a = sampleMemory(uTexA, uImgA, vUv, uVelocity, push);
  vec4 b = sampleMemory(uTexB, uImgB, vUv, uVelocity, -push * 0.6);
  gl_FragColor = mix(a, b, p);
}
`;
