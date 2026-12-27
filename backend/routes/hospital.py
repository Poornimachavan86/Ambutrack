from datetime import datetime, timezone

from flask import Blueprint, current_app, g, jsonify, request

from routes.auth import require_role


hospital_api = Blueprint("hospital_api", __name__)


def _db():
    return current_app.extensions["supabase"]


@hospital_api.get("/hospitals")
@require_role("admin", "hospital")
def hospitals():
    try:
        result = (
            _db()
            .table("hospitals")
            .select("*")
            .eq("active", True)
            .order("name")
            .execute()
        )
        return jsonify(result.data)
    except Exception:
        current_app.logger.exception("Failed to retrieve hospitals")
        return jsonify({"error": "Unable to retrieve hospitals."}), 502


@hospital_api.get("/hospital-responses")
@require_role("admin", "hospital")
def all_hospital_responses():
    try:
        result = (
            _db()
            .table("hospital_responses")
            .select("*")
            .order("updated_at", desc=True)
            .limit(500)
            .execute()
        )
        return jsonify(result.data)
    except Exception:
        current_app.logger.exception("Failed to retrieve hospital responses")
        return jsonify({"error": "Unable to retrieve hospital responses."}), 502


@hospital_api.get("/hospitals/<int:hospital_id>/responses")
@require_role("admin", "hospital")
def hospital_responses(hospital_id):
    try:
        result = (
            _db()
            .table("hospital_responses")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("updated_at", desc=True)
            .limit(100)
            .execute()
        )
        return jsonify(result.data)
    except Exception:
        current_app.logger.exception("Failed to retrieve hospital responses")
        return jsonify({"error": "Unable to retrieve hospital responses."}), 502


@hospital_api.post("/hospitals/<int:hospital_id>/response")
@require_role("admin", "hospital")
def respond_to_emergency(hospital_id):
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object."}), 400
    if g.auth_user["role"] == "hospital":
        expected_hospital = g.auth_user.get("hospital_id")
        if expected_hospital is None or str(expected_hospital) != str(hospital_id):
            return jsonify({"error": "This hospital is not assigned to your account."}), 403

    try:
        emergency_id = int(payload.get("emergency_id"))
    except (TypeError, ValueError):
        return jsonify({"error": "A valid emergency_id is required."}), 400

    response = payload.get("response")
    if response not in {"accepted", "rejected"}:
        return jsonify({"error": "response must be accepted or rejected."}), 400
    readiness = str(payload.get("readiness", "pending"))
    if readiness not in {"pending", "preparing", "ready"}:
        return jsonify({"error": "Unsupported readiness value."}), 400

    record = {
        "hospital_id": hospital_id,
        "emergency_id": emergency_id,
        "response": response,
        "readiness": readiness,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        result = (
            _db()
            .table("hospital_responses")
            .upsert(record, on_conflict="hospital_id,emergency_id")
            .execute()
        )
        saved = result.data[0] if result.data else record
        if response == "accepted":
            (
                _db()
                .table("emergencies")
                .update({"hospital_id": hospital_id})
                .eq("id", emergency_id)
                .execute()
            )
        return jsonify(saved)
    except Exception:
        current_app.logger.exception(
            "Failed to save hospital response for emergency %s", emergency_id
        )
        return jsonify({"error": "Unable to save hospital response."}), 502