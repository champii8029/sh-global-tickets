"""DK Incident Response - full backend regression suite."""
import os
import re
import uuid
import pytest
import requests

BASE = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") if os.environ.get("EXPO_PUBLIC_BACKEND_URL") else "https://app-feedback-check.preview.emergentagent.com"
API = f"{BASE}/api"

CREDS = {
    "admin": ("admin@dk.local", "Admin123!"),
    "manager": ("manager@dk.local", "Manager123!"),
    "supervisor": ("tecnico@dk.local", "Tecnico123!"),
    "lider": ("lider@dk.local", "Lider123!"),
}


def _login(email, pw):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": pw}, timeout=15)
    assert r.status_code == 200, f"login {email} failed: {r.status_code} {r.text}"
    return r.json()


@pytest.fixture(scope="session")
def tokens():
    return {role: _login(e, p) for role, (e, p) in CREDS.items()}


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Auth ----------
class TestAuth:
    def test_root(self):
        r = requests.get(f"{API}/", timeout=10)
        assert r.status_code == 200
        assert r.json().get("app") == "DK Incident Response"

    def test_login_admin(self, tokens):
        d = tokens["admin"]
        assert d["access_token"]
        assert d["user"]["role"] == "admin"
        assert d["user"]["email"] == "admin@dk.local"

    def test_login_all_roles(self, tokens):
        assert tokens["manager"]["user"]["role"] == "manager"
        assert tokens["supervisor"]["user"]["role"] == "supervisor"
        assert tokens["lider"]["user"]["role"] == "lider"

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"email": "x@x.com", "password": "bad"}, timeout=10)
        assert r.status_code == 401

    def test_me(self, tokens):
        r = requests.get(f"{API}/auth/me", headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        assert r.json()["email"] == "admin@dk.local"

    def test_me_no_token(self):
        r = requests.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 401


# ---------- Departments ----------
class TestDepartments:
    def test_list_departments(self, tokens):
        r = requests.get(f"{API}/departments", headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        names = {d["name"] for d in r.json()}
        for d in ["IT", "Calidad", "Mantenimiento", "Produccion", "Seguridad", "RH"]:
            assert d in names, f"missing dept {d}"

    def test_list_lines(self, tokens):
        r = requests.get(f"{API}/lines", headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        assert len(r.json()) >= 5


# ---------- Users (RBAC) ----------
class TestUsersRBAC:
    def test_list_users_admin(self, tokens):
        r = requests.get(f"{API}/users", headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)
        assert len(r.json()) >= 4

    def test_list_users_lider_forbidden(self, tokens):
        r = requests.get(f"{API}/users", headers=H(tokens["lider"]["access_token"]), timeout=10)
        assert r.status_code == 403

    def test_update_user_role(self, tokens):
        # create temp user via register, then change role
        em = f"TEST_user_{uuid.uuid4().hex[:6]}@dk.local"
        reg = requests.post(f"{API}/auth/register", json={
            "email": em, "password": "Pass123!", "full_name": "TEST User", "role": "lider", "department": "IT"
        }, timeout=10)
        assert reg.status_code == 200
        uid = reg.json()["id"]
        upd = requests.put(f"{API}/users/{uid}", json={"role": "manager"},
                           headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert upd.status_code == 200, upd.text
        assert upd.json()["role"] == "manager"
        # verify
        users = requests.get(f"{API}/users", headers=H(tokens["admin"]["access_token"]), timeout=10).json()
        found = [u for u in users if u["id"] == uid]
        assert found and found[0]["role"] == "manager"
        # cleanup
        requests.delete(f"{API}/users/{uid}", headers=H(tokens["admin"]["access_token"]), timeout=10)


# ---------- Tickets ----------
class TestTickets:
    created_id = None
    created_short = None

    def test_create_ticket(self, tokens):
        payload = {
            "title": "TEST Ticket auto",
            "description": "Falla en linea 2",
            "department": "Mantenimiento",
            "priority": "alta",
            "location": "Edificio A",
            "line": "Linea 2",
        }
        r = requests.post(f"{API}/tickets", json=payload, headers=H(tokens["admin"]["access_token"]), timeout=15)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["title"] == payload["title"]
        assert body["status"] == "abierto"
        assert re.match(r"^TK-\d{5}$", body["short_id"]), f"bad short_id {body.get('short_id')}"
        assert "_id" not in body
        TestTickets.created_id = body["id"]
        TestTickets.created_short = body["short_id"]

    def test_get_ticket(self, tokens):
        assert TestTickets.created_id
        r = requests.get(f"{API}/tickets/{TestTickets.created_id}",
                         headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        assert r.json()["short_id"] == TestTickets.created_short

    def test_stats(self, tokens):
        r = requests.get(f"{API}/tickets/stats", headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert "total" in d and "by_status" in d and "by_priority" in d
        assert set(d["by_status"].keys()) == {"abierto", "en_proceso", "cerrado"}
        assert set(d["by_priority"].keys()) == {"baja", "media", "alta", "critica"}
        assert d["total"] >= 1

    def test_update_status(self, tokens):
        assert TestTickets.created_id
        r = requests.put(f"{API}/tickets/{TestTickets.created_id}",
                         json={"status": "en_proceso"},
                         headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 200
        assert r.json()["status"] == "en_proceso"
        # verify persisted
        g = requests.get(f"{API}/tickets/{TestTickets.created_id}",
                        headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert g.json()["status"] == "en_proceso"

    def test_lider_cannot_update(self, tokens):
        assert TestTickets.created_id
        r = requests.put(f"{API}/tickets/{TestTickets.created_id}",
                         json={"status": "cerrado"},
                         headers=H(tokens["lider"]["access_token"]), timeout=10)
        assert r.status_code == 403

    def test_add_comment(self, tokens):
        assert TestTickets.created_id
        r = requests.post(f"{API}/tickets/{TestTickets.created_id}/comments",
                          json={"text": "TEST comentario"},
                          headers=H(tokens["supervisor"]["access_token"]), timeout=10)
        assert r.status_code == 200
        assert r.json()["text"] == "TEST comentario"
        # verify in ticket
        t = requests.get(f"{API}/tickets/{TestTickets.created_id}",
                         headers=H(tokens["admin"]["access_token"]), timeout=10).json()
        assert any(c["text"] == "TEST comentario" for c in t.get("comments", []))

    def test_invalid_priority(self, tokens):
        r = requests.post(f"{API}/tickets", json={
            "title": "TEST x", "description": "y", "department": "IT", "priority": "WRONG"
        }, headers=H(tokens["admin"]["access_token"]), timeout=10)
        assert r.status_code == 400

    def test_list_tickets_role_scope(self, tokens):
        # lider should only see own tickets
        r = requests.get(f"{API}/tickets", headers=H(tokens["lider"]["access_token"]), timeout=10)
        assert r.status_code == 200
        for t in r.json():
            assert t.get("created_by", {}).get("email") == "lider@dk.local"

    def test_cleanup_ticket(self, tokens):
        if TestTickets.created_id:
            r = requests.delete(f"{API}/tickets/{TestTickets.created_id}",
                                headers=H(tokens["admin"]["access_token"]), timeout=10)
            assert r.status_code == 200
