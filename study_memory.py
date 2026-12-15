"""Local, bounded learning evidence. No transcript, recording or free-form model notes."""
from pathlib import Path
import re
import threading
import time

import kid_store

SENTENCES = re.findall(r'\bt:\s*"([^"]+)"', Path(__file__).with_name("data.js").read_text(encoding="utf-8"))
WORDS = "".join(dict.fromkeys(re.findall(r"[\u3400-\u9fff]", "".join(SENTENCES))))
TOPICS = ("动物", "自然", "太空", "交通", "建造", "运动", "音乐", "绘画", "故事", "数学")
STYLES = ("观察", "想象", "提问", "举例", "动作", "故事")
_lock = threading.Lock()


def _load():
    return kid_store.read("learning") or {
        "words": {}, "sentences": {}, "methods": {"slow": [0, 0], "split": [0, 0]},
        "topics": {}, "styles": {}, "notes": [], "attempts": 0,
    }


def _method(book):
    # Compare successful retries / actual demonstrations with smoothing. Sample
    # the less-used method occasionally so an early win cannot lock in a policy.
    outcomes = book["methods"]
    total = sum(n for _, n in outcomes.values())
    if total < 4 or total % 6 == 5:
        return min(outcomes, key=lambda name: outcomes[name][1])
    return max(outcomes, key=lambda name: (outcomes[name][0]+1)/(outcomes[name][1]+2))


def _summary(book):
    cards = book["words"]
    known = "".join(ch for ch, c in cards.items() if c.get("mastered"))
    weak = sorted((ch for ch, c in cards.items() if c.get("need")),
                  key=lambda ch: (-cards[ch].get("miss", 0), cards[ch].get("last", 0)))
    method = _method(book)
    hint = "放慢读音" if method == "slow" else "拆开拼音再连读"
    focus = f"先复习「{weak[0]}」" if weak else "试一个新字"
    return {"known": known, "review": "".join(weak), "attempts": book["attempts"],
            "sentences": sum(bool(c.get("pass")) for c in book["sentences"].values()),
            "method": method, "plan": f"{focus}，卡住时先{hint}。",
            "note": book["notes"][-1] if book["notes"] else ""}


def _note(book, message):
    if not book["notes"] or book["notes"][-1] != message:
        book["notes"] = book["notes"][-11:] + [message]


def _import(book, data):
    # A browser's older snapshot can add evidence, never inflate attempts or
    # undo a more recent correction. Only import whitelisted curriculum IDs.
    for field in ("seen", "weak", "known"):
        chars = data.get(field, "")
        if not isinstance(chars, str) or len(chars) > len(WORDS):
            raise ValueError("Invalid word list")
        for ch in chars:
            if ch not in WORDS:
                continue
            card = book["words"].setdefault(ch, {})
            if not card.get("last"):
                if field == "known":
                    card.update(mastered=True, need=False)
                elif field == "weak" and not card.get("mastered"):
                    card["need"] = True
    done = data.get("done", [])
    if not isinstance(done, list):
        raise ValueError("Invalid sentence list")
    for index in done:
        if type(index) is int and 0 <= index < len(SENTENCES):
            book["sentences"].setdefault(SENTENCES[index], {"pass": 1})


def _grade(book, data):
    word, line = data.get("char"), data.get("sentence")
    points = data.get("points")
    if type(points) not in (float, int) or not 0 <= points <= 100:
        raise ValueError("Not a grade")
    if isinstance(word, str) and len(word) == 1 and word in WORDS:
        card = book["words"].setdefault(word, {})
    elif not word and type(line) is int and 0 <= line < len(SENTENCES):
        # A sentence score is not evidence about every individual character.
        card = book["sentences"].setdefault(SENTENCES[line], {})
    else:
        raise ValueError("Unknown exercise")
    ok = points >= 65
    key = "pass" if ok else "miss"
    card[key] = card.get(key, 0) + 1
    card.update(last=int(time.time()), points=round(points, 1))
    book["attempts"] += 1
    if not word:
        return
    method = data.get("help")
    if method in ("slow", "split"):
        outcomes = book["methods"][method]
        outcomes[0] += int(ok)
        outcomes[1] += 1
        if sum(n for _, n in book["methods"].values()) % 4 == 0:
            slow, split = book["methods"].values()
            _note(book, f"提示后读对：慢读 {slow[0]}/{slow[1]}，拆音 {split[0]}/{split[1]}。")
    if not ok:
        card.update(need=True, mastered=False, streak=0)
    elif data.get("blind") is True and not method:
        card.update(need=False, mastered=True)
    elif card.get("need") and not method:
        card["streak"] = card.get("streak", 0) + 1
        if card["streak"] >= 2:
            card["need"] = False


def update(data):
    with _lock:
        book = _load()
        if data.get("action") == "import":
            _import(book, data)
        elif data.get("action") == "choiceMiss":
            ch = data.get("char")
            if not isinstance(ch, str) or len(ch) != 1 or ch not in WORDS:
                raise ValueError("Unknown word")
            # A mistaken selection is review evidence, not a pronunciation score.
            card = book["words"].setdefault(ch, {})
            card.update(need=True, mastered=False, streak=0, last=int(time.time()),
                        choicesMissed=card.get("choicesMissed", 0) + 1)
        elif data.get("action") == "grade":
            _grade(book, data)
        elif data.get("action") != "summary":
            raise ValueError("Unknown operation")
        if data["action"] != "summary":
            kid_store.write("learning", book)
        return _summary(book)


def observe(choice):
    """The model can nominate an interest and an approach, never grade or write arbitrary text."""
    topic, style = choice.get("topic"), choice.get("style")
    if topic not in TOPICS and style not in STYLES:
        return
    with _lock:
        book = _load()
        for field, value, allowed in (("topics", topic, TOPICS), ("styles", style, STYLES)):
            if value in allowed:
                scores = book[field]
                for old in scores:
                    scores[old] = round(scores[old] * .9, 3)
                scores[value] = scores.get(value, 0) + 1
        if topic in TOPICS and style in STYLES:
            _note(book, f"下次可以从{topic}聊起，试试用{style}引出一个字。")
        kid_store.write("learning", book)


def suggestion():
    with _lock:
        book = _load()
        # Only return a teaching instruction from fixed categories, not a profile.
        topic, style = (max(book[k], key=book[k].get, default="") for k in ("topics", "styles"))
        return f"合适时用{topic}作例子，试试{style}。" if topic and style else ""
