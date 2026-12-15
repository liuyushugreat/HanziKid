"""Local-only voice pipeline. Only explicit chat text may leave via doudou_chat."""
import json
import html
import os
from pathlib import Path
import re
import sys
import threading
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs
import webbrowser

import numpy as np
from pypinyin import pinyin, Style
import sherpa_onnx
import doudou_chat
import learner_voice
import local_models
import study_memory

MODEL = Path(os.environ["LOCALAPPDATA"]) / "HanziKid/sensevoice"
HOST, PORT = "127.0.0.1", 18765
ORIGIN = f"http://{HOST}:{PORT}"
ROOT = Path(__file__).resolve().parent
# 仅发布游戏资源，不将同步目录、安装脚本或个人文件作为站点公开。
ASSETS = {
    "html": ("text/html; charset=utf-8", "index game adventure"),
    "css": ("text/css", "style game pointer adventure echo home mole maze snake star-race hanzi-talk"),
    "js": ("text/javascript", "local-entry hanzi-talk three.min pet-3d dream-3d app data game game-art game-core game-data-adapter "
           "adventure adventure-course adventure-director dream-art pet-art echo echo-score echo-refs "
           "echo-voice home home-art lesson-voice maze maze-art mole race-voice rocket snake snake-voice star-race"),
    "svg": ("image/svg+xml", "earth grass hand-berry hand-lemon mole-meadow"),
    "mp3": ("audio/mpeg", "maze-magic meadow mole-beat turbo"),
}
FILES = {f"{name}.{ext}": mime for ext, (mime, names) in ASSETS.items() for name in names.split()}
RATE = 16000
LOCK = threading.Lock()
VAD_FILE = Path(sys.prefix) / "Lib/site-packages/silero_vad/data/silero_vad.onnx"


@lru_cache(maxsize=1)
def detector():
    if not VAD_FILE.is_file():
        return None
    cfg = sherpa_onnx.VadModelConfig()
    cfg.silero_vad.model = str(VAD_FILE)
    cfg.silero_vad.threshold = .29
    cfg.silero_vad.min_speech_duration = .064
    cfg.silero_vad.min_silence_duration = .32
    cfg.silero_vad.max_speech_duration = 30
    return sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=50)


def speech_region(samples):
    """Keep the first through last detected speech, including pauses, repairs and short initials."""
    vad = detector()
    if vad is None:
        return 0, len(samples)
    vad.reset()
    pad = 3200
    audio = np.pad(samples, (pad, 8000))
    try:
        for i in range(0, len(audio)-511, 512):
            vad.accept_waveform(audio[i:i+512])
        vad.flush()
        begin, end = len(audio), 0
        while not vad.empty():
            part = vad.front
            begin = min(begin, part.start)
            end = max(end, part.start+len(part.samples))
            vad.pop()
        if end == 0:
            return 0, 0
        return max(0, begin-pad-2880), min(len(samples), end-pad+2400)
    finally:
        vad.reset()


@lru_cache(maxsize=2)
def load_model(language):
    return sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(MODEL / "model.int8.onnx"), tokens=str(MODEL / "tokens.txt"),
        num_threads=3, language=language, use_itn=False)


def recognize(pcm, language, segment=False):
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    # Short, isolated syllables need a little context at both edges.
    with LOCK:
        start, end = speech_region(samples) if segment else (0, len(samples))
        if end <= start:
            return {"voice": False, "text": "", "han": "", "pinyin": []}
        samples = samples[start:end]
        model = load_model(language)
        stream = model.create_stream()
        stream.accept_waveform(RATE, np.pad(samples, (2400, 4000)))
        model.decode_stream(stream)
        text = re.sub(r"<\|.*?\|>", "", stream.result.text).strip()
    han = "".join(re.findall(r"[\u3400-\u9fff]", text))
    role = learner_voice.identify(samples) if segment else "unset"
    return {"voice": True, "start": start, "end": end, "text": text, "speaker": role,
            "han": han, "pinyin": [s[0] for s in pinyin(han, style=Style.TONE)]}


