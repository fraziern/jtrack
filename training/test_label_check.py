"""Tests for label_check.py.

    python -m pytest training
"""

from label_check import ball_count_of_clip, check_labels, label_check_lines


def frame(t: float, *balls: str) -> dict:
    return {"tSec": t, "boxes": [{"ball": b} for b in balls]}


def test_ball_count_of_clip() -> None:
    assert ball_count_of_clip("20261207_M1_plain_4b_01.mp4") == 4
    assert ball_count_of_clip("20261207_M1_plain_4b_552_02.mp4") == 4  # a pattern tag after it
    assert ball_count_of_clip("20261130_A1_lights-on_01.mp4") == 3
    assert ball_count_of_clip("20261130_A1_lights-on_01.mp4", 4) == 4
    assert ball_count_of_clip("x_0b_y.mp4") == 3


def test_clean_labels() -> None:
    c = check_labels([frame(1, "red", "green", "blue", "purple"), frame(2, "red")], 4)
    assert label_check_lines(c) == ["label check: ok, no unknown boxes and no frame with more than 4 boxes (2 frames)"]


def test_unknown_boxes_and_too_many_boxes() -> None:
    c = check_labels(
        [frame(6.46, "purple", "red", "unknown"), frame(9.33, "red", "blue", "green", "purple", "unknown"), frame(10, "red")],
        4,
    )
    assert label_check_lines(c) == [
        "label check: 2 unknown box(es) in 2 frame(s), at 6.46 s, 9.33 s",
        "label check: 1 frame(s) with more than 4 boxes, at 9.33 s (5)",
    ]


def test_long_lists_are_shortened() -> None:
    line = label_check_lines(check_labels([frame(i, "unknown") for i in range(12)], 4))[0]
    assert "12 unknown box(es) in 12 frame(s)" in line and line.endswith(", ...")
