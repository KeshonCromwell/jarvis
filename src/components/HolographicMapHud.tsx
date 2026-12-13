import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  Compass,
  Crosshair,
  Globe,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  Wind,
} from 'lucide-react'
import type { GeoPlace, RouteResult, WeatherTelemetry } from '../utils/liveIntel'

export type HudSpatialMode = 'core' | 'map' | 'globe'

interface HolographicMapHudProps {
  spatialMode: 'map' | 'globe'
  onSwitchMode: (mode: HudSpatialMode) => void
  focusPlace: GeoPlace
  route: RouteResult | null
  weather: WeatherTelemetry | null
  onSearchLocation: (query: string) => void
  onNavigateRoute: (fromQuery: string, toQuery: string) => void
  onLocateUser: () => void
  onFocusCoordinates?: (lat: number, lon: number) => void
}

const TILE_SIZE = 256

function projectWorld(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom)
  const x = ((lon + 180) / 360) * scale
  const sinLat = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)))
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  return { x, y }
}

function unprojectWorld(x: number, y: number, zoom: number): { lat: number; lon: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom)
  const lon = ((x / scale) * 360 - 180 + 540) % 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
  return {
    lat: Math.max(-85, Math.min(85, lat)),
    lon,
  }
}

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180)
  const theta = (lon + 180) * (Math.PI / 180)
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  )
}

