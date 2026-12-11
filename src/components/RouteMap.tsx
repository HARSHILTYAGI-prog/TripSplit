import { useEffect, useMemo, useRef, useState } from 'react'
import { divIcon, latLngBounds, type LatLngExpression, type LatLngTuple } from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { Play, RotateCcw, Square } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import type { Stop } from '../types/database'
import { haversineDistanceKm, sortStops } from '../utils/route'

function FitBounds({ stops }: { stops: Stop[] }) {
  const map = useMap()
  const points = useMemo(
    () =>
      stops
        .filter(stop => typeof stop.lat === 'number' && typeof stop.lng === 'number')
        .map(stop => [stop.lat as number, stop.lng as number] as LatLngExpression),
    [stops],
  )

  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 12)
    else if (points.length > 1) map.fitBounds(latLngBounds(points), { padding: [32, 32], maxZoom: 13 })
  }, [map, points])

  return null
}

function MapClickTrigger({ onPlay, draggingRef }: { onPlay: () => void; draggingRef: { current: boolean } }) {
  useMapEvents({
    movestart: () => {
      draggingRef.current = true
    },
    moveend: () => {
      window.setTimeout(() => {
        draggingRef.current = false
      }, 180)
    },
    click: event => {
      const target = event.originalEvent?.target
      if (target instanceof Element && target.closest('.leaflet-control')) return
      if (!draggingRef.current) onPlay()
    },
  })
  return null
}

export default function RouteMap({ stops }: { stops: Stop[] }) {
  const positioned = useMemo(
    () => sortStops(stops).filter(stop => typeof stop.lat === 'number' && typeof stop.lng === 'number'),
    [stops],
  )

  if (positioned.length === 0) {
    return (
      <div className="grid h-[320px] place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm font-medium text-slate-600">
        No stop coordinates yet
      </div>
    )
  }

  const routeKey = positioned.map(stop => `${stop.id}:${stop.position}:${stop.lat}:${stop.lng}`).join('|')
  return <RouteMapCanvas key={routeKey} positioned={positioned} />
}

