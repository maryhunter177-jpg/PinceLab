// Each instance covers just one oriented segment, including its round caps.
export const inkVertex = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec3 a;
layout(location=2) in vec3 b;
uniform vec3 surface;
out vec2 local;
flat out vec3 shape;

void main() {
  vec2 delta = (b.xy - a.xy) * surface.z;
  float len = length(delta);
  vec2 forward = len > 0.0 ? delta / len : vec2(1.0, 0.0);
  vec2 side = vec2(-forward.y, forward.x);
  shape = vec3(len, a.z * surface.z, b.z * surface.z);
  float pad = max(shape.y, shape.z) + 1.0;
  local = mix(vec2(-pad), vec2(len + pad, pad), corner);
  vec2 pixel = a.xy * surface.z + forward * local.x + side * local.y;
  gl_Position = vec4((pixel / surface.xy * 2.0 - 1.0) * vec2(1.0, -1.0), 0.0, 1.0);
}`

export const inkFragment = `#version 300 es
precision highp float;
in vec2 local;
flat in vec3 shape;
out vec4 color;

void main() {
  float len = shape.x;
  float dr = shape.z - shape.y;
  // Minimize distance to the moving disk, accounting for changing pressure.
  // If one end encloses the other, only the larger disk is visible.
  float t = dr > 0.0 ? 1.0 : 0.0;
  if (len > abs(dr)) {
    float shift = abs(local.y) * dr / sqrt(len * len - dr * dr);
    t = clamp((local.x + shift) / len, 0.0, 1.0);
  }
  float distanceToEdge = length(local - vec2(t * len, 0.0)) - mix(shape.y, shape.z, t);
  float alpha = 1.0 - smoothstep(-0.65, 0.65, distanceToEdge);
  color = vec4(vec3(25.0, 45.0, 58.0) / 255.0, 1.0) * alpha;
}`
