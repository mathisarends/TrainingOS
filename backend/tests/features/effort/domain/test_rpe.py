from decimal import Decimal as D

import pytest

from backend.features.effort.domain import effort_to_rpe, rpe_to_effort
from backend.shared import InvalidInput

pytestmark = pytest.mark.unit


@pytest.mark.parametrize("effort", [D(-1), D("0.25"), D("9.5"), D(10)])
def test_invalid_rir_is_rejected(effort: D) -> None:
    with pytest.raises(InvalidInput):
        effort_to_rpe(effort, rir=True)


def test_rir_is_normalized_to_rpe() -> None:
    rpe = effort_to_rpe(D("2.5"), rir=True)
    assert rpe == D("7.5")
    assert rpe_to_effort(rpe, rir=True) == D("2.5")
    assert rpe_to_effort(rpe, rir=False) == rpe
