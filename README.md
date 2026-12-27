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
- `POST /api/analytics/synthetic`

## Wokwi

Open `iot/wokwi/diagram.json` and `iot/wokwi/sketch.ino` in Wokwi. The configured ESP32 uses:

- DHT22 temperature/humidity sensor
- Potentiometer analog input
- Status LED
- HiveMQ MQTT public broker for simulation transport

Wokwi firmware payloads must retain `source: "wokwi"` and be sent only through configured ingestion infrastructure.

## Security

- Do not commit `.env` or credentials.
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
