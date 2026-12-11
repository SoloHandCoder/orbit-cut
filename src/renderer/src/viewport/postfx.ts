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
}

export const fxValues = (r: Resolved, time: number): FxValues => ({
  bloom: r.bloom, exposure: r.exposure, contrast: r.contrast, saturation: r.saturation, warmth: r.warmth,
  vignette: r.vignette, grain: r.grain, fringe: r.fringe, time
})

/** True when any effect would change the picture. With none on, frames are rendered exactly as before. */
export const fxActive = (v: FxValues): boolean =>
  v.bloom > 0.001 || Math.abs(v.exposure) > 0.001 || Math.abs(v.contrast) > 0.001 || Math.abs(v.saturation) > 0.001 ||
  Math.abs(v.warmth) > 0.001 || v.vignette > 0.001 || v.grain > 0.001 || v.fringe > 0.001

/** Color grading, vignette, grain and color fringe in one pass, on the finished (sRGB) picture. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    exposure: { value: 0 }, contrast: { value: 0 }, saturation: { value: 0 }, warmth: { value: 0 },
    vignette: { value: 0 }, grain: { value: 0 }, fringe: { value: 0 }, time: { value: 0 },
    res: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float exposure, contrast, saturation, warmth, vignette, grain, fringe, time;
    uniform vec2 res;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = vUv - 0.5;
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 c = base.rgb;
      if (fringe > 0.0) {
        vec2 off = d * fringe * 0.025;
        c.r = texture2D(tDiffuse, vUv + off).r;
        c.b = texture2D(tDiffuse, vUv - off).b;
      }
      c *= exp2(exposure);
      c = (c - 0.5) * (1.0 + contrast) + 0.5;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.0 + saturation);
      c += vec3(warmth * 0.09, warmth * 0.015, -warmth * 0.09);
      float v = smoothstep(0.85, 0.25, length(d) * 1.35);
      c *= mix(1.0, v, vignette);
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
