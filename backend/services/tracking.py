import math


def normalize_telemetry(payload):
    if not isinstance(payload, dict):
        raise ValueError("Expected a JSON object.")

    ambulance_id = str(payload.get("ambulance_id", "")).strip()
    if not ambulance_id or len(ambulance_id) > 80:
        raise ValueError("ambulance_id is required and must be at most 80 characters.")

    latitude = _finite_number(payload.get("latitude", payload.get("lat")), "latitude")
    longitude = _finite_number(payload.get("longitude", payload.get("lng")), "longitude")
    speed = _finite_number(payload.get("speed", 0), "speed")
    battery = _finite_number(payload.get("battery", 0), "battery")
    temperature = _finite_number(payload.get("temperature", 0), "temperature")
    humidity = _finite_number(payload.get("humidity", 0), "humidity")
    analog_input = _finite_number(payload.get("analog_input", 0), "analog_input")
    source = str(payload.get("source", "physical")).strip().lower()
    if source not in {"physical", "wokwi", "synthetic", "historical"}:
        raise ValueError("source must be physical, wokwi, synthetic, or historical.")

    if not -90 <= latitude <= 90:
        raise ValueError("latitude must be between -90 and 90.")
    if not -180 <= longitude <= 180:
        raise ValueError("longitude must be between -180 and 180.")
    if not 0 <= speed <= 300:
        raise ValueError("speed must be between 0 and 300.")
    if not 0 <= battery <= 100:
        raise ValueError("battery must be between 0 and 100.")

    return {
        "ambulance_id": ambulance_id,
        "latitude": latitude,
        "longitude": longitude,
        "speed": speed,
        "battery": battery,
        "temperature": temperature,
        "humidity": humidity,
        "analog_input": analog_input,
        "source": source,
    }


def _finite_number(value, field):
    try:
        number = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{field} must be a number.") from error
    if not math.isfinite(number):
        raise ValueError(f"{field} must be finite.")
    return number


def parse_rpc_result(data):
    if isinstance(data, list):
        return data[0] if data else None
    return data