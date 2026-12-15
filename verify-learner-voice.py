"""Offline Windows smoke test. Synthesized speech stays in memory, no microphone."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from unittest.mock import patch

import numpy as np

import learner_voice as speaker
import kid_store


def synthetic_clips():
    # Windows desktop voices only. Write length-prefixed PCM directly to a pipe.
    script = r"""
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Speech
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,'Sixteen','Mono')
    $writer = [System.IO.BinaryWriter]::new([Console]::OpenStandardOutput())
    function Speak($text) {
        $buffer = [System.IO.MemoryStream]::new()
        $s.SetOutputToAudioStream($buffer, $format)
        $s.Speak($text)
        $writer.Write([int]$buffer.Length)
        $writer.Write($buffer.ToArray())
        $buffer.Dispose()
    }
    $s.SelectVoice('Microsoft Huihui Desktop')
    Speak '小兔子去山上采蘑菇。'
    Speak '白云飘在蓝蓝的天空中。'
    Speak '今天我们一起去公园玩吧。'
    Speak '我看见河边有一只小鸭子。'
    $s.SelectVoice('Microsoft Zira Desktop')
    Speak 'The little duck is swimming in the river.'
    $s.Dispose()
    $writer.Dispose()
    """
    data = subprocess.check_output(["powershell.exe", "-NoProfile", "-NonInteractive",
                                    "-Command", script], timeout=30)
    clips = []
    while data:
        size = int.from_bytes(data[:4], "little")
        assert 0 < size <= len(data) - 4
        clips.append(np.frombuffer(data, "<i2", size // 2, 4).astype(np.float32) / 32768)
        data = data[size + 4:]
    return clips


def check_game_prompts():
    if not shutil.which("ffmpeg"):
        print("SKIP: ffmpeg unavailable; game prompt comparison omitted")
        return
    for name in ("lesson", "echo", "mole", "snake", "race"):
        path = Path(__file__).with_name(f"{name}-voice.mp3")
        pcm = subprocess.check_output(["ffmpeg", "-nostdin", "-loglevel", "error",
                                       "-i", str(path), "-t", "10", "-ac", "1",
                                       "-ar", "16000", "-f", "f32le", "pipe:1"], timeout=15)
        samples = np.frombuffer(pcm, "<f4")
        assert samples.size
        for start in range(0, samples.size, 80000):
            assert speaker.identify(samples[start:start + 80000]) in ("other", "unknown"), name
    print("PASS: no learner credit for five built-in voice tracks")


def main():
    with patch.object(speaker, "os") as missing:
        missing.environ = {}
        assert not speaker.status()["available"]
        assert speaker.identify(None) == "unset" and not speaker.enroll(None)["accepted"]
    with patch.object(speaker, "_SHA256", "wrong"), patch.object(speaker, "_model_stamp", None):
        assert not speaker.status()["available"]
    initial = {"available": True, "enrolled": False, "count": 0, "needed": 3}
    assert speaker.status() == initial
    a, b, c, probe, other = synthetic_clips()
    invalid = [a[:3200], np.zeros(32000), np.ones(32000), np.full(32000, np.nan),
               np.stack((a, a)), np.random.default_rng(0).normal(0, 0.05, 32000)]
    for clip in invalid:
        assert not speaker.enroll(clip)["accepted"]
    assert speaker.enroll(a)["count"] == 1
    assert speaker.identify(probe) == "unset"
    assert not speaker.enroll(other)["accepted"]
    assert speaker.enroll(b)["count"] == 2
    assert not (kid_store.ROOT / "speaker.dpapi").exists()
    assert speaker.enroll(c)["enrolled"]
    speaker._forget()
    speaker._model_stamp = None
    assert speaker.status()["enrolled"]
    assert not speaker.enroll(other)["accepted"]
    assert speaker.identify(probe) == "learner"
    assert speaker.identify(other) == "other"
    check_game_prompts()
    for clip in invalid:
        assert speaker.identify(clip) == "unknown"
    with patch.object(speaker, "_extractor") as broken:
        broken.create_stream.side_effect = RuntimeError
        assert speaker.identify(probe) == "unknown"
    assert speaker.clear() == initial
    speaker._model_stamp = None
    assert speaker.status() == initial and not (kid_store.ROOT / "speaker.dpapi").exists()
    assert speaker.identify(probe) == "unset"
    with ThreadPoolExecutor(4) as pool:
        states = list(pool.map(speaker.enroll, [a, b, c] * 2))
        assert sum(state["accepted"] for state in states) == 3
        results = list(pool.map(speaker.identify, [probe, other] * 3))
        assert results == ["learner", "other"] * 3
    assert speaker.clear() == initial
    (kid_store.ROOT / "speaker.dpapi").write_bytes(b"invalid")
    speaker._model_stamp = None
    assert speaker.status()["storageError"] and not speaker.enroll(a)["accepted"]
    assert speaker.identify(probe) == "unknown"
    assert speaker.clear() == initial
    print("PASS: encrypted restart, clear, corrupt data, synthetic enrollment, held-out learner, other voice, invalid input, "
          "model failures, concurrency and reset")


if __name__ == "__main__":
    with TemporaryDirectory() as temp, patch.object(kid_store, "ROOT", Path(temp)):
        main()
