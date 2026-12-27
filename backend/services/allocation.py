import json
import math
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
from urllib.request import urlopen


def haversine_km(origin, destination):
    lat1, lon1 = origin
    lat2, lon2 = destination
    radius = 6371.0
    lat_delta = math.radians(lat2 - lat1)
    lon_delta = math.radians(lon2 - lon1)
    a = (
        math.sin(lat_delta / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(lon_delta / 2) ** 2
    )
    return radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _osrm_duration_seconds(origin, destination):
    query = urlencode(
        {
            "overview": "false",
            "steps": "false",
            "annotations": "duration",
        }
    )
    url = (
        "https://router.project-osrm.org/route/v1/driving/"
        f"{origin[1]},{origin[0]};{destination[1]},{destination[0]}?{query}"
    )
    try:
        with urlopen(url, timeout=2.5) as response:
            data = json.loads(response.read().decode("utf-8"))
        if data.get("code") == "Ok" and data.get("routes"):
            return float(data["routes"][0]["duration"])
    except Exception:
        return None
    return None


def choose_ambulance(candidates, emergency_latitude, emergency_longitude):
    eligible = []
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=2)

    for ambulance in candidates:
        if ambulance.get("status") != "available":
            continue
        last_seen = ambulance.get("last_seen")
        if not last_seen:
            continue
        try:
            seen_at = datetime.fromisoformat(last_seen.replace("Z", "+00:00"))
        except (AttributeError, TypeError, ValueError):
            continue
        if seen_at < cutoff:
            continue

        try:
            origin = (
                float(ambulance["latitude"]),
                float(ambulance["longitude"]),
            )
            distance = haversine_km(
                origin,
                (float(emergency_latitude), float(emergency_longitude)),
            )
        except (KeyError, TypeError, ValueError):
            continue
        eligible.append((ambulance, distance))

    eligible.sort(key=lambda item: item[1])
    if not eligible:
        return None

    best = eligible[0][0]
    best_distance = eligible[0][1]
    best_duration = None
    for ambulance, distance in eligible[:5]:
        origin = (float(ambulance["latitude"]), float(ambulance["longitude"]))
        duration = _osrm_duration_seconds(
            origin,
            (float(emergency_latitude), float(emergency_longitude)),
        )
        if duration is None:
            speed_kmh = max(float(ambulance.get("speed") or 30), 20)
            duration = distance / speed_kmh * 3600
        if best_duration is None or duration < best_duration:
            best_duration = duration
            best = ambulance
            best_distance = distance

    best["_distance_km"] = round(best_distance, 2)
    best["_eta_minutes"] = max(1, round(best_duration / 60))

    return best
