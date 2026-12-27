import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function AnalyticsCharts({ daily, statuses }) {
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