class LocalVoice(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass

    def respond(self, status, content):
        body = json.dumps(content, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if self.path == "/health":
            self.send_header("Access-Control-Allow-Origin", "null")  # file:// entry probe
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return (self.headers.get("Host") == f"{HOST}:{PORT}"
                and self.headers.get("Origin") in (None, "null", ORIGIN))

    def serve_game(self, name):
        path = ROOT / name
        if name not in FILES or not path.is_file() or path.resolve().parent != ROOT:
            return self.respond(404, {})
        size = path.stat().st_size
        start, end = 0, size - 1
        # 拼读和示范音会跳到 MP3 的指定时间片段，浏览器需要按字节取音。
        span = re.fullmatch(r"bytes=(\d{1,12})-(\d{0,12})", self.headers.get("Range", ""))
        if span:
            start = int(span[1])
            if span[2]:
                end = min(end, int(span[2]))
            if start > end:
                return self.respond(416, {})
        self.send_response(206 if span else 200)
        self.send_header("Content-Type", FILES[name])
        self.send_header("Content-Length", str(end-start+1))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Permissions-Policy", "microphone=(self), camera=()")
        self.send_header("Accept-Ranges", "bytes")
        if span:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        if self.command == "HEAD":
            return
        with path.open("rb") as f:
            f.seek(start)
            remaining = end-start+1
            while remaining:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)

    def import_progress(self):
        # 本机旧版 file: 页面只在首次切换时传游戏进度；不写入磁盘、地址栏或日志。
        length = self.headers.get("Content-Length", "")
        if (self.headers.get("Origin") != "null" or self.headers.get("Content-Type") != "application/x-www-form-urlencoded"
                or not re.fullmatch(r"\d{1,7}", length) or not 0 < int(length) <= 2_000_000):
            return self.respond(400, {})
        try:
            fields = parse_qs(self.rfile.read(int(length)).decode("ascii"), max_num_fields=1)
            payload = html.escape(fields["progress"][0])
        except (ValueError, KeyError):
            return self.respond(400, {})
        body = ('<!doctype html><meta charset="utf-8"><title>HanziKid</title>'
                f'<script src="/local-entry.js" data-progress="{payload}"></script>').encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.respond(200 if self.allowed() else 403, {})

    def do_GET(self):
        if not self.allowed():
            return self.respond(403, {})
        if self.path == "/health":
            self.respond(200, {"engine": "HanziKid-SenseVoice", "rate": RATE, "game": True,
                               "chat": doudou_chat.cloud_state(), "speaker": learner_voice.status(),
                               "vad": detector() is not None, "tts": local_models.ready.is_set()
                               and local_models.alive(local_models.tts)})
        else:
            try:
                self.serve_game(self.path.partition("?")[0].removeprefix("/") or "game.html")
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
                pass  # 浏览器跳到下一段音频时会取消前一个请求。

    def do_HEAD(self):
        if self.allowed():
            return self.serve_game(self.path.partition("?")[0].removeprefix("/") or "game.html")
        self.send_error(403)

    def do_POST(self):
        if self.allowed() and self.path == "/import-progress":
            return self.import_progress()
        if self.headers.get("Origin") not in (None, ORIGIN):
            return self.respond(403, {})
        if not self.allowed() or self.path not in ("/recognize", "/recognize/zh", "/listen", "/tts", "/tutor",
                                                  "/speaker/enroll", "/speaker/clear", "/prepare", "/learning"):
            return self.respond(403, {})
        length = self.headers.get("Content-Length", "")
        if self.path in ("/tts", "/tutor", "/speaker/clear", "/prepare", "/learning"):
            limit = 8192 if self.path == "/learning" else 2048
            if (self.headers.get("Content-Type") != "application/json"
                    or not re.fullmatch(r"\d{1,4}", length) or not 1 <= int(length) <= limit):
                return self.respond(400, {})
            try:
                data = json.loads(self.rfile.read(int(length)))
                if not isinstance(data, dict):
                    return self.respond(400, {})
                if self.path == "/prepare":
                    local_models.launch()
                    return self.respond(200, {"chat": doudou_chat.cloud_state(), "speaker": learner_voice.status()})
                if self.path == "/learning":
                    return self.respond(200, study_memory.update(data))
                if self.path == "/speaker/clear":
                    return self.respond(200, learner_voice.clear())
                if self.path == "/tutor":
                    return self.respond(200, doudou_chat.chat(data))
                if self.path == "/tts":
                    local_models.launch()
                    sound = local_models.synthesize(data["text"])
                    self.send_response(200)
                    self.send_header("Content-Type", "audio/wav")
                    self.send_header("Content-Length", str(len(sound)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(sound)
                    return
            except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
                return
            except Exception:
                return self.respond(503, {})
        if (self.headers.get("Content-Type") != "application/octet-stream"
                or not re.fullmatch(r"\d{1,7}", length)
                or not 3200 <= int(length) <= RATE * 2 * 45 or int(length) % 2):
            return self.respond(400, {})
        pcm = self.rfile.read(int(length))
        if len(pcm) != int(length):
            return self.respond(400, {})
        try:
            if self.path == "/speaker/enroll":
                samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
                with LOCK:
                    start, end = speech_region(samples)
                return self.respond(200, learner_voice.enroll(samples[start:end]))
            result = recognize(pcm, "auto" if self.path == "/recognize" else "zh", self.path == "/listen")
        except Exception:
            return self.respond(503, {})
        self.respond(200, result)


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), LocalVoice) as server:
        load_model("zh")
        detector()
        if "--background" not in sys.argv:
            local_models.launch()
        print(f"SenseVoice ready at {HOST}:{PORT}. Close this window to stop.", flush=True)
        if "--open" in sys.argv:
            webbrowser.open(Path(__file__).resolve().with_name("game.html").as_uri())
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