function HoloEarthGlobe({
  focusPlace,
  route,
}: {
  focusPlace: GeoPlace
  route: RouteResult | null
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef(focusPlace)
  const routeRef = useRef(route)
  useEffect(() => {
    focusRef.current = focusPlace
    routeRef.current = route
  }, [focusPlace, route])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const scene = new THREE.Scene()
    const w = mount.clientWidth || 720
    const h = mount.clientHeight || 480
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100)
    camera.position.set(0, 0.25, 4.45)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h)
    mount.appendChild(renderer.domElement)

    const globeGroup = new THREE.Group()
    scene.add(globeGroup)

    // Core dark sphere for occlusion
    const innerGeo = new THREE.SphereGeometry(1.42, 42, 30)
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x04101d,
      transparent: true,
      opacity: 0.88,
    })
    globeGroup.add(new THREE.Mesh(innerGeo, innerMat))

    // Holographic wireframe lattice
    const wireGeo = new THREE.SphereGeometry(1.44, 32, 22)
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    })
    globeGroup.add(new THREE.Mesh(wireGeo, wireMat))

    // Equator + meridian scanning halo rings
    const ringGeo = new THREE.RingGeometry(1.74, 1.76, 96)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
    })
    const orbitRingA = new THREE.Mesh(ringGeo, ringMat)
    orbitRingA.rotation.x = Math.PI * 0.44
    orbitRingA.rotation.y = 0.2
    scene.add(orbitRingA)

    const orbitRingB = new THREE.Mesh(
      new THREE.RingGeometry(1.92, 1.935, 96),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
      })
    )
    orbitRingB.rotation.x = -Math.PI * 0.36
    orbitRingB.rotation.z = 0.35
    scene.add(orbitRingB)

    // Atmospheric Fibonacci dot field
    const dotCount = 1600
    const dotPos = new Float32Array(dotCount * 3)
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < dotCount; i++) {
      const y = 1 - (i / (dotCount - 1)) * 2
      const r = Math.sqrt(Math.max(0, 1 - y * y))
      const theta = golden * i
      dotPos[i * 3] = Math.cos(theta) * r * 1.46
      dotPos[i * 3 + 1] = y * 1.46
      dotPos[i * 3 + 2] = Math.sin(theta) * r * 1.46
    }
    const dotGeo = new THREE.BufferGeometry()
    dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3))
    const dotMat = new THREE.PointsMaterial({
      color: 0x67e8f9,
      size: 0.028,
      transparent: true,
      opacity: 0.72,
    })
    globeGroup.add(new THREE.Points(dotGeo, dotMat))

    // Dynamic markers + route arc group
    const overlayGroup = new THREE.Group()
    globeGroup.add(overlayGroup)

    const disposeOverlay = () => {
      while (overlayGroup.children.length > 0) {
        const child = overlayGroup.children.pop()
        if (!child) continue
        if ('geometry' in child && child.geometry instanceof THREE.BufferGeometry) {
          child.geometry.dispose()
        }
        if ('material' in child && child.material instanceof THREE.Material) {
          child.material.dispose()
        }
      }
    }

    let lastPinKey = ''
    let targetRotY = -((focusPlace.lon + 90) * Math.PI) / 180
    let targetRotX = (focusPlace.lat * Math.PI) / 180 * 0.65
    let dragging = false
    let prevPointer = { x: 0, y: 0 }

    const syncMarkers = () => {
      const fp = focusRef.current
      const rt = routeRef.current
      const key = `${fp.lat.toFixed(3)},${fp.lon.toFixed(3)}|${rt ? `${rt.origin.name}->${rt.destination.name}` : ''}`
      if (key === lastPinKey) return
      lastPinKey = key
      disposeOverlay()

      const addPin = (lat: number, lon: number, colorHex: number, scale = 1) => {
        const p = latLonToVec3(lat, lon, 1.48)
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.042 * scale, 16, 16),
          new THREE.MeshBasicMaterial({ color: colorHex })
        )
        mesh.position.copy(p)
        overlayGroup.add(mesh)

        const spike = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.002, 0.22 * scale, 8),
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.75 })
        )
        const normal = p.clone().normalize()
        spike.position.copy(normal.clone().multiplyScalar(1.56))
        spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)
        overlayGroup.add(spike)
      }

      if (rt) {
        addPin(rt.origin.lat, rt.origin.lon, 0x34d399, 0.95)
        addPin(rt.destination.lat, rt.destination.lon, 0x22d3ee, 1.15)

        const pts: THREE.Vector3[] = []
        const vStart = latLonToVec3(rt.origin.lat, rt.origin.lon, 1.48).normalize()
        const vEnd = latLonToVec3(rt.destination.lat, rt.destination.lon, 1.48).normalize()
        const steps = 48
        for (let i = 0; i <= steps; i++) {
          const t = i / steps
          const interp = vStart.clone().lerp(vEnd, t).normalize()
          const arch = 1.48 + Math.sin(t * Math.PI) * 0.24
          pts.push(interp.multiplyScalar(arch))
        }
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts)
        const lineMat = new THREE.LineBasicMaterial({ color: 0x67e8f9 })
        overlayGroup.add(new THREE.Line(lineGeo, lineMat))
      } else {
        addPin(fp.lat, fp.lon, 0x22d3ee, 1.15)
      }

      targetRotY = -((fp.lon + 90) * Math.PI) / 180
      targetRotX = Math.max(-0.9, Math.min(0.9, (fp.lat * Math.PI) / 180 * 0.7))
    }

    const onDown = (e: PointerEvent) => {
      dragging = true
      prevPointer = { x: e.clientX, y: e.clientY }
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - prevPointer.x
      const dy = e.clientY - prevPointer.y
      prevPointer = { x: e.clientX, y: e.clientY }
      targetRotY += dx * 0.008
      targetRotX = Math.max(-1.1, Math.min(1.1, targetRotX + dy * 0.008))
    }
    const onUp = () => {
      dragging = false
    }

    renderer.domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)

    let rafId = 0
    let active = true
    const tick = () => {
      if (!active) return
      rafId = requestAnimationFrame(tick)
      syncMarkers()
      if (!dragging) {
        targetRotY += 0.0012
      }
      globeGroup.rotation.y += (targetRotY - globeGroup.rotation.y) * 0.07
      globeGroup.rotation.x += (targetRotX - globeGroup.rotation.x) * 0.07
      orbitRingA.rotation.z += 0.0025
      orbitRingB.rotation.z -= 0.0018
      renderer.render(scene, camera)
    }
    tick()

    const handleResize = () => {
      if (!mount) return
      const width = mount.clientWidth || 720
      const height = mount.clientHeight || 480
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    }
    const ro = new ResizeObserver(handleResize)
    ro.observe(mount)

    return () => {
      active = false
      cancelAnimationFrame(rafId)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      disposeOverlay()
      innerGeo.dispose()
      innerMat.dispose()
      wireGeo.dispose()
      wireMat.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      orbitRingB.geometry.dispose()
      ;(orbitRingB.material as THREE.Material).dispose()
      dotGeo.dispose()
      dotMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
    }
  }, [focusPlace, route])

  return <div ref={mountRef} className="holo-globe-canvas" />
}

