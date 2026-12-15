"""Install the optional offline recognizer outside the game and its saved data."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import venv

base = Path(os.environ["LOCALAPPDATA"]) / "HanziKid"
name = "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17"
digest = "7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e"
archive = base / (name + ".tar.bz2")
python = base / "env/Scripts/python.exe"


def install():
    if sys.version_info < (3, 12):
        raise SystemExit("Use Python 3.12 or later.")
    if not python.exists():
        venv.create(base / "env", with_pip=True)
    # 只取官方 ONNX 文件，由 sherpa-onnx 运行，不为识别端安装 PyTorch。
    subprocess.run([python, "-m", "pip", "install", "--disable-pip-version-check",
                    "--no-deps", "silero-vad==6.2.0"], check=True)
    subprocess.run([python, "-m", "pip", "install", "--disable-pip-version-check",
                    "--only-binary=:all:", "sherpa-onnx==2.0.4", "numpy==2.5.5",
                    "pypinyin==0.55.0"], check=True)
    if not archive.exists():
        subprocess.run(["gh", "release", "download", "asr-models", "--repo",
                        "k2-fsa/sherpa-onnx", "--pattern", archive.name, "--dir", base], check=True)
    with archive.open("rb") as data:
        if hashlib.file_digest(data, "sha256").hexdigest() != digest:
            raise SystemExit(f"SHA-256 mismatch. Please download {archive.name} again.")
    with tempfile.TemporaryDirectory(dir=base) as temp, tarfile.open(archive) as package:
        for entry in ["README.md", "LICENSE", "tokens.txt", "test_wavs/zh.wav", "test_wavs/en.wav", "model.int8.onnx"]:
            member = package.getmember(f"{name}/{entry}")
            if not member.isfile():
                raise ValueError(entry)
            package.extract(member, temp, filter="data")
            dest = base / "sensevoice" / entry
            dest.parent.mkdir(exist_ok=True, parents=True)
            (Path(temp) / name / entry).replace(dest)
    print("SenseVoice INT8 verified and installed:", base / "sensevoice")


if __name__ == "__main__":
    install()
