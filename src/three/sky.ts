/**
 * The night sky over the venue, in 3D:
 *  - stars: one points cloud on a far dome that turns very slowly, each star breathing
 *    gently (never blinking: soft, slow, at least two pixels wide so nothing shimmers),
 *    with a shooting star now and then
 *  - the moon: a shaded sphere with maria and craters, a soft halo, turning slowly
 *  - clouds: billboards in one instanced draw, drifting on the wind, moonlit on top and
 *    catching the colour of the show on their undersides
 * Stars and moon sit at "infinity" (they follow the camera); the clouds live in the world,
 * so they move past with real parallax as the camera flies.
 */
import * as THREE from 'three'
import { windAt } from '../lib/wind'

const MOON_DIR = new THREE.Vector3(0.3, 0.13, -0.95).normalize()
const STAR_R = 400
const MOON_R = 380

export type SkyFx = {
  update(t: number, dt: number, cam: THREE.Vector3, glow: THREE.Color, clear: number): void
  dispose(): void
}

/** soft cloud shapes, 2×2 variants in one texture */
function cloudAtlas() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S * 2
  const g = c.getContext('2d')!
  let seed = 7
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * S
    const oy = Math.floor(v / 2) * S
    g.save()
    g.beginPath()
    g.rect(ox, oy, S, S)
    g.clip()
    const n = 16 + Math.floor(r() * 10)
    for (let i = 0; i < n; i++) {
      // a flat-bottomed heap: puffs spread wide low down, fewer and smaller up top
      const u = r()
      const x = ox + S * (0.2 + 0.6 * r())
      const y = oy + S * (0.62 - 0.28 * u * r())
      const rad = S * (0.09 + 0.12 * r()) * (1 - 0.4 * u)
      const grd = g.createRadialGradient(x, y, 0, x, y, rad)
      grd.addColorStop(0, 'rgba(255,255,255,0.55)')
      grd.addColorStop(0.55, 'rgba(255,255,255,0.25)')
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grd
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
    // soften the base
    const base = g.createLinearGradient(0, oy + S * 0.6, 0, oy + S * 0.85)
    base.addColorStop(0, 'rgba(0,0,0,0)')
    base.addColorStop(1, 'rgba(0,0,0,1)')
    g.globalCompositeOperation = 'destination-out'
    g.fillStyle = base
    g.fillRect(ox, oy + S * 0.6, S, S * 0.4)
    g.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}

