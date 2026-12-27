# MediRoute IoT Data Analytics Platform - Complete Blueprint

## 1. Project purpose

MediRoute is a real-time IoT operations and data analytics platform for emergency fleet telemetry, dispatch, hospital coordination, and historical analysis. It must clearly distinguish physical-device readings, Wokwi-simulated readings, stored history, and explicitly identified synthetic test datasets.

## 2. Current baseline

- React 19/Vite frontend.
- Flask/Python API.
- Supabase/PostgreSQL for the existing application data and authentication provider.
- Wokwi ESP32 telemetry assets.
- MQTT telemetry producer in the Wokwi firmware.
- React Router role-based application routes.
- Recharts for analytics.

Vendor-specific cloud configuration and packages are not to remain in the project.

## 3. Target architecture

```text
ESP32 / Wokwi / MQTT adapter
          |
          v
Telemetry ingestion API --> PostgreSQL/Supabase
          |                        |
          v                        v
  WebSocket/SSE stream       analytics/report queries
          |                        |
          +--------> React dashboard
```

Supporting components:

- Flask API, authenticated with the existing Supabase auth integration.
- PostgreSQL schema and migrations.
- MQTT ingestion adapter or direct HTTPS ingestion endpoint.
- SSE or WebSocket live telemetry stream.
- Redis only if justified and available.
- Background analytics jobs for expensive reports.
- Structured logs and health endpoints.

## 4. Data provenance

Every reading must carry or resolve to a source classification:

- `physical`: physical hardware with configured source identity.
- `wokwi`: Wokwi simulation.
- `historical`: stored readings replayed or viewed historically.
- `synthetic`: explicitly labeled generated test or analytics data.

Never present synthetic or Wokwi readings as physical sensor measurements.

## 5. Core domains

### Fleet and devices

- Device registry.
- Device status derived from timestamps and heartbeat evidence.
- Fleet location and movement.
- Battery, speed, and sensor measurements.
- Source and simulation metadata.

### Emergency operations

- Emergency creation and assignment.
- Journey status transitions.
- Hospital response.
- Audit trail.

### Analytics

- Time series and multi-series sensor charts.
- Sensor/device filters.
- Date-range and time-bucket filters.
- Mean, median, minimum, maximum, variance, percentiles.
- Trend and anomaly detection.
- Threshold alerts.
- Sensor correlation and distribution analysis.
- Export to CSV/JSON.

## 6. UX blueprint

- Premium enterprise visual system with consistent type, spacing, and color.
- Responsive sidebar/navigation.
- Dashboard KPI cards only from real query results.
- Loading skeletons and informative empty states.
- Tables with pagination and mobile layout.
- Accessible controls and validation.
- GSAP for purposeful transitions and counters; no excessive animation.
- Ctrl+K command palette, advanced-filter expansion, and deep links.
- Professional notifications and optimistic updates only when safely reversible.

## 7. Security and privacy

- Secrets remain server-side.
- Never commit `.env` or credentials.
- Argon2id for new native password storage; delegated identity providers must use their supported secure mechanisms.
- Secure cookie configuration where cookie sessions are used.
- Parameterized/SDK queries; input validation.
- RBAC on every role-sensitive API.
- Consistent authentication errors.
- Rate limiting and API timeouts.
- Least-privilege outbound access.
- Session/device management and audit events.
- Signed URLs only where protected resources require them.

## 8. Reliability

- Health and readiness endpoints.
- Structured logs.
- p95 latency tracking.
- Database backups.
- Deployment rollback procedure.
- Timeouts and retry budgets.
- Integration tests and ingestion tests.
- Automated old-data archival.
- Redis/cache stampede controls if caching is introduced.

## 9. Wokwi blueprint

- ESP32 DevKit simulation.
- DHT22 or equivalent temperature/humidity sensor.
- Analog control input.
- LED/status output.
- Firmware publishes the same ambulance identifier, GPS position, speed, battery, and identified source fields used by ingestion.
- MQTT topics remain documented and configurable.
- Wokwi readings are tagged `wokwi`.

## 10. API blueprint

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/auth/me`
- `GET/POST /api/emergencies`
- `POST /api/emergencies/<id>/status`
- `GET /api/ambulances`
- `POST /api/telemetry`
- `GET /api/telemetry/recent`
- `GET /api/hospitals`
- `GET /api/hospital-responses`
- `POST /api/hospitals/<id>/response`
- `GET /api/analytics/summary`
- `GET /health`

Additional sensor analytics endpoints should use pagination and explicit time/device/source filters.

## 11. Implementation phases

1. Remove vendor-specific configuration and dependencies.
2. Migrate remaining frontend vendor calls to the Flask REST API.
3. Complete Wokwi hardware and firmware.
4. Define sensor readings and provenance schema.
5. Implement ingestion validation and source classification.
6. Implement live updates and historical analytics.
7. Apply UI/UX and remove demo or placeholder content.
8. Add tests, monitoring, and deployment documentation.
9. Secret scan and GitHub push.

## 12. Explicit non-goals

- No paid or unexpected-cost services.
- No unnecessary microservices.
- No multi-region deployment unless practical.
- No fabricated live values.
- No security/compliance certification claims.
- No vendor-specific cloud dependency or configuration.

## 13. Acceptance checklist

- No vendor-specific cloud references or dependencies remain.
- Frontend starts and is usable.
- API and authentication tests pass.
- Wokwi diagram is valid and firmware runs.
- Real-time ingestion and analytics are verified.
- Simulated versus physical provenance is clear.
- Responsive UI and empty/loading states are implemented.
- `.env` and secrets are not tracked.
- README, architecture, Wokwi, API, environment, and rollback docs are current.
