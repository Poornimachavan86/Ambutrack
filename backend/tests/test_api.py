import os
import unittest
from types import SimpleNamespace

from app import create_app
from services.tracking import normalize_telemetry


class FakeRpc:
    def __init__(self, data):
        self.data = data

    def execute(self):
        return SimpleNamespace(data=self.data)


class FakeNot:
    def __init__(self, query):
        self.query = query

    def is_(self, *_args):
        return self.query


class FakeQuery:
    def __init__(self, data=None):
        self.data = data or []
        self.not_ = FakeNot(self)

    def select(self, *_args):
        return self

    def eq(self, *_args):
        return self

    def gte(self, *_args):
        return self

    def execute(self):
        return SimpleNamespace(data=self.data)

    def insert(self, data):
        self.data = data
        return self


class FakeAuth:
    def __init__(self, role="patient", ambulance_id="AMB001", hospital_id=2):
        self.role = role
        self.ambulance_id = ambulance_id
        self.hospital_id = hospital_id

    def get_user(self, _token):
        return SimpleNamespace(
            user=SimpleNamespace(
                id="11111111-1111-1111-1111-111111111111",
                email=f"{self.role}@mediroute.test",
                user_metadata={
                    "role": self.role,
                    "ambulance_id": self.ambulance_id,
                    "hospital_id": self.hospital_id,
                },
            )
        )


class FakeSupabase:
    def __init__(self, rpc_data=None, role="patient"):
        self.rpc_data = rpc_data
        self.calls = []
        self.auth = FakeAuth(role=role)

    def table(self, _name):
        return FakeQuery([])

    def rpc(self, name, params):
        self.calls.append((name, params))
        return FakeRpc(self.rpc_data)


class TelemetryValidationTests(unittest.TestCase):
    def test_normalizes_wokwi_short_coordinate_names(self):
        telemetry = normalize_telemetry(
            {
                "ambulance_id": " AMB001 ",
                "lat": "17.385",
                "lng": "78.4867",
                "speed": "32.5",
                "battery": 94,
            }
        )

        self.assertEqual(telemetry["ambulance_id"], "AMB001")
        self.assertEqual(telemetry["latitude"], 17.385)
        self.assertEqual(telemetry["longitude"], 78.4867)
        self.assertEqual(telemetry["speed"], 32.5)

    def test_rejects_non_finite_or_out_of_range_values(self):
        for payload in (
            {"ambulance_id": "A", "lat": float("nan"), "lng": 78.4},
            {"ambulance_id": "A", "lat": 91, "lng": 78.4},
            {"ambulance_id": "A", "lat": 17.3, "lng": 181},
            {"ambulance_id": "A", "lat": 17.3, "lng": 78.4, "battery": 101},
        ):
            with self.subTest(payload=payload):
                with self.assertRaises(ValueError):
                    normalize_telemetry(payload)

    def test_invalid_request_is_rejected_before_database_call(self):
        client = FakeSupabase()
        app = create_app(client)
        response = app.test_client().post(
            "/api/telemetry",
            json={"ambulance_id": "AMB001", "lat": 200, "lng": 78},
            headers={"X-MediRoute-Key": os.getenv("MEDIROUTE_TELEMETRY_KEY")},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(client.calls, [])

    def test_emergency_request_uses_transactional_dispatch_rpc(self):
        created = {
            "emergency": {"id": 8, "status": "dispatched"},
            "ambulance": {"ambulance_id": "AMB001"},
        }
        client = FakeSupabase(created)
        response = create_app(client).test_client().post(
            "/api/emergencies",
            json={"lat": 17.385, "lng": 78.4867},
            headers={"Authorization": "Bearer test-token"},
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json(), created)
        self.assertEqual(client.calls[0][0], "create_emergency_and_dispatch")

    def test_invalid_journey_step_is_rejected_before_database_call(self):
        client = FakeSupabase(role="driver")
        response = create_app(client).test_client().post(
            "/api/emergencies/8/status",
            json={"ambulance_id": "AMB001", "status": "teleport"},
            headers={"Authorization": "Bearer test-token"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(client.calls, [])

    def test_valid_wokwi_payload_is_saved_via_atomic_rpc(self):
        saved = {
            "ambulance": {"ambulance_id": "AMB001", "status": "available"},
            "telemetry": {"latitude": 17.385, "longitude": 78.4867},
        }
        client = FakeSupabase(saved)
        app = create_app(client)
        response = app.test_client().post(
            "/api/telemetry",
            json={
                "ambulance_id": "AMB001",
                "lat": 17.385,
                "lng": 78.4867,
                "speed": 32.5,
                "battery": 94,
                "source": "wokwi",
            },
            headers={"X-MediRoute-Key": os.getenv("MEDIROUTE_TELEMETRY_KEY")},
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json()["telemetry"], saved["telemetry"])
        self.assertEqual(client.calls[0][0], "record_ambulance_telemetry")
        self.assertEqual(client.calls[0][1]["p_ambulance_id"], "AMB001")
        self.assertEqual(client.calls[0][1]["p_source"], "wokwi")

    def test_synthetic_dataset_is_explicitly_labeled(self):
        client = FakeSupabase(role="admin")
        response = create_app(client).test_client().post(
            "/api/analytics/synthetic",
            json={"count": 24, "seed": "mediroute-test", "ambulance_id": "SYNTH-001"},
            headers={"Authorization": "Bearer test-token"},
        )

        self.assertEqual(response.status_code, 201)
        payload = response.get_json()
        self.assertEqual(payload["count"], 24)
        self.assertTrue(all(row["source"] == "synthetic" for row in payload["rows"]))


if __name__ == "__main__":
    unittest.main()
