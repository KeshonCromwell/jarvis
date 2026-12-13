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
// PASS 1: INNER RADIANT NUCLEUS SPHERE
// ============================================================================
const NUCLEUS_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float pulse = 1.0 + 0.045 * sin(uTime * 2.2) * (0.4 + uActivity * 1.6);
    vec3 p = position * pulse;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`

const NUCLEUS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    float core = pow(ndotv, 1.4);
    float rim = pow(1.0 - ndotv, 2.2);
    float shimmer = 0.92 + 0.08 * sin(uTime * 4.0);

    vec3 innerCol = vec3(0.86, 0.91, 0.97) * (0.28 + uActivity * 0.48) * core;
    vec3 rimCol = vec3(0.72, 0.86, 0.98) * (0.45 + uActivity * 0.55) * rim;
    float alpha = clamp((core * 0.58 + rim * 0.72) * shimmer, 0.0, 0.92);

    gl_FragColor = vec4(innerCol + rimCol, alpha);
  }
`

// ============================================================================
// PASS 2: AUDIO-REACTIVE HOLOGRAPHIC GEODESIC WIREFRAME SHELL
// ============================================================================
const LATTICE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;

  varying float vEnergy;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec3 p = position;
    float harmonic =
      sin(p.x * 5.2 + uTime * 2.3) *
      cos(p.y * 4.8 - uTime * 1.9) *
      sin(p.z * 5.0 + uTime * 1.6);

    float disp = harmonic * (0.014 + uActivity * 0.105);
    p += normalize(p) * disp;

    vEnergy = clamp(abs(harmonic) * (0.45 + uActivity * 1.15), 0.0, 1.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`

const LATTICE_FRAG = /* glsl */ `
  uniform float uActivity;

  varying float vEnergy;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 1.3);

    vec3 baseCol = mix(vec3(0.68, 0.76, 0.86), vec3(0.96, 0.99, 1.0), vEnergy);
    float alpha = (0.16 + fresnel * 0.34 + vEnergy * 0.24) * (0.75 + uActivity * 0.55);
    gl_FragColor = vec4(baseCol, clamp(alpha, 0.0, 0.78));
  }
`

// ============================================================================
// PASS 3: FINE QUANTUM STARDUST NODES ORBITING SPHERE
// ============================================================================
const NODES_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform vec2 uPointer;

  attribute float aSeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float t = uTime * 0.65;
    float wave = sin(p.x * 4.1 + t + aSeed * 6.283) * cos(p.y * 3.7 - t * 0.8);
    p += normalize(p + 0.0001) * wave * (0.025 + uActivity * 0.14);
    p.x += uPointer.x * 0.04;
    p.y += uPointer.y * 0.04;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float dist = max(1.4, -mv.z);
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + aSeed * 31.4);
    vAlpha = twinkle * (0.38 + uActivity * 0.52);
    gl_PointSize = clamp(((1.35 + aSeed * 1.45) * 4.8) / dist, 1.0, 3.8);
  }
`

const NODES_FRAG = /* glsl */ `
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.05, d) * vAlpha;
    gl_FragColor = vec4(vec3(0.90, 0.95, 1.0), a);
  }
`

// ============================================================================
// PASS 4: CLEAN FINAL COMPOSITE WITH GENTLE HOLOGRAPHIC HALO
// ============================================================================
const COMPOSITE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uResolution;
  uniform float uActivity;

  varying vec2 vUv;

  void main() {
    vec4 base = texture2D(tScene, vUv);
    vec2 px = 1.0 / max(uResolution, vec2(1.0));

    vec4 halo = vec4(0.0);
    float r = 2.6 + uActivity * 2.4;
    halo += texture2D(tScene, vUv + vec2(-r, 0.0) * px) * 0.18;
    halo += texture2D(tScene, vUv + vec2(r, 0.0) * px) * 0.18;
    halo += texture2D(tScene, vUv + vec2(0.0, -r) * px) * 0.18;
    halo += texture2D(tScene, vUv + vec2(0.0, r) * px) * 0.18;
    halo += texture2D(tScene, vUv + vec2(-r, -r) * px * 0.7) * 0.07;
    halo += texture2D(tScene, vUv + vec2(r, r) * px * 0.7) * 0.07;
    halo += texture2D(tScene, vUv + vec2(-r, r) * px * 0.7) * 0.07;
    halo += texture2D(tScene, vUv + vec2(r, -r) * px * 0.7) * 0.07;

    vec3 combined = base.rgb + halo.rgb * (0.28 + uActivity * 0.34);
    float alpha = clamp(max(base.a, halo.a * 0.55), 0.0, 1.0);
    gl_FragColor = vec4(combined, alpha);
  }
