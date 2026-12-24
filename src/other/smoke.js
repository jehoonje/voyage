// The look of the low mist (드라이아이스 같은 안개): one square of rolling smoke, painted once and laid over the land again
// and again at different sizes and drifts (ground.js its sheets, whirls.js its wisps). r: how thick it is; g: how much
// of the light gets to it, coming from behind the lens: the billows' lit sides and their own shade.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { LIGHT } from './land.js';

const SIZE = 512;
const V = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const F = /* glsl */ `
varying vec2 vU; uniform sampler2D uN; uniform vec2 uL;
float h(vec2 i, float per){ i = mod(i, per); return texture2D(uN, (i + .5) / 256.).r; }
float n(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h(i, per), h(i + vec2(1., 0.), per), f.x), mix(h(i + vec2(0., 1.), per), h(i + vec2(1., 1.), per), f.x), f.y); }
float fb(vec2 p, float per){ float s = 0., a = .5, t = 0.; for (int k = 0; k < 5; k++) { s += a * n(p * per + float(k) * 17., per); t += a; a *= .52; per *= 2.; } return s / t; }
// billows: heads of smoke pushed up against one another, smaller ones riding the big (comes round on itself at the edges)
float puff(vec2 p, float per){ float s = 0., a = .56, t = 0.; for (int k = 0; k < 5; k++) { float v = abs(n(p * per + float(k) * 23., per) * 2. - 1.); s += a * (1. - v * 1.25); t += a; a *= .5; per *= 2.; } return s / t; }
float thick(vec2 p){ vec2 w = vec2(fb(p + .31, 4.), fb(p + .77, 4.)) - .5; p += w * .2; float big = fb(p, 3.), b = puff(p + w * .06, 6.); return smoothstep(.3, 1.02, big * .72 + b * .5); }
void main(){
  float d = thick(vU), sh = 0.; for (int k = 1; k <= 5; k++) sh += max(0., thick(vU + uL * float(k) * .012) - d * .82) * (1.2 - float(k) * .16);
  gl_FragColor = vec4(d, exp(-sh * 1.9), 0., 1.);
}`;
export const SMOKE_SHADERS = { smoke: [V, F] };
/** in the materials: uSmoke */
export const SMOKE = { uSmoke: { value: null } };

export function bakeSmoke(renderer) {
  if (SMOKE.uSmoke.value) return SMOKE.uSmoke.value;
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) });
  const l = Math.hypot(LIGHT[0], LIGHT[2]), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uN: { value: noiseTexture() }, uL: { value: new THREE.Vector2(LIGHT[0] / l, LIGHT[2] / l) } }, vertexShader: V, fragmentShader: F, depthTest: false, depthWrite: false }));
  quad.frustumCulled = false; const s = new THREE.Scene(); s.add(quad); const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(was);
  quad.geometry.dispose(); quad.material.dispose();
  return (SMOKE.uSmoke.value = rt.texture);
}