export default function HolographicMapHud({
  spatialMode,
  onSwitchMode,
  focusPlace,
  route,
  weather,
  onSearchLocation,
  onNavigateRoute,
  onLocateUser,
  onFocusCoordinates,
}: HolographicMapHudProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const focusKey = `${focusPlace.lat.toFixed(4)},${focusPlace.lon.toFixed(4)},${route ? `${route.origin.name}->${route.destination.name}` : ''}`
  const [syncedFocusKey, setSyncedFocusKey] = useState(focusKey)
  const [viewCenter, setViewCenter] = useState<{ lat: number; lon: number }>({
    lat: focusPlace.lat,
    lon: focusPlace.lon,
  })
  const [zoom, setZoom] = useState<number>(11)
  if (focusKey !== syncedFocusKey) {
    setSyncedFocusKey(focusKey)
    setViewCenter({ lat: focusPlace.lat, lon: focusPlace.lon })
    setZoom(route ? 9 : 11)
  }
  const [viewSize, setViewSize] = useState<{ w: number; h: number }>({ w: 800, h: 520 })
  const [searchDraft, setSearchDraft] = useState('')
  const [routeModeOpen, setRouteModeOpen] = useState(false)
  const [routeFromDraft, setRouteFromDraft] = useState('')
  const [routeToDraft, setRouteToDraft] = useState('')

  const dragRef = useRef<{ active: boolean; startX: number; startY: number; worldX: number; worldY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    worldX: 0,
    worldY: 0,
  })

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const updateSize = () => {
      setViewSize({
        w: Math.max(300, el.clientWidth),
        h: Math.max(260, el.clientHeight),
      })
    }
    updateSize()
    const ro = new ResizeObserver(updateSize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [spatialMode])

  const tiles = useMemo(() => {
    const center = projectWorld(viewCenter.lat, viewCenter.lon, zoom)
    const numTiles = Math.pow(2, zoom)
    const minTx = Math.floor((center.x - viewSize.w / 2) / TILE_SIZE) - 1
    const maxTx = Math.floor((center.x + viewSize.w / 2) / TILE_SIZE) + 1
    const minTy = Math.floor((center.y - viewSize.h / 2) / TILE_SIZE) - 1
    const maxTy = Math.floor((center.y + viewSize.h / 2) / TILE_SIZE) + 1

    const list: Array<{ key: string; url: string; fallbackUrl: string; left: number; top: number }> = []
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty >= numTiles) continue
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles
        const left = viewSize.w / 2 + (tx * TILE_SIZE - center.x)
        const top = viewSize.h / 2 + (ty * TILE_SIZE - center.y)
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${zoom}/${ty}/${wrappedX}`,
          fallbackUrl: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          left,
          top,
        })
      }
    }
    return { center, list }
  }, [viewCenter.lat, viewCenter.lon, zoom, viewSize.w, viewSize.h])

  function projectToScreen(lat: number, lon: number): { x: number; y: number } {
    const pt = projectWorld(lat, lon, zoom)
    return {
      x: viewSize.w / 2 + (pt.x - tiles.center.x),
      y: viewSize.h / 2 + (pt.y - tiles.center.y),
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button, input, form')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      worldX: tiles.center.x,
      worldY: tiles.center.y,
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return
    const dx = e.clientX - dragRef.current.startX
    const dy = e.clientY - dragRef.current.startY
    const next = unprojectWorld(dragRef.current.worldX - dx, dragRef.current.worldY - dy, zoom)
    setViewCenter(next)
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return
    const moved = Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY)
    dragRef.current.active = false
    if (moved < 4 && onFocusCoordinates && viewportRef.current) {
      const rect = viewportRef.current.getBoundingClientRect()
      const clickDx = e.clientX - rect.left - viewSize.w / 2
      const clickDy = e.clientY - rect.top - viewSize.h / 2
      const clicked = unprojectWorld(tiles.center.x + clickDx, tiles.center.y + clickDy, zoom)
      onFocusCoordinates(clicked.lat, clicked.lon)
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault()
    setZoom((z) => Math.max(3, Math.min(16, e.deltaY < 0 ? z + 1 : z - 1)))
  }

  const focusScreen = projectToScreen(focusPlace.lat, focusPlace.lon)
  const routeSvgPath = useMemo(() => {
    if (!route || route.coordinates.length < 2) return ''
    return route.coordinates
      .map(([lat, lon], idx) => {
        const pt = projectToScreen(lat, lon)
        return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
      })
      .join(' ')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, tiles.center.x, tiles.center.y, zoom, viewSize.w, viewSize.h])

  return (
    <div className="holo-map-shell" aria-label="Holographic Tactical Map HUD">
      {/* Top Floating Search & Navigation Controls */}
      <div className="holo-map-toolbar">
        <form
          className="holo-map-search-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (routeModeOpen) {
              if (routeToDraft.trim()) {
                onNavigateRoute(routeFromDraft.trim() || focusPlace.displayName, routeToDraft.trim())
              }
            } else if (searchDraft.trim()) {
              onSearchLocation(searchDraft.trim())
            }
          }}
        >
          {!routeModeOpen ? (
            <>
              <Search size={13} className="holo-map-search-icon" />
              <input
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Fly to city, address, or landmark..."
                aria-label="Search map location"
              />
              <button type="submit" className="holo-map-btn primary">
                Locate
              </button>
            </>
          ) : (
            <>
              <Navigation size={13} className="holo-map-search-icon" />
              <input
                value={routeFromDraft}
                onChange={(e) => setRouteFromDraft(e.target.value)}
                placeholder={`From (${focusPlace.name})`}
                aria-label="Route origin"
                style={{ maxWidth: '140px' }}
              />
              <input
                value={routeToDraft}
                onChange={(e) => setRouteToDraft(e.target.value)}
                placeholder="Destination city or place..."
                aria-label="Route destination"
              />
              <button type="submit" className="holo-map-btn primary">
                Route
              </button>
            </>
          )}

          <button
            type="button"
            className={`holo-map-btn ${routeModeOpen ? 'active' : ''}`}
            onClick={() => setRouteModeOpen((v) => !v)}
            title="Toggle point-to-point navigation route"
          >
            <Navigation size={12} />
            {routeModeOpen ? 'Search' : 'Navigate'}
          </button>
        </form>

        <div className="holo-map-actions">
          <button
            type="button"
            className="holo-map-btn"
            onClick={onLocateUser}
            title="Lock onto current GPS location"
          >
            <Crosshair size={12} />
            Locate Me
          </button>
          <button
            type="button"
            className={`holo-map-btn ${spatialMode === 'globe' ? 'active' : ''}`}
            onClick={() => onSwitchMode(spatialMode === 'globe' ? 'map' : 'globe')}
          >
            {spatialMode === 'globe' ? <Layers size={12} /> : <Globe size={12} />}
            {spatialMode === 'globe' ? 'Street Radar' : '3D Globe'}
          </button>
        </div>
      </div>

      {/* Main Spatial Canvas: Street Tactical Map OR 3D Holographic Earth */}
      {spatialMode === 'globe' ? (
        <div className="holo-map-viewport">
          <HoloEarthGlobe focusPlace={focusPlace} route={route} />
          <div className="holo-map-grid-overlay" aria-hidden="true" />
        </div>
      ) : (
        <div
          ref={viewportRef}
          className="holo-map-viewport interactive"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
        >
          <div className="holo-tile-layer" aria-hidden="true">
            {tiles.list.map((t) => (
              <img
                key={t.key}
                src={t.url}
                alt=""
                draggable={false}
                className="holo-tile-img"
                style={{ left: `${t.left}px`, top: `${t.top}px` }}
                onError={(e) => {
                  const img = e.currentTarget
                  if (!img.dataset.fallback) {
                    img.dataset.fallback = '1'
                    img.className = 'holo-tile-img inverted-osm'
                    img.src = t.fallbackUrl
                  }
                }}
              />
            ))}
          </div>

          <div className="holo-map-grid-overlay" aria-hidden="true" />

          {/* Vector Route + Target Markers */}
          <svg
            className="holo-map-svg"
            viewBox={`0 0 ${viewSize.w} ${viewSize.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {routeSvgPath && (
              <>
                <path
                  d={routeSvgPath}
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.35)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={routeSvgPath}
                  fill="none"
                  stroke="#67e8f9"
                  strokeWidth="2.5"
                  strokeDasharray="7 5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}
          </svg>

          {/* Active Location Radar Pin */}
          <div
            className="holo-target-pin"
            style={{
              left: `${focusScreen.x}px`,
              top: `${focusScreen.y}px`,
            }}
          >
            <span className="holo-pin-ring" />
            <span className="holo-pin-core" />
            <span className="holo-pin-label">
              <MapPin size={10} />
              {focusPlace.name}
            </span>
          </div>

          {/* Right Zoom Controls */}
          <div className="holo-zoom-stack">
            <button
              type="button"
              className="holo-zoom-btn"
              onClick={() => setZoom((z) => Math.min(16, z + 1))}
              aria-label="Zoom in"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className="holo-zoom-btn"
              onClick={() => setZoom((z) => Math.max(3, z - 1))}
              aria-label="Zoom out"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="holo-zoom-btn"
              onClick={() => {
                setViewCenter({ lat: focusPlace.lat, lon: focusPlace.lon })
                setZoom(11)
              }}
              aria-label="Center on target"
              title="Center on target"
            >
              <Compass size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Spatial Readout Strip */}
      <div className="holo-map-footer">
        <div className="holo-telemetry-chip">
          <MapPin size={11} />
          <span>{focusPlace.displayName}</span>
          <span className="holo-coords tabular">
            {focusPlace.lat.toFixed(3)}°, {focusPlace.lon.toFixed(3)}°
          </span>
        </div>

        {weather && (
          <div className="holo-telemetry-chip">
            <Wind size={11} />
            <span>
              {weather.temperatureF}°F · {weather.condition} · {weather.windMph} mph
            </span>
            {weather.tideHint && <span className="holo-coords">· {weather.tideHint}</span>}
          </div>
        )}

        {route && (
          <div className="holo-telemetry-chip highlight">
            <Navigation size={11} />
            <span>
              {route.origin.name} → {route.destination.name} ·{' '}
              <strong>{route.distanceMiles} mi</strong> (~{route.durationMinutes} min)
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
