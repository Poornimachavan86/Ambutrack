import os
from pathlib import Path
import threading
import time
from collections import deque

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_compress import Compress
from supabase import create_client

from routes.ambulance import ambulance_api
from routes.analytics import analytics_api
from routes.auth import auth_api
from routes.emergency import emergency_api
from routes.hospital import hospital_api


load_dotenv(Path(__file__).with_name(".env"))


def create_app(supabase_client=None, auth_client=None):
    flask_app = Flask(__name__)
    Compress(flask_app)
    flask_app.config["COMPRESS_MIMETYPES"] = [
        "application/json",
        "text/html",
        "text/css",
        "application/javascript",
        "text/javascript",
    ]
    flask_app.config["COMPRESS_MIN_SIZE"] = 500
    rate_lock = threading.Lock()
    request_counts = {}
    request_durations = deque(maxlen=1000)

    @flask_app.before_request
    def enforce_api_controls():
        if not request.path.startswith("/api/"):
            return None
        now = time.monotonic()
        window = 60
        limit = int(os.getenv("API_RATE_LIMIT", "120"))
        identity = request.remote_addr or "unknown"
        with rate_lock:
            timestamps = [
                timestamp
                for timestamp in request_counts.get(identity, [])
                if now - timestamp < window
            ]
            if len(timestamps) >= limit:
                return jsonify({"error": "Too many requests. Please retry shortly."}), 429
            timestamps.append(now)
            request_counts[identity] = timestamps
        request.environ["mediroute_request_started"] = time.monotonic()
        return None

    @flask_app.after_request
    def record_api_metrics(response):
        started = request.environ.pop("mediroute_request_started", None)
        if started is not None:
            request_durations.append((time.monotonic() - started) * 1000)
        return response

    if supabase_client is None:
        supabase_url = os.getenv("SUPABASE_URL")
        supabase_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        if not supabase_url:
            raise ValueError("SUPABASE_URL is missing")
        if not supabase_key:
            raise ValueError("SUPABASE_SERVICE_ROLE_KEY is missing")
        supabase_client = create_client(supabase_url, supabase_key)
        if auth_client is None:
            auth_client = create_client(supabase_url, supabase_key).auth

    flask_app.extensions["supabase"] = supabase_client
    flask_app.extensions["auth"] = auth_client or supabase_client.auth

    origins = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ]
    CORS(flask_app, resources={r"/api/*": {"origins": origins}})

    flask_app.register_blueprint(ambulance_api, url_prefix="/api")
    flask_app.register_blueprint(emergency_api, url_prefix="/api")
    flask_app.register_blueprint(hospital_api, url_prefix="/api")
    flask_app.register_blueprint(analytics_api, url_prefix="/api")
    flask_app.register_blueprint(auth_api, url_prefix="/api")

    @flask_app.get("/")
    @flask_app.get("/health")
    def health():
        durations = sorted(request_durations)
        p95 = None
        if durations:
            index = min(len(durations) - 1, int(0.95 * (len(durations) - 1)))
            p95 = round(durations[index], 2)
        return jsonify({
            "project": "MediRoute",
            "status": "ok",
            "metrics": {
                "api_requests_observed": len(durations),
                "p95_api_latency_ms": p95,
            },
        })

    return flask_app


app = create_app()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true",
    )
    