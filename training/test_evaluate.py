"""Tests for evaluate.py's pure helpers.

    python -m pytest training
"""

import argparse

import pytest

from evaluate import color_lines, color_summary, is_coco, pair


def test_pair_splits_on_the_first_equals() -> None:
    assert pair("G3=_G3_") == ("G3", "_G3_")
    assert pair("ball=runs/a=b/best.pt") == ("ball", "runs/a=b/best.pt")


@pytest.mark.parametrize("text", ["G3", "=_G3_", "G3=", ""])
def test_pair_rejects_missing_parts(text: str) -> None:
    with pytest.raises(argparse.ArgumentTypeError):
        pair(text)


def test_is_coco() -> None:
    assert is_coco({0: "person", 32: "sports ball"})
    assert not is_coco({0: "red", 1: "green", 2: "blue", 3: "unknown"})
    assert not is_coco({i: str(i) for i in range(80)})  # 80 classes alone isn't COCO


# The four classes of the original models; the labeler's list has grown since (purple, ...).
FOUR = ["red", "green", "blue", "unknown"]


def test_color_summary_separates_finding_from_naming() -> None:
    confusion = [
        [6, 1, 0, 1, 2],  # red: 10 labeled, 8 found, 6 named right
        [0, 0, 0, 0, 0],  # green: none labeled
        [0, 0, 5, 0, 0],  # blue: all right
        [3, 0, 0, 4, 1],  # unknown: no true color, left out
    ]
    s = color_summary(confusion, FOUR)
    assert (s["labeled"], s["found"], s["right"]) == (15, 13, 11)
    assert s["found_acc"] == pytest.approx(11 / 13)
    assert s["right_recall"] == pytest.approx(11 / 15)
    assert s["per_color"]["red"]["recall"] == pytest.approx(0.8)
    assert s["per_color"]["red"]["called"] == {"red": 6, "green": 1, "blue": 0, "unknown": 1, "missed": 2}
    assert s["per_color"]["green"]["found_acc"] is None
    assert "unknown" not in s["per_color"]
    assert len(color_lines(s, FOUR)) == 5  # header, three colors, all
