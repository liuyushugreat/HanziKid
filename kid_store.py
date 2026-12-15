"""Per-account encrypted files, never served by the loopback HTTP server."""
import json
import os
from pathlib import Path
import tempfile

from doudou_key import _crypt


# Keep the private directory beside this installation, never inside the public game.
HERE = Path(__file__).resolve().parent
ROOT = (HERE.parent if HERE.name.lower() == "hanzikid" else
        Path(os.environ["LOCALAPPDATA"]) / "HanziKid") / "mykidsrecord"


def initialize():
    ROOT.mkdir(parents=True, exist_ok=True)
    marker = ROOT / ".gitignore"
    if not marker.exists():
        marker.write_text("*\n", encoding="ascii")


def read(name):
    try:
        encrypted = (ROOT / (name + ".dpapi")).read_bytes()
    except FileNotFoundError:
        return None
    obj = json.loads(_crypt(encrypted, False))
    if obj.get("kind") != name or obj.get("version") != 1:
        raise ValueError("Unexpected profile")
    return obj["data"]


def write(name, data):
    initialize()
    path = ROOT / (name + ".dpapi")
    raw = json.dumps({"kind": name, "version": 1, "data": data},
                     ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    encrypted = _crypt(raw, True)
    with tempfile.NamedTemporaryFile(dir=ROOT, delete=False, suffix=".dpapi") as temp:
        pending = Path(temp.name)
    try:
        pending.write_bytes(encrypted)
        pending.replace(path)
    finally:
        pending.unlink(missing_ok=True)


def remove(name):
    (ROOT / (name + ".dpapi")).unlink(missing_ok=True)
