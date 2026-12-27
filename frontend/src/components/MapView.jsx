import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const ambulanceIcon = L.divIcon({
  className: 'ambulance-marker',
  html: '<span>+</span>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
})

function MapView({ ambulances }) {
  const valid = ambulances.filter(
    (item) =>
      Number.isFinite(Number(item.latitude)) &&
      Number.isFinite(Number(item.longitude)),
  )
  const center = valid.length
    ? [Number(valid[0].latitude), Number(valid[0].longitude)]
    : [17.385, 78.4867]

  return (
    <div className="map-wrap">
      <MapContainer center={center} zoom={12} scrollWheelZoom className="fleet-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {valid.map((unit) => (
          <Marker
            icon={ambulanceIcon}
            key={unit.ambulance_id}
            position={[Number(unit.latitude), Number(unit.longitude)]}
          >
            <Popup>
              <b>{unit.ambulance_id}</b>
              <br />
              {unit.online ? unit.status : 'offline'} · {unit.speed || 0} km/h
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {!valid.length && (
        <div className="map-empty">
          <b>Waiting for live units</b>
          <span>Hyderabad demo map</span>
        </div>
      )}
    </div>
  )
}

export default MapView