"""Manage only HanziKid's own local processes. No prompt, recording or conversation logs."""
import atexit
import functools
import http.client
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import threading

BASE = Path(os.environ["LOCALAPPDATA"]) / "HanziKid"
MODEL = BASE / "Qwen3-8B/Qwen3-8B-Q4_K_M.gguf"
VOICE = BASE / "Qwen3-TTS"
VOICE_PY = BASE / "tts-env/Scripts/python.exe"
CONFIG = BASE / "llama-path.txt"
LLAMA = (os.getenv("HANZIKID_LLAMA") or (CONFIG.read_text(encoding="utf-8-sig").strip() if CONFIG.exists() else "")
         or shutil.which("llama-server")
         or str(BASE / "llama/llama-server.exe"))
llm = tts = None
ready = threading.Event()
lock = threading.Lock()


def alive(proc):
    return proc is not None and proc.poll() is None


def stop():
    ready.clear()
    for child in (tts, llm):
        if alive(child):
            child.terminate()
            try:
                child.wait(timeout=4)
            except subprocess.TimeoutExpired:
                child.kill()


atexit.register(stop)


def existing():
    client = http.client.HTTPConnection("127.0.0.1", 8080, timeout=.35)
    try:
        client.request("GET", "/v1/models")
        return client.getresponse().status == 200
    except (OSError, http.client.HTTPException):
        return False
    finally:
        client.close()


def complete(path, size):
    return path.is_file() and path.stat().st_size == size and not Path(str(path)+".aria2").exists()


def launch():
    global llm, tts
    if not existing() and complete(MODEL, 5027783488) and Path(LLAMA).is_file():
        llm = subprocess.Popen([LLAMA, "-m", str(MODEL), "--alias", "Qwen3-8B",
                                "--host", "127.0.0.1", "--port", "8080", "-ngl", "99",
                                "-c", "8192", "-np", "2", "--reasoning", "off", "--offline",
                                "--no-webui", "--no-slots", "--cache-ram", "0", "--log-disable"])
    weights = [VOICE / "model.safetensors", VOICE / "speech_tokenizer/model.safetensors"]
    if not VOICE_PY.exists() or any(not complete(f, size)
                                    for f, size in zip(weights, [3833402552, 682293092])):
        return
    tts = subprocess.Popen([str(VOICE_PY), "-B", "-u", str(Path(__file__).with_name("serena.py"))],
                           stdin=subprocess.PIPE, stdout=subprocess.PIPE)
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
    if not isinstance(text, str) or not 1 <= len(text) <= 100 or not ready.is_set() or not alive(tts):
        raise ValueError("No voice")
    if not lock.acquire(timeout=10):
        raise OSError("Voice busy")
    try:
        return _voice(text)
    finally:
        lock.release()
