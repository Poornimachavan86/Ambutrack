import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS
from supabase import create_client

from routes.ambulance import ambulance_api
from routes.analytics import analytics_api
from routes.auth import auth_api
from routes.emergency import emergency_api
from routes.hospital import hospital_api


load_dotenv(Path(__file__).with_name(".env"))


def create_app(supabase_client=None, auth_client=None):
    flask_app = Flask(__name__)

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
        return jsonify({"project": "MediRoute", "status": "ok"})

    return flask_app


app = create_app()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true",
    )
    