"""Exercise the real Windows encryption API with temporary, fictional data only."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import kid_store
import study_memory as study


def test():
    assert len(study.SENTENCES) == 100 and len(study.WORDS) == 425
    original = dict(action="import", known="月", weak="星", done=[0, 0, 1, -1])
    study.update(original)
    summary = study.update(original)
    assert summary["known"] == "月" and summary["review"] == "星"
    assert summary["attempts"] == 0 and summary["sentences"] == 2
    assert study.update(dict(action="grade", sentence=3, points=34))["review"] == "星"
    study.update(dict(action="grade", char="月", points=64))
    assert not study.update(original)["known"]
    for method, score in [("slow", 40), ("split", 70)] * 2:
        summary = study.update(dict(action="grade", char="月", points=score, help=method))
    assert summary["method"] == "split" and not summary["known"]
    assert "拆音 2/2" in summary["note"]
    summary = study.update(dict(action="grade", char="月", points=65, blind=True))
    assert summary["known"] == "月" and summary["review"] == "星"
    wrong_choice = study.update(dict(action="choiceMiss", char="天"))
    assert "天" in wrong_choice["review"] and wrong_choice["attempts"] == summary["attempts"]
    for bad in (dict(char="龘"), dict(sentence=100), dict(char="月亮")):
        try:
            study.update(dict(bad, action="grade", points=99))
            raise AssertionError("Invalid target accepted")
        except ValueError:
            pass
    study.observe({"topic": "太空", "style": "想象", "text": "never persist"})
    study.observe({"topic": "never persist", "style": "never persist"})
    assert "never persist" not in str(kid_store.read("learning"))
    assert "太空" in study.suggestion() and "想象" in study.suggestion()
    path = kid_store.ROOT / "learning.dpapi"
    assert b'"words"' not in path.read_bytes()
    path.write_bytes(b"unreadable")
    try:
        study.update(original)
        raise AssertionError("Corrupt archive overwritten")
    except OSError:
        assert path.read_bytes() == b"unreadable"
    print("PASS: isolated archive, idempotent migration, review, 65-point grading, adaptive hints and privacy")


if __name__ == "__main__":
    with TemporaryDirectory() as temp, patch.object(kid_store, "ROOT", Path(temp)):
        test()
