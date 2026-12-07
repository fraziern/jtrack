"""Where the clips in fixtures-private/ live: train/ (may be labeled and trained on) and test/ (test only).

A clip's name is its file name and is unique across both folders, so labels, peaks and
eval files stay flat (fixtures-private/labels/<clip>.json). A clip left directly in
fixtures-private/ counts as train.
"""

from pathlib import Path

FIXTURES = Path(__file__).resolve().parent.parent / "fixtures-private"
CLIP_SUFFIXES = {".mp4", ".mov", ".m4v"}


def clip_files(fixtures: Path = FIXTURES) -> list[Path]:
    """Every clip file: train/ and test/ first, then any left in the top folder."""
    found: list[Path] = []
    for folder in (fixtures / "train", fixtures / "test", fixtures):
        if folder.is_dir():
            found += sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in CLIP_SUFFIXES)
    return found


def test_clip_names(fixtures: Path = FIXTURES) -> list[str]:
    """File names of the clips in test/."""
    return [p.name for p in clip_files(fixtures) if p.parent.name == "test"]


def find_clip(substring: str, fixtures: Path = FIXTURES) -> list[Path]:
    """The .mp4 clips whose name contains the substring, in any folder."""
    return [p for p in clip_files(fixtures) if substring in p.name and p.suffix.lower() == ".mp4"]
