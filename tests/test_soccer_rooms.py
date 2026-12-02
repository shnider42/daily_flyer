"""HTTP and real-authority checks for the independent two-seat soccer API."""
import shutil
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from flask import Flask

from daily_flyer.sports_rooms import (
    AuthorityUnavailable,
    HockeyAuthority,
    SoccerAuthority,
    create_hockey_rooms_blueprint,
    create_soccer_rooms_blueprint,
)

ROOT = Path(__file__).resolve().parents[1]
PREFIX = "/api/v1/soccer/rooms"


class FakeAuthority:
    def __init__(self):
        self.calls = []
        self.response = {"result": {"ok": True}}

    def call(self, payload):
        self.calls.append(payload)
        if isinstance(self.response, Exception):
            raise self.response
        return self.response


class SoccerRoomRoutes(unittest.TestCase):
    def setUp(self):
        self.soccer = FakeAuthority()
        self.hockey = FakeAuthority()
        app = Flask(__name__)
        app.register_blueprint(create_soccer_rooms_blueprint(ROOT, authority=self.soccer))
        app.register_blueprint(create_hockey_rooms_blueprint(ROOT, authority=self.hockey))
        self.client = app.test_client()

    def test_sport_routes_are_independent_and_private_responses_are_not_cached(self):
        response = self.client.get(PREFIX + "/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.client.post(PREFIX + "/abc123", json={"op": "poll", "token": "soccer-private", "seq": 0})
        self.assertEqual(self.soccer.calls[-1], {"op": "poll", "token": "soccer-private", "seq": 0, "code": "ABC123"})
        self.assertEqual(self.hockey.calls, [])
        self.client.get("/api/v1/hockey/rooms/health")
        self.assertEqual(self.hockey.calls, [{"op": "health"}])

    def test_invalid_json_foreign_origins_and_oversized_payloads_do_not_reach_authority(self):
        for data in ["{", "[]", '{"x":NaN}', '{"x":1e999}', '{"name":"\\ud800"}']:
            with self.subTest(data=data):
                response = self.client.post(PREFIX + "/create", data=data, content_type="application/json")
                self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.post(PREFIX + "/create", data="no json").status_code, 415)
        self.assertEqual(self.client.post(PREFIX + "/create", json={"name": "x" * 16385}).status_code, 413)
        self.assertEqual(self.client.post(PREFIX + "/join", json={}, headers={"Origin": "https://elsewhere.example"}).status_code, 403)
        self.assertEqual(self.client.post(PREFIX + "/join", json={}, headers={"Origin": "null"}).status_code, 403)
        self.assertEqual(self.soccer.calls, [])
        self.assertEqual(self.client.post(PREFIX + "/join", json={}, headers={"Origin": "http://localhost"}).status_code, 200)

    def test_operation_room_and_error_status_are_enforced_by_route(self):
        self.client.post(PREFIX + "/create", json={"op": "leave", "sport": "hockey"})
        self.assertEqual(self.soccer.calls[-1]["op"], "create")
        self.client.post(PREFIX + "/abc123", json={"op": "pause", "code": "OTHER"})
        self.assertEqual(self.soccer.calls[-1]["code"], "ABC123")
        self.assertEqual(self.client.post(PREFIX + "/abc123", json={"op": "create"}).status_code, 400)
        self.soccer.response = {"error": {"status": 409, "code": "FIXED_TEAM", "message": "Choose your assigned team."}}
        response = self.client.post(PREFIX + "/abc123", json={"op": "configure"})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json["code"], "FIXED_TEAM")
        self.soccer.response = AuthorityUnavailable("Soccer is unavailable.")
        self.assertEqual(self.client.get(PREFIX + "/health").status_code, 503)


@unittest.skipUnless(shutil.which("node"), "Node is required for the match authority")
class SoccerAuthorityIntegration(unittest.TestCase):
    def test_real_http_room_start_concurrent_inputs_reconnect_and_separate_sports(self):
        soccer = SoccerAuthority(ROOT)
        hockey = HockeyAuthority(ROOT)
        app = Flask(__name__)
        app.register_blueprint(create_soccer_rooms_blueprint(ROOT, authority=soccer))
        app.register_blueprint(create_hockey_rooms_blueprint(ROOT, authority=hockey))
        client = app.test_client()
        try:
            health = client.get(PREFIX + "/health").json
            self.assertEqual(health["authority"], "server")
            self.assertEqual(health["sport"], "soccer")
            self.assertEqual(health["maxPlayers"], 2)
            host = client.post(PREFIX + "/create", json={"homeTeamId": "ars", "awayTeamId": "liv", "name": "Host"}).json
            code = host["room"]["code"]
            guest = client.post(PREFIX + "/join", json={"code": code, "name": "Guest"}).json
            self.assertEqual(client.post(PREFIX + "/join", json={"code": code}).status_code, 409)
            cross_sport = client.post("/api/v1/hockey/rooms/join", json={"code": code, "token": host["token"]})
            self.assertEqual(cross_sport.status_code, 404)
            for seat in (host, guest):
                response = client.post(PREFIX + "/" + code, json={"op": "ready", "token": seat["token"]})
                self.assertEqual(response.status_code, 200)
            started = client.post(PREFIX + "/" + code, json={"op": "start", "token": host["token"]}).json
            self.assertEqual(started["room"]["status"], "playing")
            self.assertEqual(started["state"]["sport"], "soccer")
            self.assertEqual(len(started["state"]["players"]), 22)
            self.assertEqual([c["side"] for c in started["state"]["controllers"]], [0, 1])
            with ThreadPoolExecutor(max_workers=2) as pool:
                futures = [pool.submit(soccer.call, {"op": "poll", "code": code, "token": seat["token"], "seq": 0,
                    "input": {"x": -1 if i else 1, "contain": True, "keeperRush": True}}) for i, seat in enumerate((host, guest))]
                results = [f.result()["result"] for f in futures]
            self.assertEqual([r["seatId"] for r in results], [host["seatId"], guest["seatId"]])
            self.assertTrue(all(r["matchId"] == started["matchId"] for r in results))
            self.assertNotIn("token", results[1])
            self.assertNotIn(host["token"], str(results[1]))
            self.assertNotIn(guest["token"], str(results[1]))
            client.post(PREFIX + "/" + code, json={"op": "pause", "token": host["token"]})
            rejoined = client.post(PREFIX + "/join", json={"code": code, "token": guest["token"]}).json
            self.assertEqual(rejoined["seatId"], guest["seatId"])
            self.assertEqual(rejoined["room"]["status"], "paused")
            client.post(PREFIX + "/" + code, json={"op": "leave", "token": guest["token"]})
            self.assertEqual(client.post(PREFIX + "/" + code, json={"op": "poll", "token": host["token"]}).status_code, 404)
            processes = [soccer.process, hockey.process]
        finally:
            soccer.close()
            hockey.close()
        self.assertTrue(all(p.poll() is not None for p in processes))


if __name__ == "__main__":
    unittest.main()
