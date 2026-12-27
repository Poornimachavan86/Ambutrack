# MediRoute — Enhanced Project

MediRoute is an emergency fleet operations and IoT time-series analytics application.

## What is included

- React 19 + Vite frontend with role-based patient, admin, driver and hospital views.
- Flask API with Supabase/PostgreSQL persistence.
- Ambulance fleet and emergency dispatch workflows.
- Distance and ETA estimates calculated during nearest-available ambulance selection.
- Telemetry ingestion, recent-history queries, SSE event stream and analytics.
- Synthetic time-series generator that persists rows with `source=synthetic` and exports a JSON copy.
- Statistical outlier flags for speed and battery readings.
- Wokwi ESP32 + DHT22 + potentiometer + status LED firmware and Node-RED MQTT flow.
- Refreshed responsive UI with restrained teal/ink palette, glass-like surfaces and GSAP entrance motion.

## Important data labels

`physical`, `wokwi`, `synthetic`, and `historical` are separate provenance values. Synthetic and Wokwi readings are simulations, not physical ambulance readings. ETA is an estimate based on available coordinates and the configured speed assumption; it is not a guaranteed arrival time or live traffic prediction.

## Setup

### 1. Database

Create a Supabase project or PostgreSQL-compatible Supabase database. Run the SQL files in this order:

1. `database/schema.sql`
2. `frontend/migrations/20261227091822_create_medi_route_schema.sql`

Use the same database project for the backend.

### 2. Backend

Copy `backend/.env.example` to `backend/.env` and fill in your own values:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never put this in frontend variables)
- `CORS_ORIGINS`
- `PORT`
- `MEDIROUTE_TELEMETRY_KEY`

Then:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

The API defaults to `http://127.0.0.1:5000`.

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

If the API runs elsewhere, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL`.

### 4. IoT simulation (optional)

Open `iot/wokwi/diagram.json` and `iot/wokwi/sketch.ino` in Wokwi. The ESP32 publishes readings to the MQTT topics documented in the Node-RED flow. Configure the Node-RED environment locally using `iot/node-red/.env.example`; do not commit `.env` files.

## Analytics workflow

- Admin analytics reads stored telemetry from `ambulance_telemetry`.
- Use **Generate synthetic JSON** to create a reproducible synthetic dataset. The API persists the readings with `source=synthetic` and the browser downloads a JSON copy.
- The telemetry charts update through the SSE stream and periodic dashboard refresh.
- Outlier flags use a population Z-score threshold of 2.5. They are review prompts, not medical or mechanical diagnoses.
- Use **Export telemetry CSV** to export stored telemetry.

## Validation

```powershell
cd backend
python -m unittest discover -s tests -v

cd ../frontend
npm run build
npm run lint
```

## Security and operational limitations

- `.env`, credentials, local virtual environments, `node_modules`, build output and local secret files are intentionally excluded from this clean ZIP.
- Never expose the Supabase service-role key in frontend code.
- Use TLS and an authenticated private MQTT broker before connecting physical devices.
- Public MQTT brokers are suitable only for controlled simulation, not production emergency dispatch.
- Do not use this academic project as a substitute for emergency services.
