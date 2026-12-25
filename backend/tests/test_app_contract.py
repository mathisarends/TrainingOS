from uuid import UUID

import pytest
from httpx import AsyncClient

pytestmark = [pytest.mark.contract, pytest.mark.integration]


async def test_openapi_has_unique_operations_and_named_problem_contracts(
    client: AsyncClient,
) -> None:
    response = await client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    operations = [
        operation
        for path in schema["paths"].values()
        for method, operation in path.items()
        if method in {"get", "post", "put", "delete", "patch"}
    ]
    ids = [operation["operationId"] for operation in operations]
    assert len(ids) == len(set(ids))
    assert "/api/v1/training-sessions" in schema["paths"]
    assert "/api/v1/users/me/preferences" in schema["paths"]
    assert "/api/v1/users/me/export" in schema["paths"]
    assert "/api/v1/users/me" in schema["paths"]
    assert "/api/v1/statistics" in schema["paths"]
    assert "/api/v1/sessions" not in schema["paths"]
    assert not any("Athlete" in name for name in schema["components"]["schemas"])
    assert schema["components"]["schemas"]["SetFeedbackResponse"]["properties"].keys() >= {
        "training_session"
    }
    create = schema["paths"]["/api/v1/plans"]["post"]
    for status in ("401", "404", "409", "422", "500"):
        assert "application/problem+json" in create["responses"][status]["content"]
    invalid = create["responses"]["422"]["content"]["application/problem+json"]["schema"]
    assert set(invalid["discriminator"]["mapping"]) == {"invalid_input", "request_validation_error"}
    missing = await client.get(f"/api/v1/plans/{UUID(int=20)}")
    assert missing.status_code == 404
    assert missing.json()["code"] == "not_found"
    assert missing.json()["type"] == "urn:trainingos:problem/not_found"


@pytest.mark.parametrize(
    "updates",
    [
        pytest.param({"weeks": 0}, id="no-weeks"),
        pytest.param({"title": " "}, id="blank-title"),
        pytest.param({"unknown": True}, id="unknown-field"),
    ],
)
async def test_invalid_payload_does_not_mutate_plan_list(
    client: AsyncClient, updates: dict
) -> None:
    body = {
        "title": "Plan",
        "start_date": "2026-10-26",
        "weeks": 1,
        "days": [{"name": "A", "weekday": 0}],
    }
    response = await client.post("/api/v1/plans", json=body | updates)
    assert response.status_code == 422
    assert response.json()["code"] == "request_validation_error"
    assert (await client.get("/api/v1/plans")).json()["items"] == []
