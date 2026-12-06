import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export type CoreActivityMode = 'idle' | 'typing' | 'listening' | 'thinking' | 'speaking'

interface IntelligenceCoreProps {
  mode?: CoreActivityMode
  elevated?: boolean
  voiceAmpRef?: React.MutableRefObject<number>
  className?: string
}

// ============================================================================
// PASS 1A: FROSTED DARK-SILVER CORE SPHERE WITH MICRO-GRAIN SHADING
// ============================================================================
const CORE_SPHERE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vObjPos;

  void main() {
    vec3 p = position;
    float breathe = 1.0 + 0.015 * sin(uTime * 1.4 + p.y * 2.0) * (1.0 + uActivity * 2.0);
    p *= breathe;

    vObjPos = p;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`

const CORE_SPHERE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vObjPos;

  float hash3(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    vec3 L1 = normalize(vec3(-0.6, 0.75, 0.5));
    vec3 L2 = normalize(vec3(0.7, -0.45, 0.35));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);

    float fresnel = pow(1.0 - ndotv, 2.3);
    float grain = hash3(floor(vObjPos * 95.0 + vec3(uTime * 0.25)));

    float shade = 0.09 + diff1 * 0.42 + diff2 * 0.22 + fresnel * 0.62;
    shade *= mix(0.76, 1.24, grain);
    shade += uActivity * 0.14 * fresnel;

    gl_FragColor = vec4(vec3(shade), 0.94);
  }
`

// ============================================================================
// PASS 1B: 18,000 MICRO-GRAIN STIPPLED FROSTED PARTICLES ON & AROUND CORE
// ============================================================================
const GRAIN_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform vec2 uPointer;

  attribute float aSeed;
  attribute float aKind;

  varying float vBright;

  void main() {
    vec3 pos = position;
    // uTime is already smoothly dt-integrated in JS, preventing sudden phase snaps!
    float t = uTime * 0.52;

    float swirl = t * (0.35 + aKind * 0.55) + aSeed * 6.2831;
    float wave = sin(pos.x * 3.8 + swirl) * cos(pos.y * 3.4 - swirl * 0.8);

    float radialPush = mix(0.025, 0.22, aKind) * (0.65 + uActivity * 1.4) * wave;
    pos += normalize(pos + 0.0001) * radialPush;

    float jet = pow(max(0.0, sin(pos.x * 2.2 + t * 0.9) * cos(pos.z * 2.1 - t * 0.7)), 4.0);
    pos += normalize(pos + 0.0001) * (jet * (0.14 + uActivity * 0.55) * aKind);

    pos.x += uPointer.x * 0.08 * aKind;
    pos.y += uPointer.y * 0.08 * aKind;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float dist = max(1.2, -mv.z);
    vBright = mix(0.32, 0.95, fract(aSeed * 17.3 + uTime * 0.12)) * (0.65 + uActivity * 0.45);
    float ptSize = mix(1.5, 2.7, aSeed) * (1.0 + uActivity * 0.25);
    gl_PointSize = clamp((ptSize * 5.2) / dist, 1.0, 4.5);
  }
`

const GRAIN_FRAG = /* glsl */ `
  varying float vBright;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float alpha = smoothstep(0.5, 0.05, d) * vBright;
    gl_FragColor = vec4(vec3(0.96), alpha);
  }
