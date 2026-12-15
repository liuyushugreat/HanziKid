"""Offline smoke test for the full local stack. Uses only invented examples, no microphone."""
import http.client
import io
import json
import wave

import numpy as np


def call(path, payload=None):
    client = http.client.HTTPConnection("127.0.0.1", 18765, timeout=45)
    try:
        raw = isinstance(payload, bytes)
        if payload is None:
            client.request("GET", path)
        else:
            client.request("POST", path, payload if raw else json.dumps(payload).encode(),
                           {"Content-Type": "application/octet-stream" if raw else "application/json"})
        res = client.getresponse()
        assert res.status == 200, (path, res.status)
        data = res.read()
        return data if path == "/tts" else json.loads(data)
    finally:
        client.close()


def test():
    health = call("/health")
    assert all(health[k] for k in ("tts", "vad", "llm", "game")), health
    assert not call("/listen", bytes(64000))["voice"]
    noise = np.random.default_rng(0).normal(0, 200, 32000).astype("<i2")
    assert not call("/listen", noise.tobytes())["voice"]
    text = "我要一辆蓝色的星空火车。"
    with wave.open(io.BytesIO(call("/tts", {"text": text}))) as voice:
        assert voice.getnchannels() == 1 and voice.getsampwidth() == 2
        samples = np.frombuffer(voice.readframes(voice.getnframes()), dtype="<i2")
        pcm = np.interp(np.arange(0, len(samples), voice.getframerate()/16000),
                        np.arange(len(samples)), samples).astype("<i2")
    heard = call("/listen", pcm.tobytes())
    assert heard["voice"] and "蓝色" in heard["han"] and "火车" in heard["han"], heard
    plan = call("/dream/build", {"text": heard["text"], "context": "上张图纸：绿色恐龙城堡。"})
    assert plan["kind"] == "火车" and plan["color"] == "蓝色" and plan["theme"] == "星空", plan
    story = call("/dream/pet", {"text": "豆豆，讲一个小兔子的故事。", "context": "当前字：小。"})
    assert story["reply"] in ("故事", "探险"), story
    coach = call("/dream/coach", {"text": "这个字好难呀，我不会读。", "context": "当前学习目标：家。"})
    assert coach["intent"] != "忽略", coach
    print("OK: silence, noise, Serena, Silero, SenseVoice, Qwen3 build, pet and coach.")


if __name__ == "__main__":
    test()
