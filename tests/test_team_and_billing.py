"""Taking access away again: invitations, people, and unpaid client companies."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine, inspect, text

from app.database.connection import ensure_company_billing_columns
from app.services.billing import GRACE_DAYS, one_month_after
from tests.test_client_access import CLIENT, Site, signed_in

MATE = "mate@client.example.com"


@pytest.fixture
def site():
    return Site()


def invite(site, headers, workspace, email=MATE, role="operator"):
    response = site.http.post(f"/workspaces/{workspace}/invitations", json={"email": email, "role": role}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def join(site, headers, workspace, email=MATE, role="operator"):
    token = invite(site, headers, workspace, email, role)["invite_token"]
    response = site.register(email, invite_token=token)
    assert response.status_code == 200, response.text
    return signed_in(response), response.json()["user"]["id"]


def test_a_waiting_invitation_is_listed_and_can_be_cancelled(site):
    headers, workspace = site.client(site.owner())
    token = invite(site, headers, workspace)["invite_token"]
    listed = site.http.get(f"/workspaces/{workspace}/invitations", headers=headers)
    assert token not in listed.text
    (waiting,) = listed.json()["invitations"]
    assert (waiting["email"], waiting["role"], waiting["expired"]) == (MATE, "operator", False)
    gone = site.http.delete(f"/workspaces/{workspace}/invitations/{waiting['id']}", headers=headers)
    assert gone.status_code == 200
    assert site.register(MATE, invite_token=token).status_code != 200


def test_a_removed_person_loses_access_at_once(site):
    headers, workspace = site.client(site.owner())
    mate, mate_id = join(site, headers, workspace)
    assert site.http.get(f"/workspaces/{workspace}/customers", headers=mate).status_code == 200
    assert site.http.delete(f"/workspaces/{workspace}/members/{mate_id}", headers=headers).status_code == 200
    assert site.http.get(f"/workspaces/{workspace}/customers", headers=mate).status_code == 404


def test_the_creator_and_yourself_cannot_be_removed_and_admins_cannot_remove_admins(site):
    headers, workspace = site.client(site.owner())
    admin, admin_id = join(site, headers, workspace, "admin@client.example.com", "admin")
    _, other_id = join(site, headers, workspace, "admin2@client.example.com", "admin")
    members = site.http.get(f"/workspaces/{workspace}/members", headers=headers).json()["members"]
    creator_id = next(m["id"] for m in members if m["email"] == CLIENT)

    def remove(who, person):
        return site.http.delete(f"/workspaces/{workspace}/members/{person}", headers=who).status_code

    assert remove(admin, creator_id) == 409
    assert remove(admin, admin_id) == 409
    assert remove(admin, other_id) == 403
    assert remove(headers, other_id) == 200


def test_an_unpaid_client_can_read_but_not_change_anything_until_paid(site):
    owner = site.owner()
    headers, workspace = site.client(owner)
    late = (date.today() - timedelta(days=GRACE_DAYS + 1)).isoformat()
    changed = site.http.patch(f"/platform/clients/{workspace}", json={"monthly_fee": 5000, "paid_until": late}, headers=owner)
    assert changed.json()["client"]["state"] == "unpaid"
    assert site.http.get(f"/workspaces/{workspace}/customers", headers=headers).status_code == 200
    assert site.http.post(f"/workspaces/{workspace}/reminders/drafts", json={}, headers=headers).status_code == 402
    asked = site.http.post(f"/workspaces/{workspace}/agent/chat", json={"question": "hi"}, headers=headers)
    assert asked.status_code == 402
    paid = site.http.post(f"/platform/clients/{workspace}/payments", headers=owner).json()["client"]
    assert paid["state"] == "active"
    assert paid["paid_until"] == one_month_after(date.today()).isoformat()
    assert site.http.post(f"/workspaces/{workspace}/reminders/drafts", json={}, headers=headers).status_code == 200


def test_grace_days_pause_and_who_may_bill(site):
    owner = site.owner()
    headers, workspace = site.client(owner)
    late = (date.today() - timedelta(days=GRACE_DAYS)).isoformat()
    state = lambda body: site.http.patch(f"/platform/clients/{workspace}", json=body, headers=owner).json()["client"]["state"]
    assert state({"paid_until": late}) == "past_due"
    paid = site.http.post(f"/platform/clients/{workspace}/payments", headers=owner).json()["client"]
    assert paid["paid_until"] == one_month_after(date.fromisoformat(late)).isoformat()
    assert state({"paid_until": late}) == "past_due"
    assert state({"paused": True}) == "paused"
    assert state({"paused": False}) == "past_due"
    assert state({"paid_until": None}) == "no_end_date"
    assert site.http.get("/platform/clients", headers=headers).status_code == 403
    assert site.http.patch(f"/platform/clients/{workspace}", json={"paused": False}, headers=headers).status_code == 403
    listed = site.http.get("/platform/clients", headers=owner).json()["clients"]
    assert [c["owner_email"] for c in listed] == [CLIENT]  # the owner's own company is not billed


def test_a_month_later_stays_inside_the_month():
    assert one_month_after(date(2027, 1, 31)) == date(2027, 2, 28)
    assert one_month_after(date(2026, 12, 15)) == date(2027, 1, 15)


def test_old_company_tables_get_the_billing_columns():
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE companies (id TEXT PRIMARY KEY)"))
    ensure_company_billing_columns(engine)
    ensure_company_billing_columns(engine)
    names = {c["name"] for c in inspect(engine).get_columns("companies")}
    assert {"monthly_fee", "paid_until", "paused_at"} <= names