`

// ============================================================================
// PASS 1C: ORGANIC SHATTERED SILK / SPIKE WAVE SHELLS ERUPTING OUTWARD
// ============================================================================
const SPIKE_SHELL_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform float uLayerOffset;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vDisplacement;
  varying float vSeed;

  float sharpRidges(vec3 p, float t) {
    float a = sin(p.x * 2.8 + t * 1.1) * cos(p.y * 2.4 - t * 0.85);
    float b = sin(p.z * 3.1 + t * 0.95) * cos(p.x * 2.6 + p.y * 1.9 + t * 0.7);
    float c = sin((p.x - p.z) * 2.2 - t * 1.25);
    float raw = a * 0.55 + b * 0.45 + c * 0.3;
    return sign(raw) * pow(abs(raw), 1.65);
  }

  void main() {
    vec3 p = position;
    float t = uTime * 0.72 + uLayerOffset * 2.4;

    float ridge1 = sharpRidges(p * 1.15, t);
    float ridge2 = sharpRidges(p.yzx * 1.65 + vec3(0.7), -t * 0.85);
    float spikeMask = pow(max(0.0, sin(p.x * 1.9 + t * 0.75) * sin(p.y * 2.1 - t * 0.65) * cos(p.z * 1.8 + t * 0.55)), 2.2);

    float breath = 0.85 + 0.15 * sin(uTime * 1.15);
    float amp = (0.3 + uActivity * 0.45) * breath;
    float disp = (ridge1 * 0.65 + ridge2 * 0.35) * amp + spikeMask * (0.34 + uActivity * 0.68) * breath;

    disp = max(-0.04, disp);
    vDisplacement = disp;
    vSeed = fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);

    vec3 displaced = p + normal * disp;
    vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);

    gl_Position = projectionMatrix * mv;
  }
`

const SPIKE_SHELL_FRAG = /* glsl */ `
  uniform float uActivity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vDisplacement;
  varying float vSeed;

  void main() {
    float lift = smoothstep(0.045, 0.27, vDisplacement);
    if (lift < 0.02) discard;

    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float ndotv = abs(dot(N, V));
    float fresnel = pow(1.0 - ndotv, 1.7);

    float stipple = mix(0.75, 1.15, vSeed);
    float alpha = lift * (0.2 + fresnel * 0.58) * (0.82 + uActivity * 0.35);
    float luma = (0.68 + fresnel * 0.55 + lift * 0.32) * stipple;

    gl_FragColor = vec4(vec3(luma), clamp(alpha, 0.0, 0.88));
  }
`

// ============================================================================
// PASS 1D: FROSTED PARTICLE-STREAM ORBITS (NO GENERIC 1PX FLAT LINES)
// Varied density dust arcs with undulating wave flares & travelling knots
// ============================================================================
const ORBIT_STREAM_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform float uOrbitPhase;

  attribute float aAngle;
  attribute float aJitter;
  attribute float aSize;

  varying float vAlpha;

  void main() {
    vec3 p = position;
    float t = uTime * 0.58 + uOrbitPhase;

    // Travelling bright filament packets & wispy dispersion spread around the arc
    float packet = pow(0.5 + 0.5 * sin(aAngle * 2.0 - t * 1.1 + uOrbitPhase), 2.4);
    float microRipple = sin(aAngle * 7.0 + t * 1.4) * cos(aAngle * 3.0 - t * 0.9);

    float scatterAmp = (0.012 + packet * 0.055) * (0.85 + uActivity * 1.45);
    vec3 radial = normalize(vec3(p.x, p.y, 0.0001));
    p += radial * (aJitter * scatterAmp + microRipple * 0.025 * (0.4 + uActivity));
    p.z += aJitter * (0.014 + packet * 0.04) * (0.8 + uActivity * 1.2);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float dist = max(1.2, -mv.z);
    vAlpha = (0.12 + packet * 0.65) * (0.65 + uActivity * 0.48) * smoothstep(1.15, 0.0, abs(aJitter));
    gl_PointSize = clamp((aSize * (1.0 + packet * 1.25) * 4.8) / dist, 0.9, 4.6);
  }
`

const ORBIT_STREAM_FRAG = /* glsl */ `
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float falloff = exp(-d * d * 14.0);
    gl_FragColor = vec4(vec3(0.95), falloff * vAlpha);
  }
