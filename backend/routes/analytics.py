from collections import Counter
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, jsonify, request, Response
import math
import random
import statistics
from io import StringIO
import csv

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


@analytics_api.get("/analytics/sensors")
@require_role("admin")
def sensor_analytics():
    source = request.args.get("source")
    ambulance_id = request.args.get("ambulance_id")
    try:
        query = (
            _db()
            .table("ambulance_telemetry")
            .select("ambulance_id,recorded_at,latitude,longitude,speed,battery,temperature,humidity,analog_input,source")
            .order("recorded_at", desc=True)
            .limit(2000)
        )
        if source:
            query = query.eq("source", source)
        if ambulance_id:
            query = query.eq("ambulance_id", ambulance_id)
        rows = query.execute().data or []

        def stats(field):
            values = [
                float(row[field])
                for row in rows
                if row.get(field) is not None and math.isfinite(float(row[field]))
            ]
            if not values:
                return {"count": 0, "mean": None, "median": None, "minimum": None,
                        "maximum": None, "standard_deviation": None}
            deviation = statistics.pstdev(values) if len(values) > 1 else 0
            return {
                "count": len(values),
                "mean": round(statistics.fmean(values), 3),
                "median": round(statistics.median(values), 3),
                "minimum": round(min(values), 3),
                "maximum": round(max(values), 3),
                "standard_deviation": round(deviation, 3),
            }

        anomalies = []
        for field in ("speed", "battery"):
            field_rows = [row for row in rows if row.get(field) is not None]
            values = [float(row[field]) for row in field_rows]
            if len(values) < 3:
                continue
            mean = statistics.fmean(values)
            deviation = statistics.pstdev(values)
            if deviation == 0:
                continue
            for row, value in zip(field_rows, values):
                if abs((value - mean) / deviation) >= 2.5:
                    anomalies.append({
                        "ambulance_id": row.get("ambulance_id"),
                        "field": field,
                        "value": value,
                        "recorded_at": row.get("recorded_at"),
                        "source": row.get("source"),
                    })

        sources = Counter(row.get("source", "unknown") for row in rows)
        return jsonify({
            "count": len(rows),
            "sources": dict(sources),
            "speed": stats("speed"),
            "battery": stats("battery"),
            "anomalies": anomalies[:100],
            "threshold_alerts": [
                {
                    "ambulance_id": row.get("ambulance_id"),
                    "type": "low_battery",
                    "value": row.get("battery"),
                    "recorded_at": row.get("recorded_at"),
                    "source": row.get("source"),
                }
                for row in rows
                if row.get("battery") is not None and float(row["battery"]) < 25
            ][:100],
            "series": [
                {
                    "recorded_at": row.get("recorded_at"),
                    "speed": row.get("speed"),
                    "battery": row.get("battery"),
                    "temperature": row.get("temperature"),
                    "humidity": row.get("humidity"),
                    "analog_input": row.get("analog_input"),
                    "latitude": row.get("latitude"),
                    "longitude": row.get("longitude"),
                    "source": row.get("source"),
                    "ambulance_id": row.get("ambulance_id"),
                }
                for row in reversed(rows[:500])
            ],
        })
    except Exception:
        current_app.logger.exception("Failed to calculate sensor analytics")
        return jsonify({"error": "Unable to calculate sensor analytics."}), 502


@analytics_api.get("/analytics/sensors/export")
@require_role("admin")
def export_sensor_analytics():
    source = request.args.get("source")
    try:
        query = (
            _db()
            .table("ambulance_telemetry")
            .select("ambulance_id,recorded_at,latitude,longitude,speed,battery,temperature,humidity,analog_input,source")
            .order("recorded_at", desc=True)
            .limit(2000)
        )
        if source:
            query = query.eq("source", source)
        rows = query.execute().data or []
        output = StringIO()
        writer = csv.DictWriter(
            output,
            fieldnames=["ambulance_id", "recorded_at", "latitude", "longitude", "speed", "battery", "temperature", "humidity", "analog_input", "source"],
        )
        writer.writeheader()
        writer.writerows(rows)
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": "attachment; filename=sensor-telemetry.csv"},
        )
    except Exception:
        current_app.logger.exception("Failed to export sensor analytics")
        return jsonify({"error": "Unable to export sensor analytics."}), 502


@analytics_api.post("/analytics/synthetic")
@require_role("admin")
def generate_synthetic_analytics():
    payload = request.get_json(silent=True) or {}
    try:
        count = min(max(int(payload.get("count", 96)), 1), 1000)
    except (TypeError, ValueError):
        return jsonify({"error": "count must be an integer."}), 400
    seed = payload.get("seed")
    rng = random.Random(str(seed) if seed is not None else None)
    ambulance_id = str(payload.get("ambulance_id", "SYNTH-001")).strip()[:80]
    now = datetime.now(timezone.utc)
    rows = []
    battery = 92.0
    persist = bool(payload.get("persist", False))
    for index in range(count):
        timestamp = now - timedelta(minutes=5 * (count - index - 1))
        speed = 32 + 7 * math.sin(index / 8) + rng.gauss(0, 2.2)
        battery = max(15.0, battery - rng.uniform(0.01, 0.12))
        if count >= 20 and index in {count // 3, count - 7}:
            speed += 35
            battery -= 18
        # A small deterministic coordinate drift makes the generated route series
        # usable in map/time-series views without presenting it as physical GPS.
        latitude = 17.3850 + 0.012 * math.sin(index / 18)
        longitude = 78.4867 + 0.014 * math.cos(index / 18)
        rows.append({
            "ambulance_id": ambulance_id,
            "latitude": round(latitude, 6),
            "longitude": round(longitude, 6),
            "recorded_at": timestamp.isoformat(),
            "speed": round(max(0, speed), 2),
            "battery": round(max(0, battery), 2),
            "temperature": round(24 + 3 * math.sin(index / 12) + rng.gauss(0, 0.35), 2),
            "humidity": round(max(20, min(95, 58 + 8 * math.cos(index / 15) + rng.gauss(0, 1.5))), 2),
            "analog_input": round(max(0, min(4095, 2100 + 900 * math.sin(index / 10) + rng.gauss(0, 80))), 2),
            "source": "synthetic",
        })

    persisted = False
    if persist:
        try:
            # Insert only into the telemetry history table. Do not call the live
            # device RPC here: that RPC updates the fleet heartbeat/location and
            # could make a synthetic unit eligible for real dispatch.
            _db().table("ambulance_telemetry").insert(rows).execute()
            persisted = True
        except Exception:
            current_app.logger.exception("Failed to persist generated synthetic telemetry")
            return jsonify({"error": "Synthetic readings were generated but could not be stored. Check the telemetry RPC and database migration."}), 502

    return jsonify({
        "label": "Explicitly generated synthetic IoT measurements",
        "count": len(rows),
        "persisted": persisted,
        "rows": rows,
    })