`

function buildSegmentedRing(
  innerR: number,
  outerR: number,
  arcs: Array<{ start: number; length: number }>,
  opacity: number,
  colorHex = 0xdbeafe
): THREE.Group {
  const group = new THREE.Group()
  for (const arc of arcs) {
    const geo = new THREE.RingGeometry(innerR, outerR, 64, 1, arc.start, arc.length)
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    group.add(new THREE.Mesh(geo, mat))
  }
  return group
}

function buildRadialTicksRing(radius: number, count: number, length: number, opacity: number): THREE.LineSegments {
  const pts: number[] = []
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2
    const inner = radius
    const outer = radius + (i % 4 === 0 ? length * 1.65 : length)
    pts.push(
      Math.cos(theta) * inner,
      Math.sin(theta) * inner,
      0,
      Math.cos(theta) * outer,
      Math.sin(theta) * outer,
      0
    )
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  const mat = new THREE.LineBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  return new THREE.LineSegments(geo, mat)
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry) {
      obj.geometry.dispose()
    }
    if ('material' in obj) {
      const m = obj.material
      if (Array.isArray(m)) m.forEach((x) => x.dispose())
      else if (m instanceof THREE.Material) m.dispose()
    }
  })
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

    const initW = mount.clientWidth || 720
    const initH = mount.clientHeight || 520
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 100)
    camera.position.set(0, 0.05, 5.45)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(dpr)
    renderer.setSize(initW, initH)
    renderer.setClearColor(0x000000, 0)
    mount.appendChild(renderer.domElement)

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(initW * dpr)),
      Math.max(1, Math.floor(initH * dpr)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
      }
    )

    const postScene = new THREE.Scene()
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const postUniforms = {
      tScene: { value: renderTarget.texture },
      uResolution: { value: new THREE.Vector2(initW * dpr, initH * dpr) },
      uActivity: { value: 0.16 },
    }
    const postGeo = new THREE.PlaneGeometry(2, 2)
    const postMat = new THREE.ShaderMaterial({
      vertexShader: COMPOSITE_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: postUniforms,
      transparent: true,
    })
    postScene.add(new THREE.Mesh(postGeo, postMat))

    const rootGroup = new THREE.Group()
    scene.add(rootGroup)

    // 1. Inner Pulsing Energy Nucleus
    const nucleusGeo = new THREE.SphereGeometry(0.56, 48, 36)
    const nucleusUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 0.16 },
    }
    const nucleusMat = new THREE.ShaderMaterial({
      vertexShader: NUCLEUS_VERT,
      fragmentShader: NUCLEUS_FRAG,
      uniforms: nucleusUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const nucleusMesh = new THREE.Mesh(nucleusGeo, nucleusMat)
    rootGroup.add(nucleusMesh)

    // 2. Crisp Holographic Geodesic Neural Lattice (wireframe + energy wave)
    const latticeGeo = new THREE.IcosahedronGeometry(0.92, 4)
    const latticeUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 0.16 },
    }
    const latticeMat = new THREE.ShaderMaterial({
      vertexShader: LATTICE_VERT,
      fragmentShader: LATTICE_FRAG,
      uniforms: latticeUniforms,
      wireframe: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const latticeMesh = new THREE.Mesh(latticeGeo, latticeMat)
    rootGroup.add(latticeMesh)

    // Secondary counter-rotating geodesic wireframe
    const innerLatticeGeo = new THREE.IcosahedronGeometry(0.73, 2)
    const innerLatticeMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const innerLattice = new THREE.Mesh(innerLatticeGeo, innerLatticeMat)
    rootGroup.add(innerLattice)

    // 3. 4,200 Quantum Stardust Nodes
    const nodeCount = 4200
    const nodePos = new Float32Array(nodeCount * 3)
    const nodeSeed = new Float32Array(nodeCount)
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < nodeCount; i++) {
      const y = 1 - (i / (nodeCount - 1)) * 2
      const r = Math.sqrt(Math.max(0, 1 - y * y))
      const theta = golden * i
      const rad = 0.88 + (i % 7) * 0.032
      nodePos[i * 3] = Math.cos(theta) * r * rad
      nodePos[i * 3 + 1] = y * rad
      nodePos[i * 3 + 2] = Math.sin(theta) * r * rad
      nodeSeed[i] = ((i * 7919) % 1000) / 1000
    }
    const nodesGeo = new THREE.BufferGeometry()
    nodesGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3))
    nodesGeo.setAttribute('aSeed', new THREE.BufferAttribute(nodeSeed, 1))
    const nodesUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 0.16 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    }
    const nodesMat = new THREE.ShaderMaterial({
      vertexShader: NODES_VERT,
      fragmentShader: NODES_FRAG,
      uniforms: nodesUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const nodePoints = new THREE.Points(nodesGeo, nodesMat)
    rootGroup.add(nodePoints)

    // 4. Multi-Axis Gyroscope HUD Rings (Iconic Stark Orb Signature)
    const gyroGroup = new THREE.Group()
    rootGroup.add(gyroGroup)

    const ringA = buildSegmentedRing(
      1.14,
      1.165,
      [
        { start: 0, length: 1.9 },
        { start: 2.35, length: 1.4 },
        { start: 4.15, length: 1.75 },
      ],
      0.52,
      0xf1f5f9
    )
    ringA.rotation.set(0.55, 0.2, 0.1)
    gyroGroup.add(ringA)

    const ringB = buildSegmentedRing(
      1.31,
      1.33,
      [
        { start: 0.4, length: 2.4 },
        { start: 3.3, length: 2.2 },
      ],
      0.38,
      0xcbd5e1
    )
    ringB.rotation.set(-0.62, 0.45, -0.3)
    gyroGroup.add(ringB)

    const tickRing = buildRadialTicksRing(1.44, 72, 0.045, 0.34)
    tickRing.rotation.set(0.28, -0.35, 0)
    gyroGroup.add(tickRing)

    const ringC = buildSegmentedRing(
      1.58,
      1.596,
      [
        { start: 0.2, length: 1.2 },
        { start: 1.8, length: 1.1 },
        { start: 3.35, length: 1.35 },
        { start: 5.05, length: 0.9 },
      ],
      0.34,
      0xe2e8f0
    )
    ringC.rotation.set(1.12, -0.18, 0.4)
    gyroGroup.add(ringC)

    // Fine outer equatorial halo arc
    const ringOuter = buildSegmentedRing(
      1.78,
      1.792,
      [
        { start: 0, length: Math.PI * 0.72 },
        { start: Math.PI, length: Math.PI * 0.72 },
      ],
      0.24,
      0x94a3b8
    )
    ringOuter.rotation.set(-0.22, 0.15, 0.2)
    gyroGroup.add(ringOuter)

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
          ? 0.85
          : activeMode === 'thinking'
            ? 0.72
            : activeMode === 'listening'
              ? 0.62
              : activeMode === 'typing'
                ? 0.36
                : 0.16

      const targetActivity = Math.max(baseTarget, liveVoice * 0.95)
      activity += (targetActivity - activity) * 0.06
      flowTime += dt * (0.68 + activity * 0.95)
      elevationMix += ((elevatedRef.current ? 1 : 0) - elevationMix) * 0.06

      pointer.x += (pointer.targetX - pointer.x) * 0.04
      pointer.y += (pointer.targetY - pointer.y) * 0.04

      nucleusUniforms.uTime.value = flowTime
      nucleusUniforms.uActivity.value = activity

      latticeUniforms.uTime.value = flowTime
      latticeUniforms.uActivity.value = activity

      nodesUniforms.uTime.value = flowTime
      nodesUniforms.uActivity.value = activity
      nodesUniforms.uPointer.value.set(pointer.x, pointer.y)

      postUniforms.uActivity.value = activity

      const breatheScale = 1 + Math.sin(flowTime * 1.4) * (0.018 + activity * 0.03)
      rootGroup.position.y = elevationMix * 0.25 + Math.sin(flowTime * 0.9) * 0.028
      rootGroup.scale.setScalar((1 - elevationMix * 0.08) * breatheScale)

      const spinRate = dt * (0.22 + activity * 0.62)
      latticeMesh.rotation.y += spinRate * 0.75
      latticeMesh.rotation.x += spinRate * 0.24
      innerLattice.rotation.y -= spinRate * 0.95
      innerLattice.rotation.z += spinRate * 0.32
      nodePoints.rotation.y += spinRate * 0.48

      ringA.rotation.z += dt * (0.34 + activity * 0.9)
      ringB.rotation.z -= dt * (0.28 + activity * 0.75)
      ringB.rotation.x += dt * (0.12 + activity * 0.32)
      tickRing.rotation.z += dt * (0.14 + activity * 0.42)
      ringC.rotation.z += dt * (0.24 + activity * 0.68)
      ringC.rotation.y -= dt * (0.16 + activity * 0.35)
      ringOuter.rotation.z -= dt * (0.12 + activity * 0.28)

      gyroGroup.rotation.x = -pointer.y * 0.16
      gyroGroup.rotation.y = pointer.x * 0.18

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
      disposeGroup(rootGroup)
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [voiceAmpRef])

  return <div className={`intelligence-core ${className}`} ref={mountRef} />
}
