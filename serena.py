"""Private stdin/stdout worker. Only receives tutor lines, never microphone audio."""
import contextlib
import io
import json
import os
from pathlib import Path
import struct
import sys
import wave

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1",
                  TOKENIZERS_PARALLELISM="false", GRADIO_ANALYTICS_ENABLED="False")
ROOT = Path(os.environ["LOCALAPPDATA"]) / "HanziKid" / "Qwen3-TTS"
STYLE = "用温柔自然的年轻女声，像耐心的幼儿园老师陪小朋友玩。普通话，咬字清楚，语速稍慢，亲切而不夸张。"


def load():
    import torch
    torch.set_num_threads(4)
    torch.set_float32_matmul_precision("high")
    try:
        from faster_qwen3_tts import FasterQwen3TTS
    except ImportError:
        pass
    else:
        if not os.getenv("HANZIKID_NO_GRAPHS"):
            return FasterQwen3TTS.from_pretrained(
                str(ROOT), device="cuda", dtype=torch.bfloat16, max_seq_len=1024,
                attn_implementation="sdpa", local_files_only=True)
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(
        str(ROOT), device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa",
        local_files_only=True)


def render(model, text):
    import numpy as np
    audio, rate = model.generate_custom_voice(
        text=text, speaker="Serena", language="Chinese", instruct=STYLE,
        temperature=0.6, top_k=24, max_new_tokens=min(460, 36+len(text)*8))
    samples = np.asarray(audio[0], dtype=np.float32).reshape(-1)
    if not np.isfinite(samples).all() or len(samples) < rate*.12:
        raise ValueError("Invalid waveform")
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setparams((1, 2, rate, 0, "NONE", ""))
        w.writeframes((np.clip(samples, -1, 1)*32767).astype("<i2").tobytes())
    return out.getvalue()


if __name__ == "__main__":
    pipe = sys.stdout.buffer
    with contextlib.redirect_stdout(sys.stderr):
        tts = load()
        pipe.write(b"READY\n")
        pipe.flush()
        for line in sys.stdin.buffer:
            try:
                data = render(tts, json.loads(line))
            except Exception as exc:
                print("Serena:", type(exc).__name__, file=sys.stderr)
                data = b""
            pipe.write(struct.pack("<I", len(data)) + data)
            pipe.flush()
