from datetime import date

from backend.features.statistics.domain import Adherence, PersonalRecord, WeeklyVolume
from backend.platform.api.schema import Schema


class StatisticsResponse(Schema):
    start_date: date
    through: date
    weekly_volume: list[WeeklyVolume]
    adherence: Adherence
    baseline_records: list[PersonalRecord]
    records: list[PersonalRecord]
