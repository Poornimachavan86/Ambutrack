import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function AnalyticsCharts({ daily, statuses, series = [] }) {
  return (
    <>
      <article className="panel chart-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">LAST SEVEN DAYS</span>
            <h3>Emergency requests</h3>
          </div>
        </div>
        {daily.length ? (
          <ResponsiveContainer height={260} width="100%">
            <AreaChart data={daily}>
              <defs>
                <linearGradient id="requestsGradient" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#118078" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#118078" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#e8eeec" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <Tooltip />
              <Area
                dataKey="emergencies"
                fill="url(#requestsGradient)"
                stroke="#118078"
                strokeWidth={2}
                type="monotone"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart title="No chart data yet" text="Create requests to populate analytics." />
        )}
      </article>
      <article className="panel chart-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">ENVIRONMENT</span>
            <h3>Temperature and humidity</h3>
          </div>
        </div>
        {series.some((item) => item.temperature != null || item.humidity != null) ? (
          <ResponsiveContainer height={260} width="100%">
            <LineChart data={series}>
              <CartesianGrid stroke="#e8eeec" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="recorded_at" tickFormatter={(value) => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''} tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <Tooltip labelFormatter={(value) => value ? new Date(value).toLocaleString() : ''} />
              <Line dataKey="temperature" name="Temperature" stroke="#ef4444" strokeWidth={2} dot={false} type="monotone" />
              <Line dataKey="humidity" name="Humidity" stroke="#2563eb" strokeWidth={2} dot={false} type="monotone" />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart title="No environmental measurements" text="Temperature and humidity readings will appear when stored telemetry includes them." />
        )}
      </article>
      <article className="panel chart-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">LIFECYCLE</span>
            <h3>Requests by status</h3>
          </div>
        </div>
        {statuses.length ? (
          <ResponsiveContainer height={260} width="100%">
            <BarChart data={statuses}>
              <CartesianGrid stroke="#e8eeec" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="status" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#3a7d6b" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart title="No status data yet" text="Emergency status counts will appear here." />
        )}
      </article>
      <article className="panel chart-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">STORED TELEMETRY</span>
            <h3>Speed and battery history</h3>
          </div>
        </div>
        {series.length ? (
          <ResponsiveContainer height={260} width="100%">
            <LineChart data={series}>
              <CartesianGrid stroke="#e8eeec" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="recorded_at" tickFormatter={(value) => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''} tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <Tooltip labelFormatter={(value) => value ? new Date(value).toLocaleString() : ''} />
              <Line dataKey="speed" name="Speed" stroke="#118078" strokeWidth={2} dot={false} type="monotone" />
              <Line dataKey="battery" name="Battery" stroke="#d97706" strokeWidth={2} dot={false} type="monotone" />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart title="No telemetry history" text="Stored telemetry readings will appear here." />
        )}
      </article>
    </>
  )
}

function EmptyChart({ title, text }) {
  return (
    <div className="empty-state">
      <span>—</span>
      <b>{title}</b>
      <p>{text}</p>
    </div>
  )
}

export default AnalyticsCharts
