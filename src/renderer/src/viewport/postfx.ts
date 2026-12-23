import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { Resolved } from '../core/types'

/** The camera's effect values at one moment, plus the time (film grain changes every frame). */
export interface FxValues {
  bloom: number; exposure: number; contrast: number; saturation: number; warmth: number
  vignette: number; grain: number; fringe: number; time: number
  // Added in 0.9 (0 when missing).
  blur?: number; glitch?: number; scanlines?: number; pixelate?: number; burn?: number
}

export const fxValues = (r: Resolved, time: number): FxValues => ({
  bloom: r.bloom, exposure: r.exposure, contrast: r.contrast, saturation: r.saturation, warmth: r.warmth,
  vignette: r.vignette, grain: r.grain, fringe: r.fringe, time,
  blur: r.blur ?? 0, glitch: r.glitch ?? 0, scanlines: r.scanlines ?? 0, pixelate: r.pixelate ?? 0, burn: r.burn ?? 0
})

/** True when any effect would change the picture. With none on, frames are rendered exactly as before. */
export const fxActive = (v: FxValues): boolean =>
  v.bloom > 0.001 || Math.abs(v.exposure) > 0.001 || Math.abs(v.contrast) > 0.001 || Math.abs(v.saturation) > 0.001 ||
  Math.abs(v.warmth) > 0.001 || v.vignette > 0.001 || v.grain > 0.001 || v.fringe > 0.001 ||
  (v.blur ?? 0) > 0.001 || (v.glitch ?? 0) > 0.001 || (v.scanlines ?? 0) > 0.001 || (v.pixelate ?? 0) > 0.001 || (v.burn ?? 0) > 0.001

/** Color grading, vignette, grain and color fringe in one pass, on the finished (sRGB) picture. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    exposure: { value: 0 }, contrast: { value: 0 }, saturation: { value: 0 }, warmth: { value: 0 },
    vignette: { value: 0 }, grain: { value: 0 }, fringe: { value: 0 }, time: { value: 0 },
    blur: { value: 0 }, glitch: { value: 0 }, scanlines: { value: 0 }, pixelate: { value: 0 }, burn: { value: 0 },
    res: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float exposure, contrast, saturation, warmth, vignette, grain, fringe, time;
    uniform float blur, glitch, scanlines, pixelate, burn;
    uniform vec2 res;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    // Soft blur: two rings of taps around the point, sized to the picture height.
    vec4 sampleAt(vec2 uv) {
      if (blur <= 0.0) return texture2D(tDiffuse, uv);
      vec2 px = vec2(res.y / res.x, 1.0) * blur * 0.012;
      vec4 acc = texture2D(tDiffuse, uv) * 0.2;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        vec2 d = vec2(cos(a), sin(a));
        acc += texture2D(tDiffuse, uv + d * px * 0.5) * 0.05;
        acc += texture2D(tDiffuse, uv + d.yx * vec2(1.0, -1.0) * px) * 0.05;
      }
      return acc;
    }
    void main() {
      vec2 uv = vUv;
      // Pixelate: snap to blocks up to 1/20 of the picture height.
      if (pixelate > 0.0) {
        float cells = mix(res.y, 20.0, pow(pixelate, 0.6));
        vec2 cell = vec2(cells * res.x / res.y, cells);
        uv = (floor(uv * cell) + 0.5) / cell;
      }
      // Glitch: bands of the picture jump sideways for a frame or two, in step with time.
      float gShift = 0.0;
      if (glitch > 0.0) {
        float tick = floor(time * 14.0);
        float band = floor(uv.y * mix(6.0, 28.0, rand(vec2(tick, 3.7))));
        float on = step(1.0 - glitch * 0.55, rand(vec2(band, tick)));
        gShift = (rand(vec2(band + 11.0, tick)) - 0.5) * 0.12 * glitch * on;
        uv.x += gShift;
      }
      vec2 d = uv - 0.5;
      vec4 base = sampleAt(uv);
      vec3 c = base.rgb;
      float split = fringe * 0.025 + abs(gShift) * 0.6 + glitch * 0.004;
      if (split > 0.0) {
        vec2 off = fringe > 0.0 ? d * fringe * 0.025 + vec2(gShift * 0.6, 0.0) : vec2(split, 0.0);
        c.r = sampleAt(uv + off).r;
        c.b = sampleAt(uv - off).b;
      }
      c *= exp2(exposure);
      c = (c - 0.5) * (1.0 + contrast) + 0.5;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.0 + saturation);
      c += vec3(warmth * 0.09, warmth * 0.015, -warmth * 0.09);
      // Film burn: a warm light leak that drifts across one side of the frame.
      if (burn > 0.0) {
        vec2 leak = vec2(0.15 + 0.25 * sin(time * 0.7), 0.35 + 0.3 * sin(time * 0.43 + 1.3));
        float k = smoothstep(0.75, 0.0, length((vUv - leak) * vec2(res.x / res.y * 0.8, 1.0)));
        float flick = 0.85 + 0.15 * sin(time * 9.0 + sin(time * 23.0));
        c += vec3(1.0, 0.45, 0.12) * k * burn * 0.9 * flick;
        c += vec3(1.0, 0.8, 0.5) * pow(k, 3.0) * burn * 0.5;
      }
      float v = smoothstep(0.85, 0.25, length(vUv - 0.5) * 1.35);
      c *= mix(1.0, v, vignette);
      // Scanlines: thin dark lines every few pixels, like an old screen.
      if (scanlines > 0.0) {
        float lines = max(120.0, res.y / 3.0);
        c *= 1.0 - scanlines * 0.35 * (0.5 + 0.5 * cos(vUv.y * lines * 6.28318));
      }
      c += (rand(floor(vUv * res) + fract(time * 7.31) * 113.0) - 0.5) * grain * 0.22;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), base.a);
    }`
}

const CopyShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null } },
  vertexShader: GradeShader.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`
}

/**
 * Renders a scene through the camera effects. On screen by default; `offscreen` renders into a
 * target of its own that `renderTo` copies into a plain 8-bit target for reading pixels back.
 */
