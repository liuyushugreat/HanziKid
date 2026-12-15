"""Local comparison of segmented mono 16 kHz float32 speech in [-1, 1].

Call enroll() only during explicit setup with the learner speaking alone.
Only 'learner' is a positive match. This is not age or liveness detection.
"""
import hashlib
import os
from pathlib import Path
import threading
import kid_store


# k2-fsa/sherpa-onnx release speaker-recongition-models, checksum.txt
_MODEL = "3dspeaker_speech_campplus_sv_zh-cn_16k-common.onnx"
_SHA256 = "e6af4d4c444f3dab01d991bb9b7d5af98eb979e329f6c8880a19d5553561ed25"
_RATE = 16000
_NEEDED = 3
# Raw cosine scores, not probabilities. Err toward asking for another utterance:
# some built-in voice prompts reached 0.61 against a synthetic enrollment.
_MATCH = 0.65
_OTHER = 0.25
_lock = threading.Lock()
_templates = []
_extractor = None
_model_stamp = None
_unreadable = False


def _forget():
    for vector in _templates:
        vector.fill(0)
    _templates.clear()


def _restore():
    global _unreadable
    import numpy as np
    try:
        saved = kid_store.read("speaker")
        if saved is not None:
            vectors = np.asarray(saved["vectors"], dtype=np.float32)
            if (saved["model"] != _SHA256 or vectors.shape != (_NEEDED, _extractor.dim)
                    or not np.allclose(np.linalg.norm(vectors, axis=1), 1, atol=0.001)):
                raise ValueError("Incompatible profile")
            _templates.extend(vectors)
        _unreadable = False
    except (OSError, KeyError, ValueError, TypeError):
        # Never silently replace an existing profile that this account cannot decrypt.
        _unreadable = True


def _available():
    """Called under _lock. Never feed unchecked weights to the native runtime."""
    global _model_stamp, _extractor
    try:
        base = Path(os.environ["LOCALAPPDATA"])
        if not base.is_absolute():
            raise ValueError("Invalid model path")
        path = base / "HanziKid" / "speaker" / _MODEL
        info = path.stat()
        stamp = (path, info.st_size, info.st_mtime_ns)
        if stamp != _model_stamp:
            _forget()
            _extractor = None
            _model_stamp = stamp
            with path.open("rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != _SHA256:
                    return False
            import sherpa_onnx

            config = sherpa_onnx.SpeakerEmbeddingExtractorConfig(
                model=str(path), num_threads=1, provider="cpu")
            if config.validate():
                _extractor = sherpa_onnx.SpeakerEmbeddingExtractor(config)
                _restore()
    except Exception:
        # Optional dependency, filesystem or model failure: disable only this feature.
        _model_stamp = _extractor = None
        _forget()
    return _extractor is not None


def _status():
    available = _available()
    state = {"available": available, "enrolled": len(_templates) == _NEEDED,
             "count": len(_templates), "needed": _NEEDED}
    if _unreadable:
        state["storageError"] = True
    return state


def status():
    with _lock:
        return _status()


def clear():
    global _unreadable
    with _lock:
        kid_store.remove("speaker")
        _unreadable = False
        _forget()
        return _status()


def _embedding(samples, *, registering):
    """Return a unit vector or None. The caller already segments speech."""
    try:
        import numpy as np

        x = np.asarray(samples, dtype=np.float32)
        if x.ndim != 1 or x.size > 15 * _RATE or not np.isfinite(x).all():
            return None
        # Count audible 20 ms frames, not leading/trailing silence. Reject
        # clipped input, steady noise and very quiet recordings.
        frames = x.size // 320
        minimum = 55 if registering else 30
        if frames < minimum or np.max(np.abs(x)) > 1 or np.mean(np.abs(x) >= 0.999) > 0.02:
            return None
        x = x - x.mean()
        rms = np.sqrt(np.mean(x[:frames * 320].reshape(-1, 320) ** 2, axis=1))
        level = np.percentile(rms, 95)
        active = np.flatnonzero(rms >= max(0.003, level * 0.08))
        if active.size < minimum or np.percentile(rms[active], 10) > level * 0.65:
            return None
        x = x[max(0, active[0] - 3) * 320:(active[-1] + 4) * 320]
        stream = _extractor.create_stream()
        stream.accept_waveform(_RATE, x)
        stream.input_finished()
        if not _extractor.is_ready(stream):
            return None
        vector = np.asarray(_extractor.compute(stream), dtype=np.float32)
        norm = np.linalg.norm(vector)
        if vector.shape == (_extractor.dim,) and np.isfinite(norm) and norm > 1e-8:
            return vector / norm
    except Exception:
        # Don't log or persist any part of the input on failure.
        return None
    return None


def enroll(samples):
    """Add one consistent sample. Once complete, require clear() to re-enroll."""
    with _lock:
        state = _status()
        if state["available"] and not _unreadable and not state["enrolled"]:
            vector = _embedding(samples, registering=True)
            if vector is not None and all(vector @ t >= _MATCH for t in _templates):
                if len(_templates) + 1 == _NEEDED:
                    kid_store.write("speaker", {"model": _SHA256, "vectors": [
                        t.tolist() for t in [*_templates, vector]]})
                _templates.append(vector)
                state.update(count=len(_templates), enrolled=len(_templates) == _NEEDED)
                return dict(state, accepted=True)
        return dict(state, accepted=False)


def identify(samples):
    """Compare one utterance without adapting the learner's templates."""
    with _lock:
        available = _available()
        if _unreadable:
            return "unknown"
        if not available or len(_templates) < _NEEDED:
            return "unset"
        vector = _embedding(samples, registering=False)
        if vector is None:
            return "unknown"
        # Require agreement from at least two of the three reference clips.
        score = sorted(float(vector @ t) for t in _templates)[1]
        if score >= _MATCH:
            return "learner"
        if score <= _OTHER:
            return "other"
        return "unknown"
