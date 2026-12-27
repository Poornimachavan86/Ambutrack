# MediRoute

MediRoute is an operations platform for fleet telemetry, emergency dispatch, journey status, hospital coordination, and response analytics.

Telemetry source values must distinguish:

- `physical`: readings from identified physical hardware.
- `wokwi`: readings from Wokwi simulation.
- `synthetic`: explicitly generated test or analytics data.
- `historical`: stored readings viewed from history.

Synthetic and Wokwi readings must never be represented as physical-device readings.

## Local setup

1. Configure `backend/.env` using `backend/.env.example` as the variable-name reference.
2. Run the database schema/migrations in the configured PostgreSQL/Supabase project.
3. Start the Flask API.
4. Start the React/Vite frontend.

```powershell
cd backend
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

```powershell
cd frontend
npm install
npm run dev
```

## API

- `GET /health`
- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/auth/me`
- `GET /api/ambulances`
- `GET /api/events/telemetry` (Server-Sent Events)
- `POST /api/telemetry`
- `GET /api/telemetry/recent`
- `GET|POST /api/emergencies`
- `POST /api/emergencies/{id}/status`
- `GET /api/hospitals`
- `GET /api/hospital-responses`
- `POST /api/hospitals/{id}/response`
- `GET /api/analytics/summary`
- `GET /api/analytics/sensors?source=wokwi&ambulance_id=AMB001`
- `GET /api/analytics/sensors/export`
- `POST /api/analytics/synthetic` (generate a labeled dataset; set `persist: true` to store it through the telemetry RPC)

## Wokwi

Open `iot/wokwi/diagram.json` and `iot/wokwi/sketch.ino` in Wokwi. The configured ESP32 uses:

- DHT22 temperature/humidity sensor
- Potentiometer analog input
- Status LED
- HiveMQ MQTT public broker for simulation transport

Wokwi firmware payloads must retain `source: "wokwi"` and be sent only through configured ingestion infrastructure.

## Live analytics and estimates

- The admin dashboard listens to the telemetry Server-Sent Events stream and refreshes the operational views as new readings arrive; it also performs a 30-second fallback refresh.
- The analytics page plots stored time-series measurements, reports speed/battery summary statistics, and lists statistical outliers (absolute z-score at least 2.5).
- **Generate & ingest synthetic series** creates 96 explicitly labeled synthetic observations and inserts them into the telemetry history table only (without updating the live ambulance registry or dispatch eligibility). They appear in the charts with `source: synthetic`; they are not physical-device measurements. The JSON response is also downloaded for offline inspection.
- Dispatch distance is calculated with the Haversine formula. ETA uses a road-routing estimate when the OSRM routing service responds; otherwise it falls back to the ambulance's reported speed with a conservative minimum speed. Both values are estimates, not guaranteed arrival times.
- Driver journey statuses are advanced only by the driver's explicit action; no timer automatically changes a real journey.

## Security

- Do not commit `.env` or credentials. The supplied archive contained local environment/secret files; those are intentionally excluded from the cleaned project package. If any included token/password was ever used, rotate it before deployment.
- Keep server/service keys on the server.
- Validate all request payloads.
- Apply authentication and role authorization to protected operations.
- Use secure, approved MQTT transport before operational deployment.
- Never use this application as a substitute for emergency services.

## Validation

```powershell
cd backend
.venv\Scripts\python.exe -m unittest discover -s tests -v

cd ../frontend
npm run build
```