export class PostFx {
  private composer: EffectComposer
  private render: RenderPass
  private bloom: UnrealBloomPass
  private grade: ShaderPass
  private copy: FullScreenQuad | null = null

  constructor(private gl: THREE.WebGLRenderer, offscreen?: { width: number; height: number }) {
    const w = offscreen?.width ?? 1, h = offscreen?.height ?? 1
    const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(gl, target)
    this.render = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera())
    // Only the bright parts glow (threshold 0.6), so pictures and videos keep their detail.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0, 0.5, 0.6)
    this.grade = new ShaderPass(GradeShader)
    this.composer.addPass(this.render)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.composer.addPass(this.grade)
    if (offscreen) {
      this.composer.renderToScreen = false
      this.composer.setPixelRatio(1)
      this.composer.setSize(w, h)
      this.copy = new FullScreenQuad(new THREE.ShaderMaterial(CopyShader))
    }
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
  }

  draw(scene: THREE.Scene, camera: THREE.Camera, v: FxValues): void {
    this.render.scene = scene
    this.render.camera = camera
    this.bloom.enabled = v.bloom > 0.001
    this.bloom.strength = v.bloom
    const u = this.grade.uniforms
    u.exposure.value = v.exposure
    u.contrast.value = v.contrast
    u.saturation.value = v.saturation
    u.warmth.value = v.warmth
    u.vignette.value = v.vignette
    u.grain.value = v.grain
    u.fringe.value = v.fringe
    u.blur.value = v.blur ?? 0
    u.glitch.value = v.glitch ?? 0
    u.scanlines.value = v.scanlines ?? 0
    u.pixelate.value = v.pixelate ?? 0
    u.burn.value = v.burn ?? 0
    u.time.value = v.time
    const size = this.composer.readBuffer
    u.res.value.set(size.width, size.height)
    this.composer.render()
  }

  /** Offscreen only: copies the last drawn picture (already sRGB) into an 8-bit target. */
  renderTo(target: THREE.WebGLRenderTarget): void {
    if (!this.copy) return
    ;(this.copy.material as THREE.ShaderMaterial).uniforms.tDiffuse.value = this.composer.readBuffer.texture
    const prev = this.gl.getRenderTarget()
    this.gl.setRenderTarget(target)
    this.copy.render(this.gl)
    this.gl.setRenderTarget(prev)
  }

  dispose(): void {
    this.composer.dispose()
    this.bloom.dispose()
    this.copy?.dispose()
  }
}
