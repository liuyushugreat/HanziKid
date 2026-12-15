"""Manage only HanziKid's own local processes. No prompt, recording or conversation logs."""
import atexit
import functools
import json
import os
from pathlib import Path
import struct
import subprocess
import threading

BASE = Path(os.environ["LOCALAPPDATA"]) / "HanziKid"
VOICE = BASE / "Qwen3-TTS"
VOICE_PY = BASE / "tts-env/Scripts/python.exe"
tts = None
ready = threading.Event()
lock = threading.Lock()
startup = threading.Lock()
hidden = {"creationflags": subprocess.CREATE_NO_WINDOW, "stderr": subprocess.DEVNULL}


def alive(proc):
    return proc is not None and proc.poll() is None


def stop():
    ready.clear()
    if alive(tts):
        tts.terminate()
        try:
            tts.wait(timeout=4)
        except subprocess.TimeoutExpired:
            tts.kill()


atexit.register(stop)


def complete(path, size):
    return path.is_file() and path.stat().st_size == size and not Path(str(path)+".aria2").exists()


def launch():
    with startup:
        _launch()


def _launch():
    global tts
    if alive(tts):
        return
    ready.clear()
    weights = [VOICE / "model.safetensors", VOICE / "speech_tokenizer/model.safetensors"]
    if not VOICE_PY.exists() or any(not complete(f, size)
                                    for f, size in zip(weights, [3833402552, 682293092])):
        return
    tts = subprocess.Popen([str(VOICE_PY), "-B", "-u", str(Path(__file__).with_name("serena.py"))],
                           stdin=subprocess.PIPE, stdout=subprocess.PIPE, **hidden)
    threading.Thread(target=warmup, daemon=True).start()


def warmup():
    if tts.stdout.readline() != b"READY\n":
        print("Serena unavailable. Check the isolated TTS environment.", flush=True)
        return
    ready.set()
    print("Qwen3-TTS 1.7B Serena ready.", flush=True)
    # 只缓存固定教学用语；不缓存听写或对话输入。
    for text in ("真棒！", "小朋友，跟我读。", "没关系，再读一遍。", "好棒好棒！", "再试一次吧。"):
        if not alive(tts):
            break
        try:
            synthesize(text)
        except (OSError, ValueError):
            break


@functools.lru_cache(maxsize=192)
def _voice(text):
    tts.stdin.write(json.dumps(text, ensure_ascii=False).encode("utf-8")+b"\n")
    tts.stdin.flush()
    header = tts.stdout.read(4)
    if len(header) != 4:
        raise OSError("Serena stopped")
    size, = struct.unpack("<I", header)
    if not 44 <= size <= 4_000_000:
        raise ValueError("Invalid audio size")
    data = tts.stdout.read(size)
    if len(data) != size or data[:4] != b"RIFF":
        raise ValueError("Incomplete voice")
    return data


def synthesize(text):
    if not isinstance(text, str) or not 1 <= len(text) <= 100 or not alive(tts) or not ready.wait(45):
        raise ValueError("No voice")
    if not lock.acquire(timeout=10):
        raise OSError("Voice busy")
    try:
        return _voice(text)
    finally:
        lock.release()
