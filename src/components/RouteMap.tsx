import { useEffect, useMemo } from 'react'
import { divIcon, latLngBounds, type LatLngExpression } from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import type { Stop } from '../types/database'

function FitBounds({ stops }: { stops: Stop[] }) {
  const map = useMap()
  const points = useMemo(() => stops
    .filter(stop => typeof stop.lat === 'number' && typeof stop.lng === 'number')
    .map(stop => [stop.lat as number, stop.lng as number] as LatLngExpression), [stops])

  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 12)
    } else if (points.length > 1) {
      map.fitBounds(latLngBounds(points), { padding: [32, 32], maxZoom: 13 })
    }
  }, [map, points])

  return null
}

export default function RouteMap({ stops }: { stops: Stop[] }) {
  const positioned = [...stops]
    .filter(stop => typeof stop.lat === 'number' && typeof stop.lng === 'number')
    .sort((a, b) => a.position - b.position)

  if (positioned.length === 0) {
    return <div className="grid h-[320px] place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">No stop coordinates yet</div>
  }

  const positions = positioned.map(stop => [stop.lat as number, stop.lng as number] as LatLngExpression)

  return <div className="overflow-hidden rounded-2xl border border-slate-200">
    <MapContainer center={positions[0]} zoom={10} scrollWheelZoom className="h-[420px] w-full" aria-label="Trip route map">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Polyline positions={positions} pathOptions={{ color: '#0f766e', weight: 5, opacity: 0.85 }} />
      {positioned.map((stop, index) => {
        const icon = divIcon({
          className: 'tripsplit-marker',
          html: `<div style="display:grid;width:34px;height:34px;place-items:center;border-radius:50%;background:#0f766e;color:white;border:3px solid white;box-shadow:0 2px 8px rgba(15,23,42,.35);font-weight:800;font-size:13px">${index + 1}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        })
        return <Marker key={stop.id} position={[stop.lat as number, stop.lng as number]} icon={icon} title={stop.name} />
      })}
      <FitBounds stops={positioned} />
    </MapContainer>
  </div>
}
