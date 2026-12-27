import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import './App.css'
import api from './services/api'
import { clearAuth } from './services/auth'

const MapView = lazy(() => import('./components/MapView.jsx'))
const AnalyticsCharts = lazy(() => import('./components/AnalyticsCharts.jsx'))

const pages = [
  ['overview', 'Overview'],
  ['fleet', 'Live fleet'],
  ['sos', 'Request help'],
  ['driver', 'Driver console'],
  ['hospital', 'Hospital desk'],
  ['analytics', 'Analytics'],
]
const nextStatus = {
  dispatched: ['reached_incident', 'Arrived at scene'],
  reached_incident: ['patient_picked_up', 'Patient onboard'],
  patient_picked_up: ['reached_hospital', 'Arrived at hospital'],
  reached_hospital: ['completed', 'Complete journey'],
}
const prettyStatus = (status = 'unknown') =>
  status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
const displayTime = (value) =>
  value
    ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(
        new Date(value),
      )
    : '—'

async function fetchDashboard(role) {
  const getRows = async (path) => (await api.get(path)).data

  if (role === 'patient') {
    return {
      ambulances: [],
      emergencies: await getRows('/api/emergencies'),
      hospitals: [],
      hospitalResponses: [],
      summary: null,
    }
  }

  if (role === 'driver') {
    return {
      ambulances: [],
      emergencies: await getRows('/api/emergencies'),
      hospitals: [],
      hospitalResponses: [],
      summary: null,
    }
  }

  if (role === 'hospital') {
    const [calls, facilities, responses] = await Promise.all([
      getRows('/api/emergencies'),
      getRows('/api/hospitals'),
      getRows('/api/hospital-responses'),
    ])
    return {
      ambulances: [],
      emergencies: calls,
      hospitals: facilities,
      hospitalResponses: responses,
      summary: null,
    }
  }

  const [fleet, calls, facilities, responses] = await Promise.all([
    getRows('/api/ambulances'),
    getRows('/api/emergencies'),
    getRows('/api/hospitals'),
    getRows('/api/hospital-responses'),
  ])
  let sensorAnalytics = null
  try {
    sensorAnalytics = await getRows('/api/analytics/sensors')
  } catch {
    sensorAnalytics = null
  }
  return {
    ambulances: fleet,
    emergencies: calls,
    hospitals: facilities,
    hospitalResponses: responses,
    summary: calculateSummary(calls, fleet, responses),
    sensorAnalytics,
  }
}

function calculateSummary(emergencies, ambulances, responses) {
  const statuses = emergencies.reduce((total, item) => {
    total[item.status] = (total[item.status] || 0) + 1
    return total
  }, {})
  const durations = emergencies
    .filter((item) => item.created_at && item.dispatched_at)
    .map(
      (item) =>
        (new Date(item.dispatched_at) - new Date(item.created_at)) / 1000,
    )

  const daily = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date()
    date.setUTCDate(date.getUTCDate() - offset)
    const day = date.toISOString().slice(0, 10)
    daily.push({
      date: day,
      emergencies: emergencies.filter(
        (item) => item.created_at?.slice(0, 10) === day,
      ).length,
    })
  }

  return {
    total_emergencies: emergencies.length,
    active_emergencies: emergencies.filter(
      (item) => !['completed', 'cancelled'].includes(item.status),
    ).length,
    completed_emergencies: statuses.completed || 0,
    available_ambulances: ambulances.filter(
      (item) => item.status === 'available',
    ).length,
    assigned_ambulances: ambulances.filter(
      (item) => item.status === 'assigned',
    ).length,
    accepted_hospital_responses: responses.filter(
      (item) => item.response === 'accepted',
    ).length,
    rejected_hospital_responses: responses.filter(
      (item) => item.response === 'rejected',
    ).length,
    average_dispatch_seconds: durations.length
      ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length)
      : null,
    emergency_statuses: statuses,
    daily,
  }
}

function backendError(requestError) {
  return requestError?.response?.data?.error || requestError?.message || 'The backend is unavailable.'
}

