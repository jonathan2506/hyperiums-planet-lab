// Shared value noise for polar ice and small procedural moon surfaces.
export const proceduralNoise = /* glsl */`
float iceNoise(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  vec4 corners = vec4(dot(cell,vec2(127.1,311.7))) + vec4(0.0,127.1,311.7,438.8);
  vec4 values = fract(sin(corners)*43758.5453);
  return mix(mix(values.x,values.y,f.x),mix(values.z,values.w,f.x),f.y);
}
`;
