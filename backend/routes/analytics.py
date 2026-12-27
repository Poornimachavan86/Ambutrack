from collections import Counter
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, jsonify

from routes.auth import require_role


analytics_api = Blueprint("analytics_api", __name__)


def _db():
    return current_app.extensions["supabase"]


def _parse_timestamp(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, TypeError, ValueError):
        return None


@analytics_api.get("/analytics/summary")
@require_role("admin")
def summary():
    try:
        emergencies = (
            _db()
            .table("emergencies")
            .select("id,status,created_at,dispatched_at,completed_at")
            .limit(1000)
            .execute()
            .data
        )
        ambulances = (
            _db()
            .table("ambulances")
            .select("ambulance_id,status,last_seen")
            .limit(1000)
            .execute()
            .data
        )
        responses = (
            _db()
            .table("hospital_responses")
            .select("response")
            .limit(1000)
            .execute()
            .data
        )

        statuses = Counter(row.get("status", "unknown") for row in emergencies)
        response_statuses = Counter(row.get("response", "unknown") for row in responses)
        durations = []
        daily_counts = Counter()
        cutoff = datetime.now(timezone.utc).date() - timedelta(days=6)
        now = datetime.now(timezone.utc)
        online_available = 0
        assigned_count = 0
        for ambulance in ambulances:
            if ambulance.get("status") == "assigned":
                assigned_count += 1
            last_seen = _parse_timestamp(ambulance.get("last_seen"))
            if (
                ambulance.get("status") == "available"
                and last_seen
                and (now - last_seen).total_seconds() <= 120
            ):
                online_available += 1

        for row in emergencies:
            created = _parse_timestamp(row.get("created_at"))
            dispatched = _parse_timestamp(row.get("dispatched_at"))
            if created and dispatched:
                durations.append((dispatched - created).total_seconds())
            if created and created.date() >= cutoff:
                daily_counts[created.date().isoformat()] += 1

        daily = []
        for offset in range(7):
            day = (cutoff + timedelta(days=offset)).isoformat()
            daily.append({"date": day, "emergencies": daily_counts[day]})

        active_count = sum(
            1
            for row in emergencies
            if row.get("status")
            in {
                "pending",
                "dispatched",
                "reached_incident",
                "patient_picked_up",
                "reached_hospital",
            }
        )

        return jsonify(
            {
                "total_emergencies": len(emergencies),
                "active_emergencies": active_count,
                "completed_emergencies": statuses.get("completed", 0),
                "available_ambulances": online_available,
                "assigned_ambulances": assigned_count,
                "accepted_hospital_responses": response_statuses.get("accepted", 0),
                "rejected_hospital_responses": response_statuses.get("rejected", 0),
                "average_dispatch_seconds": (
                    round(sum(durations) / len(durations)) if durations else None
                ),
                "emergency_statuses": dict(statuses),
                "daily": daily,
            }
        )
    except Exception:
        current_app.logger.exception("Failed to calculate analytics")
        return jsonify({"error": "Unable to calculate analytics."}), 502