`

// ============================================================================
// PASS 2: POST-PROCESSING CHROMATIC DISPERSION (NO GREEN — ICE CYAN / BLUE / VIOLET / SILVER / WARM AMBER-RED)
// ============================================================================
const PRISM_POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const PRISM_POST_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uActivity;

  varying vec2 vUv;

  void main() {
    vec2 px = 1.0 / uResolution;
    vec2 centered = vUv - vec2(0.5);
    float rDist = length(centered);
    vec2 radialDir = normalize(centered + 0.00001);
    vec2 tangentDir = vec2(-radialDir.y, radialDir.x);

    vec4 base = texture2D(tScene, vUv);

    float lumN = texture2D(tScene, vUv + vec2(0.0, px.y * 2.0)).r;
    float lumS = texture2D(tScene, vUv - vec2(0.0, px.y * 2.0)).r;
    float lumE = texture2D(tScene, vUv + vec2(px.x * 2.0, 0.0)).r;
    float lumW = texture2D(tScene, vUv - vec2(px.x * 2.0, 0.0)).r;
    float edge = clamp(abs(lumN - lumS) + abs(lumE - lumW), 0.0, 1.5);

    float angleShift = sin(atan(centered.y, centered.x) * 3.0 + uTime * 1.2) * 0.55 + 0.45;
    float outerMask = smoothstep(0.08, 0.34, rDist);
    float abScale = (2.6 + uActivity * 7.2) * (0.28 + outerMask * 1.35) * (0.4 + edge * 1.45) * (0.7 + angleShift * 0.6);

    // Split warm champagne-pearl & cool steel-moonlight edges cleanly for living optical refraction
    vec2 offsetWarm = (radialDir * 1.1 + tangentDir * 0.45) * px * abScale;
    vec2 offsetCool = (-radialDir * 1.15 - tangentDir * 0.4) * px * abScale;

    float warmSample = texture2D(tScene, vUv + offsetWarm).r;
    float midSample = base.r;
    float coolSample = texture2D(tScene, vUv + offsetCool).b;

    vec3 prismColor = vec3(0.0);
    prismColor += vec3(1.0, 0.84, 0.72) * max(0.0, warmSample - midSample * 0.6);
    prismColor += vec3(0.72, 0.85, 1.0) * max(0.0, coolSample - midSample * 0.6);
    prismColor += vec3(0.98, 0.98, 1.0) * midSample;

    vec3 color = mix(base.rgb, prismColor, clamp(0.5 + outerMask * 0.5 + edge * 0.38, 0.0, 1.0));

    // Soft optical platinum bloom around crests
    vec3 bloom = vec3(0.0);
    float bRad = 4.2 + uActivity * 2.6;
    bloom += texture2D(tScene, vUv + vec2(bRad, 0.0) * px).rgb;
    bloom += texture2D(tScene, vUv - vec2(bRad, 0.0) * px).rgb;
    bloom += texture2D(tScene, vUv + vec2(0.0, bRad) * px).rgb;
    bloom += texture2D(tScene, vUv - vec2(0.0, bRad) * px).rgb;
    bloom *= 0.25;

    color += bloom * (0.24 + uActivity * 0.18);

    // Match the app's exact neutral Zinc-950 (#09090b) dark canvas seamlessly
    vec3 zincBg = vec3(0.0353, 0.0353, 0.0431);
    color = max(zincBg, zincBg + max(vec3(0.0), color - 0.014));
    gl_FragColor = vec4(color, 1.0);
  }
`

