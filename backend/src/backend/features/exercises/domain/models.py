from enum import StrEnum
from uuid import UUID

from backend.shared import Aggregate


class Category(StrEnum):
    SQUAT = "squat"
    BENCH = "bench_press"
    DEADLIFT = "deadlift"
    OVERHEAD = "overhead_press"
    BACK = "back"
    CHEST = "chest"
    SHOULDERS = "shoulders"
    LEGS = "legs"
    BICEPS = "biceps"
    TRICEPS = "triceps"


class CatalogKey(StrEnum):
    SQUAT = "squat"
    BENCH_PRESS = "bench_press"
    DEADLIFT = "deadlift"
    OVERHEAD_PRESS = "overhead_press"
    BARBELL_ROW = "barbell_row"
    PULL_UP = "pull_up"
    LAT_PULLDOWN = "lat_pulldown"
    INCLINE_BENCH_PRESS = "incline_bench_press"
    CHEST_FLY = "chest_fly"
    LATERAL_RAISE = "lateral_raise"
    REVERSE_FLY = "reverse_fly"
    LEG_PRESS = "leg_press"
    LEG_CURL = "leg_curl"
    LEG_EXTENSION = "leg_extension"
    CALF_RAISE = "calf_raise"
    BICEPS_CURL = "biceps_curl"
    HAMMER_CURL = "hammer_curl"
    TRICEPS_PUSHDOWN = "triceps_pushdown"
    FRENCH_PRESS = "french_press"


class Exercise(Aggregate):
    def __init__(
        self,
        *,
        user_id: UUID,
        name: str,
        category: Category,
        main: bool = False,
        archived: bool = False,
        catalog_key: CatalogKey | None = None,
        id: UUID,
    ) -> None:
        super().__init__(id=id)
        self._user_id = user_id
        self._name = name
        self._category = category
        self._main = main
        self._archived = archived
        self._catalog_key = catalog_key

    @property
    def user_id(self) -> UUID:
        return self._user_id

    @property
    def name(self) -> str:
        return self._name

    @property
    def category(self) -> Category:
        return self._category

    @property
    def main(self) -> bool:
        return self._main

    @property
    def archived(self) -> bool:
        return self._archived

    @property
    def catalog_key(self) -> CatalogKey | None:
        return self._catalog_key

    def revise(self, *, name: str, category: Category, main: bool) -> None:
        if self._name != name:
            self._catalog_key = None
        self._name = name
        self._category = category
        self._main = main

    def archive(self) -> None:
        self._archived = True


STANDARD_CATALOG = (
    (CatalogKey.SQUAT, "Kniebeuge", Category.SQUAT, True),
    (CatalogKey.BENCH_PRESS, "Bankdrücken", Category.BENCH, True),
    (CatalogKey.DEADLIFT, "Kreuzheben", Category.DEADLIFT, True),
    (CatalogKey.OVERHEAD_PRESS, "Überkopfdrücken", Category.OVERHEAD, True),
    (CatalogKey.BARBELL_ROW, "Langhantelrudern", Category.BACK, False),
    (CatalogKey.PULL_UP, "Klimmzüge", Category.BACK, False),
    (CatalogKey.LAT_PULLDOWN, "Latzug", Category.BACK, False),
    (CatalogKey.INCLINE_BENCH_PRESS, "Schrägbankdrücken", Category.CHEST, False),
    (CatalogKey.CHEST_FLY, "Butterfly", Category.CHEST, False),
    (CatalogKey.LATERAL_RAISE, "Seitheben", Category.SHOULDERS, False),
    (CatalogKey.REVERSE_FLY, "Reverse Fly", Category.SHOULDERS, False),
    (CatalogKey.LEG_PRESS, "Beinpresse", Category.LEGS, False),
    (CatalogKey.LEG_CURL, "Beinbeuger", Category.LEGS, False),
    (CatalogKey.LEG_EXTENSION, "Beinstrecker", Category.LEGS, False),
    (CatalogKey.CALF_RAISE, "Wadenheben", Category.LEGS, False),
    (CatalogKey.BICEPS_CURL, "Bizepscurls", Category.BICEPS, False),
    (CatalogKey.HAMMER_CURL, "Hammercurls", Category.BICEPS, False),
    (CatalogKey.TRICEPS_PUSHDOWN, "Trizepsdrücken", Category.TRICEPS, False),
    (CatalogKey.FRENCH_PRESS, "French Press", Category.TRICEPS, False),
)
