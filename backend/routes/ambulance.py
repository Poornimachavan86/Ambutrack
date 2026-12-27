from datetime import datetime, timezone
import os
import time
import json

from flask import Blueprint, current_app, jsonify, request, Response, stream_with_context

from services.tracking import normalize_telemetry, parse_rpc_result


ambulance_api = Blueprint("ambulance_api", __name__)


def _db():
    return current_app.extensions["supabase"]


@ambulance_api.get("/ambulances")
@ambulance_api.get("/ambulances/latest")
def list_ambulances():
    try:
        result = (
            _db()
            .table("ambulances")
            .select("*")
            .order("last_seen", desc=True)
            .execute()
        )
        now = datetime.now(timezone.utc)
        ambulances = []
        for row in result.data:
            last_seen = row.get("last_seen")
            online = False
            if last_seen:
                try:
                    seen_at = datetime.fromisoformat(last_seen.replace("Z", "+00:00"))
                    online = (now - seen_at).total_seconds() <= 120
                except (AttributeError, TypeError, ValueError):
                    current_app.logger.warning(
                        "Invalid last_seen value for ambulance %s",
                        row.get("ambulance_id"),
                    )
            ambulances.append({**row, "online": online})
        return jsonify(ambulances)
    except Exception:
        current_app.logger.exception("Failed to retrieve ambulance data")
        return jsonify({"error": "Unable to retrieve ambulance data."}), 502


@ambulance_api.get("/telemetry/recent")
def recent_telemetry():
    try:
        result = (
            _db()
            .table("ambulance_telemetry")
            .select("*")
            .order("recorded_at", desc=True)
            .limit(100)
            .execute()
        )
        return jsonify(result.data)
    except Exception:
        current_app.logger.exception("Failed to retrieve telemetry")
        return jsonify({"error": "Unable to retrieve telemetry."}), 502


@ambulance_api.get("/events/telemetry")
def telemetry_events():
    def stream():
        while True:
            try:
                result = (
                    _db()
                    .table("ambulance_telemetry")
                    .select("*")
                    .order("recorded_at", desc=True)
                    .limit(100)
                    .execute()
                )
                yield "event: telemetry\n"
                yield f"data: {json.dumps(result.data, default=str)}\n\n"
            except Exception:
                yield "event: error\n"
                yield 'data: {"error":"Unable to read telemetry."}\n\n'
            time.sleep(5)

    return Response(
        stream_with_context(stream()),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

@ambulance_api.post("/telemetry")
def receive_telemetry():
    telemetry_key = os.getenv("MEDIROUTE_TELEMETRY_KEY")
    if (
        telemetry_key
        and request.headers.get("X-MediRoute-Key") != telemetry_key
    ):
        return jsonify({"error": "Invalid telemetry key."}), 401

    try:
        telemetry = normalize_telemetry(request.get_json(silent=True))
    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    try:
        result = _db().rpc(
            "record_ambulance_telemetry",
            {
                "p_ambulance_id": telemetry["ambulance_id"],
                "p_latitude": telemetry["latitude"],
                "p_longitude": telemetry["longitude"],
                "p_speed": telemetry["speed"],
                "p_battery": telemetry["battery"],
                "p_source": telemetry["source"],
                "p_temperature": telemetry["temperature"],
                "p_humidity": telemetry["humidity"],
                "p_analog_input": telemetry["analog_input"],
            },
        ).execute()
        record = parse_rpc_result(result.data)
        if not record:
            current_app.logger.error("Telemetry RPC returned no record")
            return jsonify({"error": "Telemetry could not be saved."}), 502
        return jsonify({"success": True, **record}), 201
    except Exception:
        current_app.logger.exception("Failed to save ambulance telemetry")
        return jsonify({"error": "Unable to save telemetry. Check the Supabase migration."}), 502