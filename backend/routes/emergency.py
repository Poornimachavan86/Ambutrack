from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, g, jsonify, request

from routes.auth import require_role
from services.allocation import choose_ambulance
from services.tracking import parse_rpc_result


emergency_api = Blueprint("emergency_api", __name__)
JOURNEY_STATES = {
    "reached_incident",
    "patient_picked_up",
    "reached_hospital",
    "completed",
}


def _db():
    return current_app.extensions["supabase"]


def _rpc_object(data):
    value = parse_rpc_result(data)
    if isinstance(value, dict) and "result" in value:
        return value["result"]
    return value


@emergency_api.route("/emergencies", methods=["GET", "POST"])
@require_role("patient", "admin", "driver", "hospital")
def emergencies():
    if request.method == "GET":
        try:
            query = _db().table("emergencies").select("*")
            role = g.auth_user["role"]
            if role == "patient":
                query = query.eq("patient_id", g.auth_user["id"])
            elif role == "driver":
                ambulance_id = g.auth_user.get("ambulance_id")
                if not ambulance_id:
                    return jsonify([])
                query = query.eq("assigned_ambulance_id", ambulance_id)
            elif role == "hospital":
                query = query.in_("status", ["dispatched", "reached_incident", "patient_picked_up", "reached_hospital"])
            result = query.order("created_at", desc=True).limit(100).execute()
            return jsonify(result.data)
        except Exception:
            current_app.logger.exception("Failed to retrieve emergencies")
            return jsonify({"error": "Unable to retrieve emergencies."}), 502

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object."}), 400
    try:
        latitude = float(payload.get("latitude", payload.get("lat")))
        longitude = float(payload.get("longitude", payload.get("lng")))
    except (TypeError, ValueError):
        return jsonify({"error": "Valid latitude and longitude are required."}), 400
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        return jsonify({"error": "Coordinates are outside valid ranges."}), 400

    description = str(payload.get("description", "Emergency request")).strip()
    if len(description) > 500:
        return jsonify({"error": "description must be at most 500 characters."}), 400

    if g.auth_user["role"] not in {"patient", "admin"}:
        return jsonify({"error": "This account cannot create emergency requests."}), 403, 403

    try:
        cutoff = (datetime.now(timezone.utc) - timedelta(minutes=2)).isoformat()
        candidates = (
            _db()
            .table("ambulances")
            .select("*")
            .eq("status", "available")
            .not_.is_("latitude", "null")
            .not_.is_("longitude", "null")
            .gte("last_seen", cutoff)
            .execute()
            .data
        )
        preferred = choose_ambulance(candidates, latitude, longitude)
        preferred_id = preferred["ambulance_id"] if preferred else None
        estimated_distance = preferred.get("_distance_km") if preferred else None
        estimated_eta = preferred.get("_eta_minutes") if preferred else None

        result = _db().rpc(
            "create_emergency_and_dispatch",
            {
                "p_latitude": latitude,
                "p_longitude": longitude,
                "p_description": description or "Emergency request",
                "p_patient_id": g.auth_user["id"],
                "p_preferred_ambulance_id": preferred_id,
                "p_estimated_distance_km": estimated_distance,
                "p_estimated_eta_minutes": estimated_eta,
            },
        ).execute()
        emergency = _rpc_object(result.data)
        if not emergency:
            current_app.logger.error("Dispatch RPC returned no emergency")
            return jsonify({"error": "Emergency could not be created."}), 502
        return jsonify(emergency), 201
    except Exception:
        current_app.logger.exception("Failed to create and dispatch emergency")
        return jsonify({"error": "Unable to dispatch. Check the Supabase migration."}), 502


@emergency_api.get("/emergencies/<int:emergency_id>/events")
@require_role("patient", "admin", "driver", "hospital")
def emergency_events(emergency_id):
    try:
        result = (
            _db()
            .table("journey_events")
            .select("*")
            .eq("emergency_id", emergency_id)
            .order("created_at")
            .execute()
        )
        return jsonify(result.data)
    except Exception:
        current_app.logger.exception("Failed to retrieve journey events")
        return jsonify({"error": "Unable to retrieve journey events."}), 502


@emergency_api.post("/emergencies/<int:emergency_id>/status")
@require_role("driver", "admin")
def update_emergency_status(emergency_id):
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object."}), 400

    status = payload.get("status")
    ambulance_id = str(payload.get("ambulance_id", "")).strip()
    if status not in JOURNEY_STATES:
        return jsonify({"error": "Unsupported journey status."}), 400
    if not ambulance_id:
        return jsonify({"error": "ambulance_id is required."}), 400
    if g.auth_user["role"] == "driver":
        expected_ambulance = g.auth_user.get("ambulance_id")
        if not expected_ambulance or expected_ambulance != ambulance_id:
            return jsonify({"error": "This journey is not assigned to your account."}), 403

    try:
        result = _db().rpc(
            "advance_emergency",
            {
                "p_emergency_id": emergency_id,
                "p_ambulance_id": ambulance_id,
                "p_new_status": status,
            },
        ).execute()
        updated = _rpc_object(result.data)
        if not updated:
            current_app.logger.error("Emergency status RPC returned no record")
            return jsonify({"error": "Emergency status was not updated."}), 502
        return jsonify(updated)
    except Exception as error:
        error_code = getattr(error, "code", None)
        if error_code in {"P0002", "22023", "42501"}:
            current_app.logger.info(
                "Rejected journey update for emergency %s: %s",
                emergency_id,
                error_code,
            )
            return jsonify({"error": "Assignment or journey transition is not valid."}), 409
        current_app.logger.exception("Failed to update emergency %s", emergency_id)
        return jsonify({"error": "Unable to update status. Check the Supabase migration."}), 502