export function buildSky(scene: THREE.Scene, mobile: boolean, reflectLayer: number): SkyFx {
  const disposables: { dispose(): void }[] = []
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  /* ---------------------------------------------------------------- stars */
  const N = mobile ? 900 : 1700
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 3)
  const aux = new Float32Array(N * 3) // size px, twinkle rate, phase
  for (let i = 0; i < N; i++) {
    // more stars high up than at the hazy horizon
    const el = Math.asin(Math.random() * 0.98 + 0.02)
    const az = Math.random() * Math.PI * 2
    pos[i * 3] = Math.cos(el) * Math.cos(az) * STAR_R
    pos[i * 3 + 1] = Math.sin(el) * STAR_R
    pos[i * 3 + 2] = Math.cos(el) * Math.sin(az) * STAR_R
    const k = Math.random()
    const tint = k < 0.15 ? [1, 0.86, 0.7] : k < 0.4 ? [0.78, 0.86, 1] : [1, 1, 1]
    const b = 0.6 + Math.pow(Math.random(), 3) * 1.3
    col.set([tint[0] * b, tint[1] * b, tint[2] * b], i * 3)
    aux.set([2 + Math.pow(Math.random(), 4) * 2.4, 0.35 + Math.random() * 0.9, Math.random() * 6.28], i * 3)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  starGeo.setAttribute('aux', new THREE.BufferAttribute(aux, 3))
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uClear: { value: 1 }, uDpr: { value: dpr } },
    vertexShader: /* glsl */ `attribute vec3 color; attribute vec3 aux; uniform float uTime, uClear, uDpr;
      varying vec3 vCol;
      void main(){
        float el = normalize(position).y;
        float tw = 0.78 + 0.22 * sin(uTime * aux.y + aux.z);
        vCol = color * tw * smoothstep(0.0, 0.07, el) * uClear;
        gl_PointSize = aux.x * uDpr;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec3 vCol;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d);
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
  })
  const stars = new THREE.Points(starGeo, starMat)
  stars.frustumCulled = false
  const starRig = new THREE.Group()
  starRig.add(stars)
  scene.add(starRig)
  disposables.push(starGeo, starMat)

  /* -------------------------------------------------------- shooting star */
  const shootGeo = new THREE.BufferGeometry()
  const shootPos = new Float32Array(12)
  shootGeo.setAttribute('position', new THREE.BufferAttribute(shootPos, 3))
  shootGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2))
  shootGeo.setIndex([0, 2, 1, 2, 3, 1])
  const shootMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uA: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uA; varying vec2 vUv;
      void main(){
        float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float a = pow(vUv.x, 2.2) * across * across * uA;
        gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * a * 1.6, 1.0);
      }`,
  })
  const shoot = new THREE.Mesh(shootGeo, shootMat)
  shoot.frustumCulled = false
  shoot.visible = false
  starRig.add(shoot)
  disposables.push(shootGeo, shootMat)
  let nextShoot = 6 + Math.random() * 6
  let shootT = -1
  const sDir = new THREE.Vector3()
  const sTan = new THREE.Vector3()
  const sSide = new THREE.Vector3()
  const p0 = new THREE.Vector3()
  const p1 = new THREE.Vector3()
  const startShoot = () => {
    const el = THREE.MathUtils.degToRad(22 + Math.random() * 30)
    // mostly in front of the stage, where the camera looks
    const az = -Math.PI / 2 + (Math.random() - 0.5) * 2.2
    sDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
    // fall down and sideways across the sky
    sTan.set(Math.random() < 0.5 ? -1 : 1, -0.6, 0)
    sTan.addScaledVector(sDir, -sTan.dot(sDir)).normalize()
    shootT = 0
    shoot.visible = true
  }

  /* ----------------------------------------------------------------- moon */
  const moonMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-0.35, 0.25, 1).normalize() }, uClear: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vObj; varying vec3 vView;
      void main(){
        vObj = normalize(position);
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vView = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uSun; uniform float uTime, uClear; varying vec3 vN; varying vec3 vObj; varying vec3 vView;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x){
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
      void main(){
        // maria: big dark seas; craters: small bright-rimmed pits
        float maria = smoothstep(0.48, 0.62, fbm(vObj * 2.2 + 3.1));
        float pits = smoothstep(0.62, 0.78, fbm(vObj * 9.0));
        float alb = 0.95 - 0.32 * maria - 0.12 * pits + 0.08 * fbm(vObj * 24.0);
        float lit = smoothstep(-0.08, 0.35, dot(normalize(vN), uSun));
        float rim = pow(1.0 - max(dot(normalize(vN), vView), 0.0), 3.0);
        vec3 c = vec3(1.0, 0.97, 0.9) * alb * (0.03 + 0.95 * lit) + vec3(0.6, 0.7, 0.9) * rim * 0.15;
        gl_FragColor = vec4(c * uClear, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const moonGeo = new THREE.SphereGeometry(12, 48, 32)
  const moon = new THREE.Mesh(moonGeo, moonMat)
  moon.position.copy(MOON_DIR).multiplyScalar(MOON_R)
  moon.layers.enable(reflectLayer)
  // a soft halo around it, in the haze
  const haloCanvas = document.createElement('canvas')
  haloCanvas.width = haloCanvas.height = 128
  {
    const g = haloCanvas.getContext('2d')!
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grd.addColorStop(0, 'rgba(255,255,255,0.9)')
    grd.addColorStop(0.2, 'rgba(255,255,255,0.35)')
    grd.addColorStop(0.5, 'rgba(255,255,255,0.08)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 128, 128)
  }
  const haloTex = new THREE.CanvasTexture(haloCanvas)
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    color: new THREE.Color(0.55, 0.6, 0.75),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  const moonHalo = new THREE.Sprite(haloMat)
  moonHalo.scale.setScalar(110)
  moonHalo.position.copy(moon.position)
  const skyRig = new THREE.Group()
  skyRig.add(moonHalo, moon)
  scene.add(skyRig)
  disposables.push(moonGeo, moonMat, haloTex, haloMat)

  /* --------------------------------------------------------------- clouds */
  const atlas = cloudAtlas()
  const CLUMPS = mobile ? 9 : 15
  const PUFFS = 4
  const C = CLUMPS * PUFFS
  const cloudGeo = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  cloudGeo.index = plane.index
  cloudGeo.setAttribute('position', plane.getAttribute('position'))
  cloudGeo.setAttribute('uv', plane.getAttribute('uv'))
  const iPos = new Float32Array(C * 3)
  const iInfo = new Float32Array(C * 4) // scale x, scale y, variant, seed
  const X = 340
  for (let k = 0; k < CLUMPS; k++) {
    const cx = (Math.random() * 2 - 1) * X
    const cz = -380 + Math.random() * 600
    const cy = 48 + Math.random() * 40
    const size = 55 + Math.random() * 55
    for (let j = 0; j < PUFFS; j++) {
      const i = k * PUFFS + j
      iPos.set([cx + (Math.random() - 0.5) * size * 1.3, cy + (Math.random() - 0.5) * 8, cz + (Math.random() - 0.5) * size * 0.8], i * 3)
      const s = size * (0.6 + Math.random() * 0.6)
      iInfo.set([s * 1.8, s, Math.floor(Math.random() * 4), Math.random()], i * 4)
    }
  }
  const posAttr = new THREE.InstancedBufferAttribute(iPos, 3)
  posAttr.setUsage(THREE.DynamicDrawUsage)
  cloudGeo.setAttribute('iPos', posAttr)
  cloudGeo.setAttribute('iInfo', new THREE.InstancedBufferAttribute(iInfo, 4))
  cloudGeo.instanceCount = C
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uAtlas: { value: atlas },
      uTime: { value: 0 },
      uGlow: { value: new THREE.Color() },
      uClear: { value: 1 },
      uMoon: { value: MOON_DIR.clone() },
    },
    vertexShader: /* glsl */ `attribute vec3 iPos; attribute vec4 iInfo; uniform float uTime; uniform vec3 uMoon;
      varying vec2 vUv; varying vec2 vAtlas; varying float vNear; varying float vMoonSide; varying float vFade;
      varying vec3 vViewPos; varying vec3 vMoonV;
      void main(){
        // billboard: face the camera, keep the cloud's own slow roll
        vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
        float a = (iInfo.w - 0.5) * 0.3 + sin(uTime * 0.02 + iInfo.w * 6.28) * 0.04;
        vec2 p = position.xy * iInfo.xy;
        p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
        mv.xy += p;
        vViewPos = mv.xyz;
        vMoonV = (viewMatrix * vec4(uMoon, 0.0)).xyz;
        vUv = uv;
        float v = iInfo.z;
        vAtlas = vec2(mod(v, 2.0), floor(v / 2.0)) * 0.5;
        // closer to the stage = more of the show's colour underneath
        vNear = 1.0 / (1.0 + length(iPos.xz - vec2(0.0, -40.0)) / 120.0);
        // the side toward the moon is brighter
        vec3 toCloud = normalize(iPos - cameraPosition);
        vMoonSide = 0.5 + 0.5 * dot(toCloud, uMoon);
        float d = length(iPos - cameraPosition);
        vFade = smoothstep(30.0, 90.0, d) * (1.0 - smoothstep(420.0, 560.0, d));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `uniform sampler2D uAtlas; uniform vec3 uGlow; uniform float uClear;
      varying vec2 vUv; varying vec2 vAtlas; varying float vNear; varying float vMoonSide; varying float vFade;
      varying vec3 vViewPos; varying vec3 vMoonV;
      void main(){
        vec2 tuv = vAtlas + vUv * 0.5;
        float d = texture2D(uAtlas, tuv).a;
        // shading from the cloud's own shape: a lit crown, a darker, show-coloured base
        float up = texture2D(uAtlas, tuv + vec2(0.0, 0.012)).a;
        float crown = clamp((d - up) * 6.0 + 0.5, 0.0, 1.0);
        vec3 base = vec3(0.012, 0.014, 0.022);
        vec3 moonlit = vec3(0.075, 0.088, 0.12) * (0.55 + 0.75 * vMoonSide);
        vec3 c = mix(base, moonlit, crown * 0.8 + vUv.y * 0.35);
        c += uGlow * (1.0 - vUv.y) * vNear * 1.1;
        // passing in front of the moon: thin and silver, the moon shining through
        float m = dot(normalize(vViewPos), normalize(vMoonV));
        float glowK = smoothstep(0.986, 0.9996, m);
        c += vec3(0.42, 0.46, 0.56) * glowK * (0.4 + 0.6 * (1.0 - d));
        float alpha = smoothstep(0.02, 0.5, d) * 0.8 * vFade * uClear * (1.0 - 0.7 * glowK);
        gl_FragColor = vec4(c, alpha);
        #include <colorspace_fragment>
      }`,
  })
  const clouds = new THREE.Mesh(cloudGeo, cloudMat)
  clouds.frustumCulled = false
  clouds.renderOrder = -1
  scene.add(clouds)
  disposables.push(atlas, cloudGeo, plane, cloudMat)
  let drift = 0

  return {
    update(t, dt, cam, glow, clear) {
      starRig.position.copy(cam)
      starRig.rotation.y = t * 0.004
      skyRig.position.copy(cam)
      moon.rotation.y = t * 0.01
      starMat.uniforms.uTime.value = t
      starMat.uniforms.uClear.value = clear
      moonMat.uniforms.uClear.value = 0.4 + 0.6 * clear
      haloMat.opacity = 0.35 + 0.35 * clear

      // shooting star: a soft streak every 9–20 s, about a second long
      if (shootT < 0 && t > nextShoot) startShoot()
      if (shootT >= 0) {
        shootT += dt
        const k = shootT / 1.1
        if (k >= 1) {
          shootT = -1
          shoot.visible = false
          nextShoot = t + 9 + Math.random() * 11
        } else {
          const head = 0.12 + k * 0.32
          const tail = Math.max(0, head - 0.12)
          p0.copy(sDir).addScaledVector(sTan, tail).normalize().multiplyScalar(MOON_R)
          p1.copy(sDir).addScaledVector(sTan, head).normalize().multiplyScalar(MOON_R)
          sSide.copy(p1).sub(p0).cross(p1).normalize().multiplyScalar(0.55)
          shootPos.set([p0.x - sSide.x, p0.y - sSide.y, p0.z - sSide.z, p0.x + sSide.x, p0.y + sSide.y, p0.z + sSide.z], 0)
          shootPos.set([p1.x - sSide.x, p1.y - sSide.y, p1.z - sSide.z, p1.x + sSide.x, p1.y + sSide.y, p1.z + sSide.z], 6)
          shootGeo.attributes.position.needsUpdate = true
          shootMat.uniforms.uA.value = Math.sin(k * Math.PI) * clear
        }
      }

      // clouds drift with the same gusting wind as the snow, wrapping round
      drift = windAt(t) * 1.6 * dt
      for (let i = 0; i < C; i++) {
        let x = iPos[i * 3] + drift
        if (x > X + 60) x -= (X + 60) * 2
        iPos[i * 3] = x
      }
      posAttr.needsUpdate = true
      cloudMat.uniforms.uTime.value = t
      cloudMat.uniforms.uGlow.value.copy(glow)
      cloudMat.uniforms.uClear.value = 0.55 + 0.45 * clear
    },
    dispose() {
      scene.remove(starRig, skyRig, clouds)
      disposables.forEach((d) => d.dispose())
    },
  }
}