function RouteMapCanvas({ positioned }: { positioned: Stop[] }) {
  const positions = useMemo<LatLngTuple[]>(
    () => positioned.map(stop => [stop.lat as number, stop.lng as number]),
    [positioned],
  )
  const canAnimate = positioned.length >= 2

  const [progressPositions, setProgressPositions] = useState<LatLngTuple[]>(() => (positions.length ? [positions[0]] : []))
  const [movingPosition, setMovingPosition] = useState<LatLngTuple | null>(() => positions[0] ?? null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [finished, setFinished] = useState(false)
  const [status, setStatus] = useState(() => (positions.length >= 2 ? 'Route ready' : 'Add at least two stops'))

  const rafRef = useRef<number | null>(null)
  const pauseRef = useRef<number | null>(null)
  const generationRef = useRef(0)
  const draggingRef = useRef(false)

  const clearTimers = () => {
    generationRef.current += 1
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    if (pauseRef.current !== null) window.clearTimeout(pauseRef.current)
    rafRef.current = null
    pauseRef.current = null
  }

  useEffect(() => clearTimers, [])

  const stopAnimation = () => {
    clearTimers()
    setPlaying(false)
    setFinished(false)
    setProgressPositions(positions.length ? [positions[0]] : [])
    setMovingPosition(positions[0] ?? null)
    setActiveIndex(0)
    setStatus(positions.length >= 2 ? 'Route ready' : 'Add at least two stops')
  }

  const startAnimation = () => {
    if (!canAnimate) return
    clearTimers()
    const generation = generationRef.current
    setFinished(false)
    setPlaying(true)

    const wait = (duration: number) =>
      new Promise<void>(resolve => {
        pauseRef.current = window.setTimeout(() => {
          pauseRef.current = null
          resolve()
        }, duration)
      })

    const animateLeg = (legIndex: number, from: LatLngTuple, to: LatLngTuple, distanceKm: number) =>
      new Promise<void>(resolve => {
        const duration = Math.max(900, Math.min(2600, 900 + distanceKm * 130))
        const startedAt = performance.now()
        const ease = (raw: number) => (raw < 0.5 ? 2 * raw * raw : 1 - ((-2 * raw + 2) ** 2) / 2)

        const frame = (now: number) => {
          if (generationRef.current !== generation) {
            resolve()
            return
          }
          const raw = Math.min(1, (now - startedAt) / duration)
          const t = ease(raw)
          const current: LatLngTuple = [
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t,
          ]
          setMovingPosition(current)
          setProgressPositions([...positions.slice(0, legIndex + 1), current])

          if (raw < 1) {
            rafRef.current = requestAnimationFrame(frame)
          } else {
            rafRef.current = null
            resolve()
          }
        }
        rafRef.current = requestAnimationFrame(frame)
      })

    void (async () => {
      setProgressPositions([positions[0]])
      setMovingPosition(positions[0])

      for (let index = 0; index < positions.length - 1; index++) {
        if (generationRef.current !== generation) return
        setActiveIndex(index)
        setStatus(`${index + 1}/${positions.length - 1} • ${positioned[index].name} → ${positioned[index + 1].name}`)

        await animateLeg(
          index,
          positions[index],
          positions[index + 1],
          haversineDistanceKm(positions[index], positions[index + 1]),
        )
        if (generationRef.current !== generation) return

        setProgressPositions(positions.slice(0, index + 2))
        setMovingPosition(positions[index + 1])
        setActiveIndex(index + 1)
        await wait(320)
      }

      if (generationRef.current !== generation) return
      setProgressPositions(positions)
      setMovingPosition(positions[positions.length - 1])
      setStatus(`Arrived at ${positioned[positioned.length - 1].name}`)
      setFinished(true)
      setPlaying(false)
    })()
  }

  const markerIcon = movingPosition
    ? divIcon({
        className: 'tripsplit-travel-marker',
        html: '<div style="width:18px;height:18px;border-radius:50%;background:#14b8a6;border:3px solid white;box-shadow:0 0 0 6px rgba(20,184,166,.22),0 4px 12px rgba(15,23,42,.45)"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      })
    : null

  const playbackLabel = playing ? 'Stop route animation' : finished ? 'Replay route animation' : 'Play route animation'

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm">
      <MapContainer center={positions[0]} zoom={10} scrollWheelZoom className="h-[420px] w-full" aria-label="Trip route map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline positions={positions} pathOptions={{ color: '#94a3b8', weight: 4, opacity: 0.5, dashArray: '8 10' }} />
        {progressPositions.length > 1 && (
          <Polyline positions={progressPositions} pathOptions={{ color: '#14b8a6', weight: 6, opacity: 1 }} />
        )}

        {positioned.map((stop, index) => {
          const active = index === activeIndex && playing
          const icon = divIcon({
            className: 'tripsplit-marker',
            html: `<div style="display:grid;width:34px;height:34px;place-items:center;border-radius:50%;background:${active ? '#14b8a6' : '#0f766e'};color:white;border:3px solid white;box-shadow:${active ? '0 0 0 8px rgba(20,184,166,.22),0 2px 8px rgba(15,23,42,.35)' : '0 2px 8px rgba(15,23,42,.35)'};font-weight:800;font-size:13px">${index + 1}</div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 17],
          })
          return <Marker key={stop.id} position={[stop.lat as number, stop.lng as number]} icon={icon} title={stop.name} />
        })}

        {movingPosition && markerIcon && <Marker position={movingPosition} icon={markerIcon} zIndexOffset={1000} />}
        <FitBounds stops={positioned} />
        <MapClickTrigger onPlay={startAnimation} draggingRef={draggingRef} />
      </MapContainer>

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none absolute bottom-3 left-3 z-[1000] max-w-[calc(100%-150px)] rounded-full border border-white/70 bg-slate-950/90 px-3 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-sm"
      >
        {playing ? status : finished ? `Arrived at ${positioned[positioned.length - 1].name}` : status}
      </div>

      <button
        type="button"
        aria-label={playbackLabel}
        disabled={!canAnimate}
        onClick={event => {
          event.stopPropagation()
          if (playing) stopAnimation()
          else startAnimation()
        }}
        className="absolute right-3 top-3 z-[1000] flex h-9 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 shadow-lg hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {playing ? (
          <>
            <Square size={14} fill="currentColor" aria-hidden="true" /> Stop
          </>
        ) : finished ? (
          <>
            <RotateCcw size={14} aria-hidden="true" /> Replay
          </>
        ) : (
          <>
            <Play size={14} fill="currentColor" aria-hidden="true" /> Play Route
          </>
        )}
      </button>
    </div>
  )
}
