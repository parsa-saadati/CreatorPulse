from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import yaml
from jsonschema import Draft202012Validator, FormatChecker
from openapi_spec_validator import validate

DOCS = Path(__file__).resolve().parents[2] / "docs"
SPEC = yaml.safe_load((DOCS / "openapi.yaml").read_text(encoding="utf-8"))
OPERATIONS = {op["operationId"]: op for path in SPEC["paths"].values() for op in path.values()}


def test_openapi():
    validate(SPEC)


def check_example(media):
    schema = {"components": SPEC["components"], **media["schema"]}
    Draft202012Validator(schema, format_checker=FormatChecker()).validate(media["example"])


@pytest.mark.parametrize("name", OPERATIONS)
def test_contract_examples(name):
    operation = OPERATIONS[name]
    if "requestBody" in operation:
        check_example(operation["requestBody"]["content"]["application/json"])
    responses = operation["responses"]
    assert any(code.startswith("2") for code in responses)
    assert any(int(code) >= 400 for code in responses)
    for code, response in responses.items():
        if "$ref" in response:
            response = SPEC["components"]["responses"][response["$ref"].split("/")[-1]]
        if code != "204":
            check_example(response["content"]["application/json"])


def test_live_auth_and_campaign_payloads(client, seeded):
    def check(operation, result):
        assert result.is_success, result.text
        spec = OPERATIONS[operation]["responses"][str(result.status_code)]
        media = spec["content"]["application/json"]
        check_example({**media, "example": result.json()})
        return result.json()

    for role in ("brand_admin", "creator"):
        check("demoLogin", client.post("/api/v1/auth/demo-login", json={"role": role}))
        check("me", client.get("/api/v1/auth/me"))
        if role == "brand_admin":
            body = OPERATIONS["createCampaign"]["requestBody"]["content"]["application/json"][
                "example"
            ]
            deadline = (datetime.now(UTC) + timedelta(days=1)).isoformat()
            created = check(
                "createCampaign",
                client.post("/api/v1/campaigns", json={**body, "deadline": deadline}),
            )
            path = f"/api/v1/campaigns/{created['id']}"
            check("updateCampaign", client.patch(path, json={"status": "active"}))
        check("campaigns", client.get("/api/v1/campaigns"))
        check("campaign", client.get(path))
    video = OPERATIONS["submit"]["requestBody"]["content"]["application/json"]["example"]
    sub = check("submit", client.post(path + "/submissions", json=video))
    item = f"/api/v1/submissions/{sub['id']}"
    check("demoLogin", client.post("/api/v1/auth/demo-login", json={"role": "brand_admin"}))
    check(
        "review",
        client.patch(
            item + "/review",
            json={"status": "changes_requested", "review_feedback": "Confirm views."},
        ),
    )
    check("demoLogin", client.post("/api/v1/auth/demo-login", json={"role": "creator"}))
    check("resubmit", client.patch(item + "/resubmit", json={**video, "reported_views": 3000}))
    check("demoLogin", client.post("/api/v1/auth/demo-login", json={"role": "brand_admin"}))
    check("review", client.patch(item + "/review", json={"status": "approved"}))
    check("submissions", client.get("/api/v1/submissions"))
    payouts = check("payouts", client.get("/api/v1/payouts"))
    payout = next(p for p in payouts if p["submission_id"] == sub["id"])
    assert payout["formula_snapshot"]["reported_views"] == 3000
    assert payout["calculated_amount"] == "17.50"
    check("markPaid", client.patch(f"/api/v1/payouts/{payout['id']}/mark-paid"))