function DashboardApp({ initialPage = 'overview', role = 'admin' }) {
  const navigate = useNavigate()
  const [page, setPage] = useState(initialPage)
  const [ambulances, setAmbulances] = useState([])
  const [emergencies, setEmergencies] = useState([])
  const [hospitals, setHospitals] = useState([])
  const [hospitalResponses, setHospitalResponses] = useState([])
  const [summary, setSummary] = useState(null)
  const [sensorAnalytics, setSensorAnalytics] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [coords, setCoords] = useState({ latitude: '17.3850', longitude: '78.4867' })
  const [description, setDescription] = useState('')
  const [hospitalId, setHospitalId] = useState('')
  const [emergencyId, setEmergencyId] = useState('')
  const [commandOpen, setCommandOpen] = useState(false)

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduceMotion) {
      gsap.fromTo('.main-content .content > *', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.48, stagger: 0.045, ease: 'power2.out', clearProps: 'all' })
    }
  }, [page])

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      }
      if (event.key === 'Escape') setCommandOpen(false)
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const applyDashboard = useCallback((dashboard) => {
    setAmbulances(dashboard.ambulances)
    setEmergencies(dashboard.emergencies)
    setHospitals(dashboard.hospitals)
    setHospitalResponses(dashboard.hospitalResponses)
    setSummary(dashboard.summary)
    setSensorAnalytics(dashboard.sensorAnalytics || null)
    setLastUpdated(new Date())
  }, [])

  const refresh = useCallback(async () => {
    try {
      applyDashboard(await fetchDashboard(role))
      setError('')
    } catch (requestError) {
      setError(backendError(requestError))
    }
  }, [applyDashboard, role])

  useEffect(() => {
    let mounted = true
    const load = async () => {
      try {
        const dashboard = await fetchDashboard(role)
        if (mounted) {
          applyDashboard(dashboard)
          setError('')
        }
      } catch (requestError) {
        if (mounted) setError(backendError(requestError))
      }
    }
    load()
    const apiBase = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '')
    const events = new EventSource(`${apiBase}/api/events/telemetry`)
    const refreshFromStream = () => {
      if (mounted) load()
    }
    events.addEventListener('telemetry', refreshFromStream)
    const timer = window.setInterval(load, 30000)
    return () => {
      mounted = false
      window.clearInterval(timer)
      events.close()
    }
  }, [applyDashboard, role])

  const activeCalls = useMemo(
    () => emergencies.filter((item) => !['completed', 'cancelled'].includes(item.status)),
    [emergencies],
  )
  const driverCalls = activeCalls.filter((item) => item.assigned_ambulance_id)
  const driverCall =
    driverCalls.find((item) => String(item.id) === emergencyId) || driverCalls[0]
  const currentHospital = hospitalId || (hospitals[0] ? String(hospitals[0].id) : '')

  async function createEmergency(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { data: item } = await api.post('/api/emergencies', {
        latitude: Number(coords.latitude),
        longitude: Number(coords.longitude),
        description: description.trim() || 'Emergency request',
      })
      setNotice(
        item.assigned_ambulance_id
          ? `Request #${item.id} dispatched to ${item.assigned_ambulance_id}.`
          : `Request #${item.id} recorded; no online unit is available.`,
      )
      setDescription('')
      setPage(role === 'patient' ? 'sos' : 'overview')
      await refresh()
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not create the request.')
    } finally {
      setBusy(false)
    }
  }

  function locateDevice() {
    setError('')
    if (!navigator.geolocation) {
      setError('Location is unavailable in this browser.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords: position }) =>
        setCoords({
          latitude: position.latitude.toFixed(6),
          longitude: position.longitude.toFixed(6),
        }),
      () => setError('Location permission denied. Enter coordinates manually.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const advanceJourney = useCallback(async (item) => {
    const step = nextStatus[item.status]
    if (!step) return
    setBusy(true)
    setError('')
    try {
      await api.post(`/api/emergencies/${item.id}/status`, {
        ambulance_id: item.assigned_ambulance_id,
        status: step[0],
      })
      setNotice(`Journey #${item.id}: ${prettyStatus(step[0])}.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not update the journey.')
    } finally {
      setBusy(false)
    }
  }, [refresh])

  async function respondToCall(item, response, readiness = 'pending') {
    if (!currentHospital) {
      setError('Apply the database migration to load hospitals.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.post(`/api/hospitals/${Number(currentHospital)}/response`, {
        emergency_id: item.id,
        response,
        readiness,
      })
      setNotice(`Hospital response recorded for request #${item.id}.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not save the response.')
    } finally {
      setBusy(false)
    }
  }

  const currentTitle = pages.find(([id]) => id === page)?.[1] || 'Overview'
  const visiblePages =
    role === 'patient'
      ? pages.filter(([id]) => id === 'sos')
      : role === 'driver'
        ? pages.filter(([id]) => id === 'driver')
        : role === 'hospital'
          ? pages.filter(([id]) => id === 'hospital')
          : role === 'admin'
            ? pages.filter(([id]) => id !== 'sos')
            : pages

  function signOut() {
    clearAuth()
    navigate('/')
  }

  return (
    <div className="app-shell">
      {commandOpen && (
        <div className="command-backdrop" onMouseDown={() => setCommandOpen(false)}>
          <section className="command-palette" onMouseDown={(event) => event.stopPropagation()}>
            <span className="eyebrow">COMMAND PALETTE</span>
            <div className="command-actions">
              {visiblePages.map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => {
                    setPage(id)
                    setCommandOpen(false)
                  }}
                  type="button"
                >
                  <span>{label}</span>
                  <kbd>Open</kbd>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      <aside className="sidebar">
        <a className="brand" href="/" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">M</span>
          <span><strong>MediRoute</strong><small>IoT analytics operations</small></span>
        </a>
        <span className="nav-caption">WORKSPACE</span>
        <nav aria-label="Main navigation">
          {visiblePages.map(([id, label], index) => (
            <button
              className={`nav-item ${page === id ? 'active' : ''}`}
              key={id}
              onClick={() => {
                setPage(id)
                setError('')
                setNotice('')
              }}
              type="button"
            >
              <span className="nav-index">{String(index + 1).padStart(2, '0')}</span>
              {label}
              {id === 'sos' && <span className="nav-alert" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="simulation"><i /> <span><b>Telemetry source</b><small>Physical / Wokwi / synthetic</small></span></div>
          <div className="user-chip"><span>MR</span><div><b>Operations</b><small>Authenticated workspace</small></div></div>
          <button className="logout-button" onClick={signOut} type="button">
            Sign out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">MediRoute <span>/</span> {currentTitle}</p>
            <h1>{currentTitle}</h1>
          </div>
          <div className="top-actions">
            <span className={`connection ${error ? 'disconnected' : ''}`}>
              <i />{error ? 'Backend issue' : 'System online'}
            </span>
            <button className="refresh-button" onClick={refresh} title="Refresh data" type="button">↻</button>
            <span className="user-avatar">MC</span>
          </div>
        </header>

        <div className="content">
          {error && <div className="notice error-notice" role="alert"><b>Connection issue</b><span>{error}</span><button onClick={refresh} type="button">Retry</button></div>}
          {notice && <div className="notice success-notice" role="status">{notice}</div>}

          {page === 'overview' && (
            <Overview
              ambulances={ambulances}
              emergencies={emergencies}
              summary={summary}
              onCreate={() => setPage('sos')}
              lastUpdated={lastUpdated}
              role={role}
            />
          )}
          {page === 'fleet' && <FleetPage ambulances={ambulances} />}
          {page === 'sos' && (
            <SosPage
              coords={coords}
              setCoords={setCoords}
              description={description}
              setDescription={setDescription}
              busy={busy}
              onSubmit={createEmergency}
              onLocate={locateDevice}
              emergencies={emergencies}
            />
          )}
          {page === 'driver' && (
            <DriverPage
              calls={driverCalls}
              call={driverCall}
              selectedId={driverCall ? String(driverCall.id) : ''}
              setSelectedId={setEmergencyId}
              busy={busy}
              onAdvance={advanceJourney}
            />
          )}
          {page === 'hospital' && (
            <HospitalPage
              hospitals={hospitals}
              selectedHospital={currentHospital}
              setHospital={setHospitalId}
              calls={activeCalls}
              responses={hospitalResponses}
              busy={busy}
              onRespond={respondToCall}
            />
          )}
          {page === 'analytics' && <AnalyticsPage summary={summary} sensorAnalytics={sensorAnalytics} onRefresh={refresh} />}

          <footer className="footer">
            <span>MediRoute operations platform</span>
            <span>{lastUpdated ? `Updated ${displayTime(lastUpdated)}` : 'Waiting for backend'}</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

function Overview({ ambulances, emergencies, summary, onCreate, lastUpdated, role }) {
  return (
    <>
      <section className="welcome">
        <div><span className="eyebrow">OPERATIONS CENTER</span><h2>Operations overview</h2><p>Monitor connected units and active requests.</p></div>
        {role !== 'admin' && (
          <button className="button button-danger" onClick={onCreate} type="button">
            ＋ Create emergency
          </button>
        )}
      </section>
      {emergencies.some((item) => !['completed', 'cancelled'].includes(item.status)) && <section className="alert-strip" role="status"><span className="alert-pulse" /><div><b>{emergencies.filter((item) => !['completed', 'cancelled'].includes(item.status)).length} active incident(s) require monitoring</b><small>Live dispatch queue · statuses update from the backend stream</small></div><span className="alert-label">ACTION REQUIRED</span></section>}
      <section className="stats-grid">
        <Metric label="Total emergencies" value={summary?.total_emergencies ?? '—'} note="All recorded requests" tone="blue" />
        <Metric label="Active responses" value={summary?.active_emergencies ?? '—'} note="Requiring attention" tone="orange" />
        <Metric label="Available units" value={summary?.available_ambulances ?? '—'} note={`${ambulances.filter((unit) => unit.online).length} sending live GPS`} tone="green" />
        <Metric label="Average dispatch" value={summary?.average_dispatch_seconds == null ? '—' : `${summary.average_dispatch_seconds}s`} note="SOS to assignment" tone="purple" />
      </section>
      <section className="overview-grid">
        <article className="panel map-panel">
          <div className="panel-heading"><div><span className="eyebrow">LIVE TRACKING</span><h3>Ambulance locations</h3></div><span className="live-tag"><i /> LIVE · 5 SEC</span></div>
          <Suspense fallback={<div className="map-wrap map-loading">Loading map…</div>}>
            <MapView ambulances={ambulances} />
          </Suspense>
          <div className="map-footer"><span><i className="legend-dot" />Online fleet</span><span>{lastUpdated ? `Synced ${displayTime(lastUpdated)}` : 'Connecting…'}</span></div>
        </article>
        <article className="panel recent-panel">
          <div className="panel-heading"><div><span className="eyebrow">DISPATCH QUEUE</span><h3>Recent emergencies</h3></div><span className="count-pill">{summary?.active_emergencies ?? 0} active</span></div>
          {emergencies.length ? emergencies.slice(0, 5).map((item) => <EmergencyRow item={item} key={item.id} />) : <Empty title="No emergency requests" text="New SOS requests will appear here." />}
        </article>
      </section>
      <section className="panel fleet-panel">
        <div className="panel-heading"><div><span className="eyebrow">FLEET STATUS</span><h3>Units on the network</h3></div><span className="muted">{ambulances.length} registered</span></div>
        {ambulances.length ? <div className="unit-grid">{ambulances.slice(0, 4).map((unit) => <UnitCard unit={unit} key={unit.ambulance_id} />)}</div> : <Empty title="Waiting for telemetry" text="Start Wokwi and deploy the Node-RED flow to populate the fleet." />}
      </section>
    </>
  )
}

function Metric({ label, value, note, tone }) {
  return <article className="metric-card"><span className={`metric-symbol ${tone}`}>MR</span><div><small>{label}</small><strong>{value}</strong><span>{note}</span></div><i>↗</i></article>
}

function EmergencyRow({ item }) {
  return (
    <div className="emergency-row">
      <span className="sos-mark">SOS</span>
      <div><b>Request #{item.id}</b><span>{item.description || 'Emergency request'}</span><small>{displayTime(item.created_at)} · {item.assigned_ambulance_id || 'Awaiting unit'}</small>{(item.estimated_distance_km != null || item.estimated_eta_minutes != null) && <small className="trip-estimate">{item.estimated_distance_km != null ? `${Number(item.estimated_distance_km).toFixed(1)} km` : 'Distance pending'} · {item.estimated_eta_minutes != null ? `${item.estimated_eta_minutes} min ETA` : 'ETA pending'}</small>}</div>
      <Status status={item.status} />
    </div>
  )
}

function Status({ status }) {
  const state = ['completed', 'available'].includes(status) ? 'green' : ['pending', 'dispatched', 'assigned'].includes(status) ? 'orange' : 'blue'
  return <span className={`status ${state}`}>{prettyStatus(status)}</span>
}

function UnitCard({ unit }) {
  return (
    <article className="unit-card">
      <div className="unit-heading"><span className="unit-plus">+</span><Status status={unit.online ? unit.status : 'offline'} /></div>
      <b>{unit.ambulance_id}</b>
      <span>{unit.online ? 'Live location received' : 'No recent GPS update'}</span>
      <div className="unit-values"><span><small>Speed</small>{Number(unit.speed || 0).toFixed(0)} km/h</span><span><small>Battery</small>{Number(unit.battery || 0).toFixed(0)}%</span></div>
    </article>
  )
}

function FleetPage({ ambulances }) {
  return (
    <>
      <PageIntro eyebrow="FLEET MONITOR" title="Live ambulance tracking" text="Positions refresh automatically every five seconds." />
      <section className="panel full-map">
        <Suspense fallback={<div className="map-wrap map-loading">Loading map…</div>}>
          <MapView ambulances={ambulances} />
        </Suspense>
      </section>
      {ambulances.length ? <div className="unit-grid">{ambulances.map((unit) => <UnitCard unit={unit} key={unit.ambulance_id} />)}</div> : <Empty title="No units connected" text="Start the Wokwi simulation and import the Node-RED flow." />}
    </>
  )
}

function SosPage({
  coords,
  setCoords,
  description,
  setDescription,
  busy,
  onSubmit,
  onLocate,
  emergencies,
}) {
  const ownEmergency = emergencies[0]
  return (
    <section className="sos-layout">
      <div className="sos-intro">
        <span className="eyebrow">AMBULANCE REQUEST</span><h2>Request an ambulance</h2>
        <p>Share a location so the dispatch system can evaluate available units.</p>
        <div className="sos-guide"><b>01 <span>Confirm the location</span></b><p>Use device GPS or enter coordinates.</p><b>02 <span>Send the request</span></b><p>The backend searches available units.</p><b>03 <span>Track the response</span></b><p>Dispatch updates appear on the dashboard.</p></div>
        <div className="warning-note">Use only approved operational data; this application is not a substitute for emergency services.</div>
      </div>
      <form className="panel sos-form" onSubmit={onSubmit}>
        <div className="panel-heading"><div><span className="eyebrow">NEW REQUEST</span><h3>Incident details</h3></div><span className="sos-mark">SOS</span></div>
        <label>Latitude<input max="90" min="-90" onChange={(event) => setCoords({ ...coords, latitude: event.target.value })} required step="any" type="number" value={coords.latitude} /></label>
        <label>Longitude<input max="180" min="-180" onChange={(event) => setCoords({ ...coords, longitude: event.target.value })} required step="any" type="number" value={coords.longitude} /></label>
        <button className="button button-quiet" onClick={onLocate} type="button">◎ Use my current location</button>
        <label>Notes for dispatch <small>Optional</small><textarea aria-label="Notes for dispatch" maxLength="500" onChange={(event) => setDescription(event.target.value)} rows="3" value={description} /></label>
        <button className="button button-danger wide-button" disabled={busy} type="submit">{busy ? 'Sending…' : 'Send emergency request'}</button>
      </form>
      {ownEmergency && (
        <article className="panel own-emergency-card">
          <span className="eyebrow">YOUR LATEST REQUEST</span>
          <h3>Request #{ownEmergency.id}</h3>
          <Status status={ownEmergency.status} />
          {(ownEmergency.estimated_distance_km != null || ownEmergency.estimated_eta_minutes != null) && <div className="estimate-pair"><span><b>{ownEmergency.estimated_distance_km == null ? '—' : `${Number(ownEmergency.estimated_distance_km).toFixed(1)} km`}</b><small>Estimated distance</small></span><span><b>{ownEmergency.estimated_eta_minutes == null ? '—' : `${ownEmergency.estimated_eta_minutes} min`}</b><small>Estimated arrival</small></span></div>}
          <p>
            {ownEmergency.assigned_ambulance_id
              ? `Assigned to ${ownEmergency.assigned_ambulance_id}`
              : 'Waiting for the nearest available ambulance'}
          </p>
        </article>
      )}
    </section>
  )
}

function DriverPage({ calls, call, selectedId, setSelectedId, busy, onAdvance }) {
  const step = call && nextStatus[call.status]
  return (
    <>
      <PageIntro eyebrow="DRIVER CONSOLE" title="Journey updates" text="Advance only the journey assigned to the selected ambulance." />
      <section className="panel console-panel">
        {call ? (
          <>
            <label className="field-label">Assigned journey<select onChange={(event) => setSelectedId(event.target.value)} value={selectedId}>{calls.map((item) => <option key={item.id} value={item.id}>#{item.id} · {item.assigned_ambulance_id} · {prettyStatus(item.status)}</option>)}</select></label>
            <div className="trip-heading"><span className="trip-number">#{call.id}</span><div><span className="eyebrow">CURRENT JOURNEY</span><h3>{call.assigned_ambulance_id}</h3><p>{call.description}</p><Status status={call.status} /></div></div>
            <JourneyProgress status={call.status} />
            {step ? <button className="button button-primary" disabled={busy} onClick={() => onAdvance(call)} type="button">{busy ? 'Updating…' : step[1]}</button> : <div className="complete-message">Journey complete. The unit is available again.</div>}
          </>
        ) : <Empty title="No assigned journeys" text="An SOS request assigned to an available ambulance will appear here." />}
      </section>
    </>
  )
}

function JourneyProgress({ status }) {
  const steps = ['dispatched', 'reached_incident', 'patient_picked_up', 'reached_hospital', 'completed']
  const current = steps.indexOf(status)
  return <div className="journey-progress">{steps.map((item, index) => <div className={index <= current ? 'step done' : 'step'} key={item}><i>{index < current ? '✓' : index + 1}</i><span>{prettyStatus(item)}</span></div>)}</div>
}

function HospitalPage({ hospitals, selectedHospital, setHospital, calls, responses, busy, onRespond }) {
  const [filter, setFilter] = useState('all')
  const incoming = calls.filter((item) => ['dispatched', 'reached_incident', 'patient_picked_up', 'reached_hospital'].includes(item.status))
  const filtered = filter === 'all' ? incoming : incoming.filter((item) => item.status === filter)
  return (
    <>
      <PageIntro eyebrow="HOSPITAL DESK" title="Incoming patients" text="Review incoming requests and hospital response status." />
      <label className="field-label hospital-picker">Facility<select onChange={(event) => setHospital(event.target.value)} value={selectedHospital}>{hospitals.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <div className="filter-bar">{['all', 'dispatched', 'reached_incident', 'patient_picked_up'].map((item) => <button className={filter === item ? 'selected' : ''} key={item} onClick={() => setFilter(item)} type="button">{item === 'all' ? 'All incoming' : prettyStatus(item)}</button>)}</div>
      <div className="hospital-grid">{filtered.map((item) => {
        const response = responses.find((entry) => entry.emergency_id === item.id && String(entry.hospital_id) === selectedHospital)
        return <article className="panel hospital-card" key={item.id}>
          <div className="panel-heading"><span className="sos-mark">SOS</span><Status status={item.status} /></div>
          <span className="eyebrow">REQUEST #{item.id}</span>
          <h3>{item.description || 'Emergency request'}</h3>
          <p>Ambulance {item.assigned_ambulance_id || 'pending'} · {displayTime(item.created_at)}</p>
          <p className="coordinates">{Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}</p>
          {(item.estimated_distance_km != null || item.estimated_eta_minutes != null) && <p className="trip-estimate">Dispatch estimate: {item.estimated_distance_km != null ? `${Number(item.estimated_distance_km).toFixed(1)} km` : '—'} · {item.estimated_eta_minutes != null ? `${item.estimated_eta_minutes} min ETA` : 'ETA unavailable'}</p>}
          {response && <p className="response-state">Your response: <b>{prettyStatus(response.response)}</b> · {prettyStatus(response.readiness)}</p>}
          <div className="button-row">
            <button className="button button-quiet" disabled={busy} onClick={() => onRespond(item, 'rejected')} type="button">Decline</button>
            {response?.response === 'accepted' && response.readiness === 'ready'
              ? <span className="ready-label">Ready for arrival</span>
              : response?.response === 'accepted'
                ? <button className="button button-primary" disabled={busy} onClick={() => onRespond(item, 'accepted', 'ready')} type="button">Mark ready</button>
                : <button className="button button-primary" disabled={busy} onClick={() => onRespond(item, 'accepted', 'preparing')} type="button">Accept request</button>}
          </div>
        </article>
      })}</div>
      {!filtered.length && <Empty title="No incoming requests" text="Dispatched emergencies will appear here." />}
    </>
  )
}

function AnalyticsPage({ summary, sensorAnalytics, onRefresh }) {
  const daily = summary?.daily || []
  const statuses = Object.entries(summary?.emergency_statuses || {}).map(([status, count]) => ({ status: prettyStatus(status), count }))
  const [syntheticNotice, setSyntheticNotice] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [filteredAnalytics, setFilteredAnalytics] = useState(sensorAnalytics)

  useEffect(() => {
    let active = true
    if (sourceFilter === 'all') {
      return () => { active = false }
    }
    api.get('/api/analytics/sensors', { params: { source: sourceFilter } })
      .then((response) => {
        if (active) setFilteredAnalytics(response.data)
      })
      .catch(() => {
        if (active) setFilteredAnalytics(null)
      })
    return () => { active = false }
  }, [sourceFilter, sensorAnalytics])

  const analytics = sourceFilter === 'all' ? sensorAnalytics : (filteredAnalytics || null)
  const haversineKm = (from, to) => {
    const radians = (value) => value * Math.PI / 180
    const latitudeDelta = radians(to.latitude - from.latitude)
    const longitudeDelta = radians(to.longitude - from.longitude)
    const value = Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude))
      * Math.sin(longitudeDelta / 2) ** 2
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
  }
  const latestByUnit = new Map()
  for (const reading of analytics?.series || []) latestByUnit.set(reading.ambulance_id, reading)
  const reference = { latitude: 17.385, longitude: 78.4867 }
  const distanceRows = [...latestByUnit.values()]
    .filter((row) => Number.isFinite(Number(row.latitude)) && Number.isFinite(Number(row.longitude)))
    .map((row) => ({ ...row, distance_km: haversineKm(reference, { latitude: Number(row.latitude), longitude: Number(row.longitude) }) }))
    .sort((a, b) => a.distance_km - b.distance_km)
  const alerts = [
    ...(analytics?.threshold_alerts || []).map((alert) => ({ ...alert, label: `Battery ${alert.value}%`, severity: 'critical' })),
    ...(analytics?.anomalies || []).slice(0, 20).map((alert) => ({ ...alert, label: `${prettyStatus(alert.field)} anomaly`, severity: 'warning' })),
  ].slice(0, 12)

  async function exportTelemetry() {
    try {
      const response = await api.get('/api/analytics/sensors/export', { responseType: 'blob' })
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = 'sensor-telemetry.csv'
      link.click()
      URL.revokeObjectURL(url)
      setSyntheticNotice('Telemetry CSV exported.')
    } catch (requestError) {
      setSyntheticNotice(requestError.response?.data?.error || 'Export failed.')
    }
  }

  async function generateSynthetic() {
    try {
      const response = await api.post('/api/analytics/synthetic', {
        count: 96,
        seed: 'mediroute',
        ambulance_id: 'SYNTH-001',
        persist: true,
      })
      const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'synthetic-iot-data.json'
      link.click()
      URL.revokeObjectURL(url)
      setSyntheticNotice(response.data.persisted ? `Generated ${response.data.count} labeled synthetic readings and stored them in telemetry.` : 'Synthetic dataset generated and downloaded.')
      if (response.data.persisted) await onRefresh()
    } catch (requestError) {
      setSyntheticNotice(requestError.response?.data?.error || 'Synthetic generation failed.')
    }
  }

  return (
    <>
      <PageIntro eyebrow="IOT OPERATIONS" title="Telemetry command center" text="Source-aware live and stored sensor observations. Synthetic readings are never represented as physical measurements." />
      <div className="analytics-toolbar">
        <label>Data source<select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}><option value="all">All sources</option><option value="physical">Physical</option><option value="wokwi">Wokwi</option><option value="synthetic">Synthetic</option><option value="historical">Historical</option></select></label>
        <span className="stream-state"><i /> Stream refresh active</span>
      </div>
      {analytics && (
        <section className="stats-grid">
          <Metric label="Sensor readings" value={analytics.count ?? 0} note="Stored telemetry records" tone="blue" />
          <Metric label="Mean speed" value={analytics.speed?.mean == null ? '—' : `${analytics.speed.mean}`} note="Recorded units" tone="orange" />
          <Metric label="Mean battery" value={analytics.battery?.mean == null ? '—' : `${analytics.battery.mean}%`} note="Recorded units" tone="green" />
          <Metric label="Active alerts" value={alerts.length} note="Threshold and anomaly signals" tone="purple" />
        </section>
      )}
      <section className="analytics-split">
        <article className="panel alerts-panel">
          <div className="panel-heading"><div><span className="eyebrow">SIGNALS</span><h3>Alerts</h3></div><span className="count-badge">{alerts.length}</span></div>
          {alerts.length ? <div className="alerts-list">{alerts.map((alert, index) => <div className={`alert-row ${alert.severity}`} key={`${alert.ambulance_id}-${alert.field || alert.type}-${index}`}><i /><div><b>{alert.label}</b><span>{alert.ambulance_id} · {alert.source || 'unknown source'}</span></div><small>{displayTime(alert.recorded_at)}</small></div>)}</div> : <Empty title="No active alerts" text="Threshold and anomaly signals will appear here." />}
        </article>
        <article className="panel distance-panel">
          <div className="panel-heading"><div><span className="eyebrow">LOCATION</span><h3>Nearest source estimates</h3></div></div>
          {distanceRows.length ? <div className="distance-list">{distanceRows.slice(0, 8).map((row) => <div className="distance-row" key={row.ambulance_id}><b>{row.ambulance_id}</b><div><span style={{ width: `${Math.max(8, 100 - row.distance_km * 8)}%` }} /></div><strong>{row.distance_km < 1 ? `${Math.round(row.distance_km * 1000)} m` : `${row.distance_km.toFixed(1)} km`}</strong></div>)}</div> : <Empty title="No location estimates" text="Stored latitude and longitude readings are required." />}
        </article>
      </section>
      <div className="button-row">
        <button className="button button-primary" onClick={exportTelemetry} type="button">Export telemetry CSV</button>
        <button className="button button-quiet" onClick={generateSynthetic} type="button">Generate & ingest synthetic series</button>
      </div>
      {syntheticNotice && <div className="notice success-notice" role="status">{syntheticNotice}</div>}
      <section className="chart-grid">
        <Suspense fallback={<div className="panel chart-card">Loading charts…</div>}>
          <AnalyticsCharts daily={daily} statuses={statuses} series={analytics?.series || []} />
        </Suspense>
      </section>
    </>
  )
}

function PageIntro({ eyebrow, title, text }) {
  return <section className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{text}</p></div></section>
}

function Empty({ title, text }) {
  return <div className="empty-state"><span>—</span><b>{title}</b><p>{text}</p></div>
}

export default DashboardApp
