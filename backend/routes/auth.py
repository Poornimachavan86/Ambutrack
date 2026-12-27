from functools import wraps

from flask import Blueprint, current_app, g, jsonify, request


auth_api = Blueprint("auth_api", __name__)
VALID_ROLES = {"patient", "admin", "driver", "hospital"}


def _auth():
    return current_app.extensions["auth"]


def _user_data(response):
    user = getattr(response, "user", None)
    if user is None:
        return None
    metadata = getattr(user, "user_metadata", {}) or {}
    role = str(metadata.get("role", "patient")).strip().lower()
    return {
        "id": getattr(user, "id", None),
        "email": getattr(user, "email", None),
        "role": role if role in VALID_ROLES else "patient",
        "ambulance_id": metadata.get("ambulance_id"),
        "hospital_id": metadata.get("hospital_id"),
    }


def require_auth(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        authorization = request.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            return jsonify({"error": "Authentication is required."}), 401
        token = authorization.removeprefix("Bearer ").strip()
        try:
            response = _auth().get_user(token)
            user = _user_data(response)
        except Exception:
            current_app.logger.exception("Failed to verify Supabase access token")
            return jsonify({"error": "Authentication failed."}), 401
        if not user:
            return jsonify({"error": "Authentication failed."}), 401
        g.auth_user = user
        return view(*args, **kwargs)

    return wrapped


def require_role(*allowed_roles):
    def decorator(view):
        @wraps(view)
        @require_auth
        def wrapped(*args, **kwargs):
            if g.auth_user["role"] not in allowed_roles:
                return jsonify({"error": "You do not have permission for this action."}), 403
            return view(*args, **kwargs)

        return wrapped

    return decorator


@auth_api.post("/auth/register")
def register():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object."}), 400

    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    if "@" not in email or len(email) > 254:
        return jsonify({"error": "A valid email is required."}), 400
    if len(password) < 8 or len(password) > 72:
        return jsonify({"error": "Password must be between 8 and 72 characters."}), 400

    try:
        response = _auth().sign_up(
            {
                "email": email,
                "password": password,
                "options": {"data": {"role": "patient"}},
            }
        )
        user = _user_data(response)
        session = getattr(response, "session", None)
        if not user:
            return jsonify({"error": "Registration did not create a user."}), 400
        return (
            jsonify(
                {
                    "user": user,
                    "access_token": getattr(session, "access_token", None),
                    "refresh_token": getattr(session, "refresh_token", None),
                }
            ),
            201,
        )
    except Exception as error:
        message = str(error).lower()
        current_app.logger.info("Registration rejected for %s: %s", email, error)
        if "already" in message or "registered" in message or "exist" in message:
            return jsonify({
                "error": "An account with this email already exists.",
                "code": "EMAIL_EXISTS",
            }), 409
        return jsonify({
            "error": "Registration failed. Check your account settings or Supabase configuration.",
            "code": "REGISTRATION_FAILED",
        }), 400


@auth_api.post("/auth/login")
def login():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object."}), 400

    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    role = str(payload.get("role", "patient")).strip().lower()
    if "@" not in email or not password:
        return jsonify({"error": "Email and password are required."}), 400
    if role not in VALID_ROLES:
        return jsonify({"error": "Unsupported role."}), 400

    try:
        response = _auth().sign_in_with_password(
            {"email": email, "password": password}
        )
        user = _user_data(response)
        session = getattr(response, "session", None)
        if not user or user["role"] != role:
            return jsonify({"error": "This account does not have that role."}), 403
        return jsonify(
            {
                "user": user,
                "access_token": getattr(session, "access_token", None),
                "refresh_token": getattr(session, "refresh_token", None),
            }
        )
    except Exception as error:
        current_app.logger.info("Sign-in rejected for %s: %s", email, error)
        return jsonify({
            "error": "Invalid email or password.",
            "code": "INVALID_CREDENTIALS",
        }), 401


@auth_api.get("/auth/me")
@require_auth
def me():
    return jsonify({"user": g.auth_user})
