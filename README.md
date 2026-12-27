# MediRoute

MediRoute is a local college-demo application for ambulance telemetry, nearest-unit dispatch, journey status updates, hospital responses, and response analytics. Wokwi coordinates and the sample hospital locations are simulated; this project is not for real emergency dispatch.

## 1. Configure Supabase

Keep the service-role key only in `backend/.env`. Set:

```text
SUPABASE_URL=your-project-url
SUPABASE_SERVICE_ROLE_KEY=your-server-side-secret
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

In the Supabase SQL editor, run [`database/schema.sql`](./database/schema.sql). The migration adds the tables and RPC functions used by Flask, and seeds clearly labelled simulated hospitals. It does not delete existing telemetry rows.

## 2. Start Flask

```powershell
cd backend
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

The API listens on `http://127.0.0.1:5000`. Useful routes:

- `GET /health`
- `POST /api/telemetry`
- `GET /api/ambulances`
- `GET|POST /api/emergencies`
- `POST /api/emergencies/{id}/status`
- `GET /api/hospitals`
- `POST /api/hospitals/{id}/response`
- `GET /api/analytics/summary`

## 3. Start the React dashboard

In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local Vite URL printed in the terminal. Set `VITE_API_URL` in `frontend/.env.local` only if Flask is hosted somewhere other than `http://127.0.0.1:5000`.

## 4. Start telemetry

1. In Wokwi, add the `PubSubClient` library and use [`iot/wokwi/sketch.ino`](./iot/wokwi/sketch.ino).
2. Start Node-RED and import [`iot/node-red/flows.json`](./iot/node-red/flows.json), then deploy it.
3. Set `THINGSBOARD_TOKEN_AMB001`, `THINGSBOARD_TOKEN_AMB002`, and `THINGSBOARD_TOKEN_AMB003` in the Node-RED process environment for the devices you created. The flow selects the token from `ambulance_id`; tokens are intentionally not stored in the exported flow.
4. Start the Wokwi simulation. Node-RED forwards messages to Flask and ThingsBoard.

The sample uses the public, unencrypted HiveMQ broker and OpenStreetMap tiles. Only synthetic demo telemetry should be sent through this pipeline.

## Demo limitations

The driver and hospital consoles are demonstration controls, not authenticated roles. The API uses the Supabase service-role key and must remain server-side. Before any real deployment, add Supabase Auth and per-role authorization, secure the MQTT transport, and replace simulated hospitals and GPS with verified operational data. Never use this project to request or coordinate real emergency care.