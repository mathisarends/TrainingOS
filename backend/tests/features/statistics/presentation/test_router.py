from dataclasses import dataclass
from decimal import Decimal

import pytest
from httpx import AsyncClient

from tests.support import configured_plan, record_set, start_training_session

pytestmark = pytest.mark.integration


REPORT_PATH = "/api/v1/statistics?weeks=1&through=2020-11-08"


@dataclass(frozen=True, slots=True)
class RecordedBlock:
    plan_path: str
    first: dict
    second: dict
    feedback: dict

    @property
    def second_set_path(self) -> str:
        slot_id = self.second["slots"][0]["id"]
        set_id = self.feedback["work_set"]["id"]
        return f"/api/v1/training-sessions/{self.second['id']}/slots/{slot_id}/sets/{set_id}"


@pytest.fixture
async def block(client: AsyncClient) -> RecordedBlock:
    plan = await configured_plan(client, weeks=4)
    path = f"/api/v1/plans/{plan['id']}"
    await client.put(
        path, json={"title": "Block", "start_date": "2020-10-26", "recommendations": True}
    )
    await client.put(f"{path}/status", json={"status": "active"})
    first = await start_training_session(client, plan)
    await record_set(client, first)
    first_path = f"/api/v1/training-sessions/{first['id']}"
    finished = await client.put(
        f"{first_path}/times",
        json={"started_at": "2020-10-25T23:30:00Z", "ended_at": "2020-10-26T00:30:00Z"},
    )
    assert finished.status_code == 200
    second = await start_training_session(client, plan, week=2)
    feedback = await record_set(client, second, weight=110, effort=9)
    second_path = f"/api/v1/training-sessions/{second['id']}"
    await client.put(
        f"{second_path}/times",
        json={"started_at": "2020-11-03T08:00:00Z", "ended_at": "2020-11-03T08:30:00Z"},
    )
    return RecordedBlock(plan_path=path, first=first, second=second, feedback=feedback)


async def test_report_uses_local_dates_prescribed_days_and_lifetime_records(
    client: AsyncClient, block: RecordedBlock
) -> None:
    response = await client.get(REPORT_PATH)
    assert response.status_code == 200, response.text
    report = response.json()
    (volume,) = report["weekly_volume"]
    assert volume["week_start"] == "2020-11-02"
    assert Decimal(volume["tonnage_kg"]) == 550
    assert Decimal(volume["change_percent"]) == 10
    assert volume["categories"][0]["muscle_group"] == "legs"
    (baseline,) = report["baseline_records"]
    (record,) = report["records"]
    assert baseline["training_session_id"] == block.first["id"]
    assert Decimal(baseline["e1rm_kg"]) == 125
    assert Decimal(record["gain_kg"]) == Decimal(record["e1rm_kg"]) - 125
    assert record["set_id"] == block.feedback["work_set"]["id"]
    adherence = report["adherence"]
    assert adherence["completed_sessions"] == 1
    assert adherence["consecutive_weeks"] == 1
    assert adherence["days"][0]["scheduled_date"] == "2020-11-02"
    assert adherence["days"][0]["training_session_id"] == block.second["id"]
    assert adherence["completed_planned_sets"] == 1
    assert adherence["planned_sets"] == 3
    assert Decimal(adherence["average_duration_seconds"]) == 1800
    assert Decimal(adherence["average_rpe_delta"]) == 1


async def test_correction_recalculates_volume_and_records_and_survives_plan_deletion(
    client: AsyncClient, block: RecordedBlock
) -> None:
    correction = await client.put(
        block.second_set_path, json={"weight": 50, "reps": 5, "effort": 8}
    )
    assert correction.status_code == 200, correction.text
    corrected = (await client.get(REPORT_PATH)).json()
    assert corrected["records"] == []
    assert Decimal(corrected["weekly_volume"][0]["tonnage_kg"]) == 250

    await client.delete(block.plan_path)
    deleted = (await client.get(REPORT_PATH)).json()
    assert deleted["adherence"]["days"][0]["training_session_id"] == block.second["id"]
    assert deleted["baseline_records"] == corrected["baseline_records"]


@pytest.mark.usefixtures("block")
async def test_untrained_day_is_missed_and_breaks_the_streak(client: AsyncClient) -> None:
    missed = (await client.get("/api/v1/statistics?weeks=3&through=2020-11-15")).json()["adherence"]
    assert [day["status"] for day in missed["days"]] == ["completed", "completed", "missed"]
    assert missed["consecutive_weeks"] == 0
    assert missed["planned_sets"] == 9
    assert missed["missed_sessions"] == 1


@pytest.mark.usefixtures("block")
async def test_report_of_another_user_is_empty(other_client: AsyncClient) -> None:
    empty = (await other_client.get(REPORT_PATH)).json()
    assert empty["records"] == empty["baseline_records"] == empty["adherence"]["days"] == []
    assert empty["adherence"]["session_completion_percent"] is None
    assert Decimal(empty["weekly_volume"][0]["tonnage_kg"]) == 0
