import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useNavigate } from 'react-router-dom'
import './App.css'
import { backend } from './services/amplifyClient'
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
  const queryRows = async (table, orderColumn) => {
    let query = backend.from(table).select('*')
    if (orderColumn) {
      query = query.order(orderColumn, { ascending: false })
    }
    const { data, error } = await query
    if (error) throw error
    return data || []
  }

  if (role === 'patient') {
    return {
      ambulances: [],
      emergencies: await queryRows('emergencies', 'created_at'),
      hospitals: [],
      hospitalResponses: [],
      summary: null,
    }
  }

  if (role === 'driver') {
    return {
      ambulances: [],
      emergencies: await queryRows('emergencies', 'created_at'),
      hospitals: [],
      hospitalResponses: [],
      summary: null,
    }
  }

  if (role === 'hospital') {
    const [calls, facilities, responses] = await Promise.all([
      queryRows('emergencies', 'created_at'),
      queryRows('hospitals', 'name'),
      queryRows('hospital_responses', 'updated_at'),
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
    queryRows('ambulances', 'last_seen'),
    queryRows('emergencies', 'created_at'),
    queryRows('hospitals', 'name'),
    queryRows('hospital_responses', 'updated_at'),
  ])
  return {
    ambulances: fleet,
    emergencies: calls,
    hospitals: facilities,
    hospitalResponses: responses,
    summary: calculateSummary(calls, fleet, responses),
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
  return requestError?.message || 'The AWS Amplify backend is unavailable.'
}

function DashboardApp({ initialPage = 'overview', role = 'demo' }) {
  const navigate = useNavigate()
  const [page, setPage] = useState(initialPage)
  const [ambulances, setAmbulances] = useState([])
  const [emergencies, setEmergencies] = useState([])
  const [hospitals, setHospitals] = useState([])
  const [hospitalResponses, setHospitalResponses] = useState([])
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [coords, setCoords] = useState({ latitude: '17.3850', longitude: '78.4867' })
  const [description, setDescription] = useState('')
  const [hospitalId, setHospitalId] = useState('')
  const [emergencyId, setEmergencyId] = useState('')

  const applyDashboard = useCallback((dashboard) => {
    setAmbulances(dashboard.ambulances)
    setEmergencies(dashboard.emergencies)
    setHospitals(dashboard.hospitals)
    setHospitalResponses(dashboard.hospitalResponses)
    setSummary(dashboard.summary)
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
    const timer = window.setInterval(load, 5000)
    return () => {
      mounted = false
      window.clearInterval(timer)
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
      const { data, error } = await backend.rpc('create_emergency_request', {
        p_request_token: crypto.randomUUID(),
        p_latitude: Number(coords.latitude),
        p_longitude: Number(coords.longitude),
        p_category: 'road_accident',
        p_description: description.trim() || 'Emergency request',
        p_phone: null,
        p_patient_count: 1,
      })
      if (error) throw error
      const item = data?.emergency || data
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
      const { error } = await backend.rpc('advance_emergency', {
        p_emergency_id: item.id,
        p_ambulance_id: item.assigned_ambulance_id,
        p_new_status: step[0],
      })
      if (error) throw error
      setNotice(`Journey #${item.id}: ${prettyStatus(step[0])}.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not update the journey.')
    } finally {
      setBusy(false)
    }
  }, [refresh])

  useEffect(() => {
    if (role !== 'driver' || !driverCall) return undefined
    const timer = window.setTimeout(() => advanceJourney(driverCall), 12000)
    return () => window.clearTimeout(timer)
  }, [role, driverCall, advanceJourney])

  async function respondToCall(item, response, readiness = 'pending') {
    if (!currentHospital) {
      setError('Apply the Supabase migration to load demo hospitals.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { error } = await backend
        .from('hospital_responses')
        .upsert(
          {
            hospital_id: Number(currentHospital),
            emergency_id: item.id,
            response,
            readiness,
          },
          { onConflict: 'hospital_id,emergency_id' },
        )
      if (error) throw error
      if (response === 'accepted') {
        const { error: updateError } = await backend
          .from('emergencies')
          .update({ hospital_id: Number(currentHospital) })
          .eq('id', item.id)
        if (updateError) throw updateError
      }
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
    backend.auth.signOut()
    navigate('/')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">M</span>
          <span><strong>MediRoute</strong><small>Emergency operations</small></span>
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
          <div className="simulation"><i /> <span><b>Simulation mode</b><small>Wokwi telemetry demo</small></span></div>
          <div className="user-chip"><span>MC</span><div><b>Control room</b><small>Local demo workspace</small></div></div>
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
          {page === 'analytics' && <AnalyticsPage summary={summary} />}

          <footer className="footer">
            <span>Demo only · Not for real emergency dispatch</span>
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
        <div><span className="eyebrow">OPERATIONS CENTER · HYDERABAD DEMO</span><h2>Good evening, Control Room</h2><p>Monitor your response network and active requests.</p></div>
        {role !== 'admin' && (
          <button className="button button-danger" onClick={onCreate} type="button">
            ＋ Create emergency
          </button>
        )}
      </section>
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
      <div><b>Request #{item.id}</b><span>{item.description || 'Emergency request'}</span><small>{displayTime(item.created_at)} · {item.assigned_ambulance_id || 'Awaiting unit'}</small></div>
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
        <span className="eyebrow">PUBLIC REQUEST · SIMULATION ONLY</span><h2>Request an ambulance</h2>
        <p>Share a location so the nearest recently-online demo unit can be assigned.</p>
        <div className="sos-guide"><b>01 <span>Confirm the location</span></b><p>Use device GPS or enter coordinates.</p><b>02 <span>Send the request</span></b><p>The backend searches available units.</p><b>03 <span>Track the response</span></b><p>Dispatch updates appear on the dashboard.</p></div>
        <div className="warning-note">This demo does not contact emergency services. Do not enter real patient information.</div>
      </div>
      <form className="panel sos-form" onSubmit={onSubmit}>
        <div className="panel-heading"><div><span className="eyebrow">NEW REQUEST</span><h3>Incident details</h3></div><span className="sos-mark">SOS</span></div>
        <label>Latitude<input max="90" min="-90" onChange={(event) => setCoords({ ...coords, latitude: event.target.value })} required step="any" type="number" value={coords.latitude} /></label>
        <label>Longitude<input max="180" min="-180" onChange={(event) => setCoords({ ...coords, longitude: event.target.value })} required step="any" type="number" value={coords.longitude} /></label>
        <button className="button button-quiet" onClick={onLocate} type="button">◎ Use my current location</button>
        <label>Notes for dispatch <small>Optional</small><textarea maxLength="500" onChange={(event) => setDescription(event.target.value)} placeholder="Briefly describe the simulated request" rows="3" value={description} /></label>
        <button className="button button-danger wide-button" disabled={busy} type="submit">{busy ? 'Sending…' : 'Send emergency request'}</button>
      </form>
      {ownEmergency && (
        <article className="panel own-emergency-card">
          <span className="eyebrow">YOUR LATEST REQUEST</span>
          <h3>Request #{ownEmergency.id}</h3>
          <Status status={ownEmergency.status} />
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
      <PageIntro eyebrow="DRIVER CONSOLE · DEMO MODE" title="Journey updates" text="Advance only the journey assigned to the selected ambulance." />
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
      <DemoWarning />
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
      <PageIntro eyebrow="HOSPITAL DESK · SIMULATED FACILITIES" title="Incoming patients" text="Sample hospital locations only; availability is not real-time." />
      <label className="field-label hospital-picker">Demo facility<select onChange={(event) => setHospital(event.target.value)} value={selectedHospital}>{hospitals.map((item) => <option key={item.id} value={item.id}>{item.name} · simulated</option>)}</select></label>
      <div className="filter-bar">{['all', 'dispatched', 'reached_incident', 'patient_picked_up'].map((item) => <button className={filter === item ? 'selected' : ''} key={item} onClick={() => setFilter(item)} type="button">{item === 'all' ? 'All incoming' : prettyStatus(item)}</button>)}</div>
      <div className="hospital-grid">{filtered.map((item) => {
        const response = responses.find((entry) => entry.emergency_id === item.id && String(entry.hospital_id) === selectedHospital)
        return <article className="panel hospital-card" key={item.id}>
          <div className="panel-heading"><span className="sos-mark">SOS</span><Status status={item.status} /></div>
          <span className="eyebrow">REQUEST #{item.id}</span>
          <h3>{item.description || 'Emergency request'}</h3>
          <p>Ambulance {item.assigned_ambulance_id || 'pending'} · {displayTime(item.created_at)}</p>
          <p className="coordinates">{Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}</p>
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
      {!filtered.length && <Empty title="No incoming requests" text="Dispatched demo emergencies will appear here." />}
      <DemoWarning />
    </>
  )
}

function AnalyticsPage({ summary }) {
  const daily = summary?.daily || []
  const statuses = Object.entries(summary?.emergency_statuses || {}).map(([status, count]) => ({ status: prettyStatus(status), count }))
  return (
    <>
      <PageIntro eyebrow="DATABASE-BACKED METRICS" title="Response analytics" text="Metrics are computed from records returned by the backend." />
      <section className="stats-grid">
        <Metric label="Completed journeys" value={summary?.completed_emergencies ?? '—'} note="Completed responses" tone="green" />
        <Metric label="Assigned units" value={summary?.assigned_ambulances ?? '—'} note="Currently dispatched" tone="orange" />
        <Metric label="Hospital accepts" value={summary?.accepted_hospital_responses ?? '—'} note="Recorded responses" tone="blue" />
        <Metric label="Hospital declines" value={summary?.rejected_hospital_responses ?? '—'} note="Recorded responses" tone="purple" />
      </section>
      <section className="chart-grid">
        <Suspense fallback={<div className="panel chart-card">Loading charts…</div>}>
          <AnalyticsCharts daily={daily} statuses={statuses} />
        </Suspense>
      </section>
      <DemoWarning />
    </>
  )
}

function PageIntro({ eyebrow, title, text }) {
  return <section className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{text}</p></div><span className="live-tag"><i /> DEMO</span></section>
}

function DemoWarning() {
  return <p className="demo-warning">Demo controls are not authenticated. Add Supabase Auth and role checks before any real-world use.</p>
}

function Empty({ title, text }) {
  return <div className="empty-state"><span>—</span><b>{title}</b><p>{text}</p></div>
}

export default DashboardApp
