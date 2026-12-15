"""Loopback-only recognizer for HanziKid. No recording files, network inference or log of speech."""
import json
import os
from pathlib import Path
import re
import sys
import threading
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import webbrowser

import numpy as np
from pypinyin import pinyin, Style
import sherpa_onnx
from dream_ai import direct

MODEL = Path(os.environ["LOCALAPPDATA"]) / "HanziKid/sensevoice"
HOST, PORT = "127.0.0.1", 18765
RATE = 16000
LOCK = threading.Lock()


@lru_cache(maxsize=2)
def load_model(language):
    return sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(MODEL / "model.int8.onnx"), tokens=str(MODEL / "tokens.txt"),
        num_threads=3, language=language, use_itn=False)


def recognize(pcm, language):
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    # Short, isolated syllables need a little context at both edges.
    with LOCK:
        model = load_model(language)
        stream = model.create_stream()
        stream.accept_waveform(RATE, np.pad(samples, (2400, 4000)))
        model.decode_stream(stream)
        text = re.sub(r"<\|.*?\|>", "", stream.result.text).strip()
    han = "".join(re.findall(r"[\u3400-\u9fff]", text))
    return {"text": text, "han": han, "pinyin": [s[0] for s in pinyin(han, style=Style.TONE)]}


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
        self.send_header("Access-Control-Allow-Origin", "null")  # file:// game and index
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return (self.headers.get("Host") == f"{HOST}:{PORT}"
                and self.headers.get("Origin") in (None, "null"))

    def do_OPTIONS(self):
        self.respond(200 if self.allowed() else 403, {})

    def do_GET(self):
        if self.allowed() and self.path == "/health":
            self.respond(200, {"engine": "HanziKid-SenseVoice", "rate": RATE, "dreams": True})
        else:
            self.respond(404, {})

    def do_POST(self):
        if not self.allowed() or self.path not in ("/recognize", "/recognize/zh", "/dream/pet", "/dream/build"):
            return self.respond(403, {})
        length = self.headers.get("Content-Length", "")
        if self.path.startswith("/dream/"):
            if (self.headers.get("Content-Type") != "application/json"
                    or not re.fullmatch(r"\d{1,4}", length) or not 1 <= int(length) <= 2048):
                return self.respond(400, {})
            try:
                result = direct(self.path.split("/")[-1], json.loads(self.rfile.read(int(length))))
            except Exception:
                return self.respond(503, {})
            return self.respond(200, result)
        if (self.headers.get("Content-Type") != "application/octet-stream"
                or not re.fullmatch(r"\d{1,7}", length)
                or not 3200 <= int(length) <= RATE * 2 * 45 or int(length) % 2):
            return self.respond(400, {})
        pcm = self.rfile.read(int(length))
        if len(pcm) != int(length):
            return self.respond(400, {})
        try:
            result = recognize(pcm, "zh" if self.path.endswith("/zh") else "auto")
        except Exception:
            return self.respond(503, {})
        self.respond(200, result)


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), LocalVoice) as server:
        load_model("zh")
        print(f"SenseVoice ready at {HOST}:{PORT}. Close this window to stop.", flush=True)
        if "--open" in sys.argv:
            webbrowser.open(Path(__file__).resolve().with_name("game.html").as_uri())
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