function createParticleOrbitStream(
  rx: number,
  ry: number,
  pointCount: number,
  orbitPhase: number,
  uniforms: { uTime: { value: number }; uActivity: { value: number }; uOrbitPhase: { value: number } }
): THREE.Points {
  const pos = new Float32Array(pointCount * 3)
  const angles = new Float32Array(pointCount)
  const jitters = new Float32Array(pointCount)
  const sizes = new Float32Array(pointCount)

  for (let i = 0; i < pointCount; i++) {
    const angle = (i / pointCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.015
    pos[i * 3] = Math.cos(angle) * rx
    pos[i * 3 + 1] = Math.sin(angle) * ry
    pos[i * 3 + 2] = 0

    angles[i] = angle
    // Tight frosted band with scattered outer dust (gaussian-like spread)
    jitters[i] = (Math.random() + Math.random() + Math.random() - 1.5) * 0.75
    sizes[i] = 0.75 + Math.random() * 1.15
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1))
  geo.setAttribute('aJitter', new THREE.BufferAttribute(jitters, 1))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))

  uniforms.uOrbitPhase.value = orbitPhase

  const mat = new THREE.ShaderMaterial({
    vertexShader: ORBIT_STREAM_VERT,
    fragmentShader: ORBIT_STREAM_FRAG,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  return new THREE.Points(geo, mat)
}

export default function IntelligenceCore({
  mode = 'idle',
  elevated = false,
  voiceAmpRef,
  className = '',
}: IntelligenceCoreProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const modeRef = useRef<CoreActivityMode>(mode)
  const elevatedRef = useRef<boolean>(elevated)

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    elevatedRef.current = elevated
  }, [elevated])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const initW = Math.max(200, mount.clientWidth || 900)
    const initH = Math.max(200, mount.clientHeight || 600)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(dpr)
    renderer.setSize(initW, initH)
    renderer.setClearColor(0x000000, 1)
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x000000)
    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 100)
    camera.position.set(0, 0, 5.1)

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.floor(initW * dpr),
      Math.floor(initH * dpr),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
      }
    )

    const postScene = new THREE.Scene()
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const postUniforms = {
      tScene: { value: renderTarget.texture },
      uResolution: { value: new THREE.Vector2(initW * dpr, initH * dpr) },
      uTime: { value: 0 },
      uActivity: { value: 0.15 },
    }
    const postGeo = new THREE.PlaneGeometry(2, 2)
    const postMat = new THREE.ShaderMaterial({
      vertexShader: PRISM_POST_VERT,
      fragmentShader: PRISM_POST_FRAG,
      uniforms: postUniforms,
      depthTest: false,
      depthWrite: false,
    })
    const postQuad = new THREE.Mesh(postGeo, postMat)
    postScene.add(postQuad)

    const rootGroup = new THREE.Group()
    scene.add(rootGroup)

    // 1. Frosted Dark-Silver Inner Core
    const coreGeo = new THREE.SphereGeometry(0.8, 96, 96)
    const coreUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 0.15 },
    }
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_SPHERE_VERT,
      fragmentShader: CORE_SPHERE_FRAG,
      uniforms: coreUniforms,
      transparent: true,
    })
    const coreMesh = new THREE.Mesh(coreGeo, coreMat)
    rootGroup.add(coreMesh)

    // 2. 18,000 Frosted Silver Micro-Grain Dust Points
    const grainCount = 18000
    const grainPos = new Float32Array(grainCount * 3)
    const grainSeed = new Float32Array(grainCount)
    const grainKind = new Float32Array(grainCount)

    for (let i = 0; i < grainCount; i++) {
      const isDust = i > grainCount * 0.72
      const r = isDust ? 0.84 + Math.random() * 0.34 : 0.77 + Math.random() * 0.07
      const theta = i * 2.399963229728653 + (Math.random() - 0.5) * 0.28
      const u = 1 - 2 * ((i + Math.random()) / grainCount)
      const phi = Math.acos(Math.max(-1, Math.min(1, u)))

      grainPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      grainPos[i * 3 + 1] = r * Math.cos(phi)
      grainPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      grainSeed[i] = Math.random()
      grainKind[i] = isDust ? 1.0 : 0.0
    }

    const grainGeo = new THREE.BufferGeometry()
    grainGeo.setAttribute('position', new THREE.BufferAttribute(grainPos, 3))
    grainGeo.setAttribute('aSeed', new THREE.BufferAttribute(grainSeed, 1))
    grainGeo.setAttribute('aKind', new THREE.BufferAttribute(grainKind, 1))

    const grainUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 0.15 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    }
    const grainMat = new THREE.ShaderMaterial({
      vertexShader: GRAIN_VERT,
      fragmentShader: GRAIN_FRAG,
      uniforms: grainUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const grainPoints = new THREE.Points(grainGeo, grainMat)
    rootGroup.add(grainPoints)

    // 3. Sculpted Organic Wave/Spike Petal Shells
    const spikeGeo = new THREE.IcosahedronGeometry(0.84, 5)
    const spikeUniforms1 = {
      uTime: { value: 0 },
      uActivity: { value: 0.15 },
      uLayerOffset: { value: 0.0 },
    }
    const spikeMat1 = new THREE.ShaderMaterial({
      vertexShader: SPIKE_SHELL_VERT,
      fragmentShader: SPIKE_SHELL_FRAG,
      uniforms: spikeUniforms1,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const spikeMesh1 = new THREE.Mesh(spikeGeo, spikeMat1)
    rootGroup.add(spikeMesh1)

    const spikeUniforms2 = {
      uTime: { value: 0 },
      uActivity: { value: 0.15 },
      uLayerOffset: { value: 1.75 },
    }
    const spikeMat2 = new THREE.ShaderMaterial({
      vertexShader: SPIKE_SHELL_VERT,
      fragmentShader: SPIKE_SHELL_FRAG,
      uniforms: spikeUniforms2,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const spikeMesh2 = new THREE.Mesh(spikeGeo, spikeMat2)
    spikeMesh2.rotation.set(0.9, 0.5, 0.4)
    rootGroup.add(spikeMesh2)

    // 4. Three Granular Frosted Dust Orbit Streams (matching sphere energy!)
    const orbitGroup = new THREE.Group()
    rootGroup.add(orbitGroup)

    const orbitUniforms1 = { uTime: { value: 0 }, uActivity: { value: 0.15 }, uOrbitPhase: { value: 0 } }
    const orbit1 = createParticleOrbitStream(1.76, 1.0, 2200, 0.0, orbitUniforms1)
    orbit1.rotation.set(0.45, 0.25, -0.48)
    orbitGroup.add(orbit1)

    const orbitUniforms2 = { uTime: { value: 0 }, uActivity: { value: 0.15 }, uOrbitPhase: { value: 2.1 } }
    const orbit2 = createParticleOrbitStream(1.9, 1.08, 2200, 2.1, orbitUniforms2)
    orbit2.rotation.set(-0.38, 0.42, 0.62)
    orbitGroup.add(orbit2)

    const orbitUniforms3 = { uTime: { value: 0 }, uActivity: { value: 0.15 }, uOrbitPhase: { value: 4.2 } }
    const orbit3 = createParticleOrbitStream(1.62, 0.92, 1800, 4.2, orbitUniforms3)
    orbit3.rotation.set(1.05, -0.3, 0.18)
    orbitGroup.add(orbit3)

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 }
    function handlePointerMove(e: PointerEvent) {
      const rect = mount?.getBoundingClientRect()
      if (!rect || !rect.width || !rect.height) return
      pointer.targetX = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.targetY = -(((e.clientY - rect.top) / rect.height) * 2 - 1)
    }
    window.addEventListener('pointermove', handlePointerMove)

    let animationFrame = 0
    let isActive = true
    let activity = 0.16
    let elevationMix = 0
    let flowTime = 0
    let lastPerf = performance.now() * 0.001

    function animate() {
      if (!isActive) return
      animationFrame = requestAnimationFrame(animate)

      const now = performance.now() * 0.001
      const dt = Math.min(0.05, Math.max(0.001, now - lastPerf))
      lastPerf = now

      const activeMode = modeRef.current
      const liveVoice = voiceAmpRef?.current ?? 0

      const baseTarget =
        activeMode === 'speaking'
          ? 0.78
          : activeMode === 'thinking'
            ? 0.68
            : activeMode === 'listening'
              ? 0.55
              : activeMode === 'typing'
                ? 0.34
                : 0.16

      const targetActivity = Math.max(baseTarget, liveVoice * 0.9)
      activity += (targetActivity - activity) * 0.038
      // Integrate flow phase smoothly via dt so speed breathes gently with zero snap/jerk
      flowTime += dt * (0.62 + activity * 0.36)
      elevationMix += ((elevatedRef.current ? 1 : 0) - elevationMix) * 0.045

      pointer.x += (pointer.targetX - pointer.x) * 0.035
      pointer.y += (pointer.targetY - pointer.y) * 0.035

      coreUniforms.uTime.value = flowTime
      coreUniforms.uActivity.value = activity

      grainUniforms.uTime.value = flowTime
      grainUniforms.uActivity.value = activity
      grainUniforms.uPointer.value.set(pointer.x, pointer.y)

      spikeUniforms1.uTime.value = flowTime
      spikeUniforms1.uActivity.value = activity
      spikeUniforms2.uTime.value = flowTime
      spikeUniforms2.uActivity.value = activity

      orbitUniforms1.uTime.value = flowTime
      orbitUniforms1.uActivity.value = activity
      orbitUniforms2.uTime.value = flowTime
      orbitUniforms2.uActivity.value = activity
      orbitUniforms3.uTime.value = flowTime
      orbitUniforms3.uActivity.value = activity

      postUniforms.uTime.value = flowTime
      postUniforms.uActivity.value = activity

      // Subtle living zero-gravity hover & breath
      const hoverFloat = Math.sin(flowTime * 0.95) * 0.035
      const breatheScale = 1 + Math.sin(flowTime * 1.1) * 0.022
      rootGroup.position.y = elevationMix * 0.46 + 0.12 + hoverFloat
      rootGroup.position.z = -elevationMix * 0.85
      rootGroup.scale.setScalar((1 - elevationMix * 0.12) * breatheScale)

      // Smooth alive orbital rotation without sudden jumps
      const rotRate = dt * (0.13 + activity * 0.08)
      grainPoints.rotation.y += rotRate * 0.85
      grainPoints.rotation.x = -pointer.y * 0.14

      spikeMesh1.rotation.y -= rotRate * 0.65
      spikeMesh2.rotation.y += rotRate * 0.56

      orbit1.rotation.z += dt * (0.095 + activity * 0.065)
      orbit2.rotation.z -= dt * (0.082 + activity * 0.055)
      orbit3.rotation.y += dt * (0.072 + activity * 0.048)
      orbitGroup.rotation.x = Math.sin(flowTime * 0.28) * 0.1 - pointer.y * 0.15
      orbitGroup.rotation.y = pointer.x * 0.18

      renderer.setRenderTarget(renderTarget)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(postScene, postCamera)
    }

    function resize() {
      if (!mount) return
      const width = mount.clientWidth
      const height = mount.clientHeight
      if (!width || !height) return
      const curDpr = Math.min(window.devicePixelRatio || 1, 2)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(curDpr)
      renderer.setSize(width, height)
      renderTarget.setSize(Math.floor(width * curDpr), Math.floor(height * curDpr))
      postUniforms.uResolution.value.set(width * curDpr, height * curDpr)
    }

    window.addEventListener('resize', resize)
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(mount)

    animate()

    return () => {
      isActive = false
      cancelAnimationFrame(animationFrame)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('resize', resize)
      resizeObserver.disconnect()

      renderTarget.dispose()
      postGeo.dispose()
      postMat.dispose()
      coreGeo.dispose()
      coreMat.dispose()
      grainGeo.dispose()
      grainMat.dispose()
      spikeGeo.dispose()
      spikeMat1.dispose()
      spikeMat2.dispose()
      orbit1.geometry.dispose()
      ;(orbit1.material as THREE.Material).dispose()
      orbit2.geometry.dispose()
      ;(orbit2.material as THREE.Material).dispose()
      orbit3.geometry.dispose()
      ;(orbit3.material as THREE.Material).dispose()

      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [voiceAmpRef])

  return <div className={`intelligence-core ${className}`} ref={mountRef} />
}
