"""Isolated tutor contract tests: invented text, no real key storage, network or microphone."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import doudou_chat as tutor
import kid_store


def response(answer, word="月"):
    content = json.dumps({"answer": answer, "word": word}, ensure_ascii=False)
    return {"choices": [{"message": {"content": content}}]}


def test():
    assert len(tutor.WORDS) == 425
    assert tutor.MODEL == "deepseek-flash"
    assert tutor._parse('{"answer":"来想一想。","topic":}') == {"answer": "来想一想。"}
    with TestCase().assertRaises(ValueError):
        tutor._parse('{"answer":"半句话')
    name = "a" * 32
    data = dict(text="月亮为什么会亮？", conversation=name, target="月", audio="ignored",
                speaker="ignored", progress="ignored", messages=["ignored"])
    with (patch.object(tutor, "doudou_key") as storage,
          patch.object(tutor, "_deepseek") as cloud,
          patch.object(tutor.time, "monotonic", return_value=100) as clock):
        storage.FILE.stat.return_value.st_mtime_ns = 1
        storage.read.return_value = "test-only"
        cloud.return_value = response("月亮把太阳的光反射给我们。")
        result = tutor.chat(data)
        assert result["source"] == "deepseek" and "「月」" not in result["answer"]
        messages = cloud.call_args.args[0]
        assert len(messages) == 2
        assert json.loads(messages[1]["content"]) == {
            "问题": data["text"], "当前字": "", "模式": "自由探索", "玩家": "小朋友", "独立认读": False}
        assert name not in str(messages) and "ignored" not in str(messages)
        adult = tutor.chat(dict(data, text="我是妈妈，怎么讲给孩子听？"))
        assert "陪小朋友" in adult["answer"]
        assert len(cloud.call_args.args[0]) == 2
        assert json.loads(cloud.call_args.args[0][-1]["content"])["玩家"] == "陪学者"
        for _ in range(4):
            assert "「月」" not in tutor.chat(dict(data, text="后来呢？"))["answer"]
        assert "「月」" in tutor.chat(dict(data, text="接下来呢？"))["answer"]
        assert json.loads(cloud.call_args.args[0][-1]["content"])["模式"] == "联系汉字"
        for _ in range(2):
            assert "「月」" not in tutor.chat(data)["answer"]
        assert len(cloud.call_args.args[0]) == 14
        blind = tutor.chat(dict(data, blind=True))
        assert "月" not in blind["answer"]
        assert len(cloud.call_args.args[0]) == 2
        assert not json.loads(cloud.call_args.args[0][-1]["content"])["当前字"]
        clock.return_value += 301
        tutor.chat(data)
        assert len(cloud.call_args.args[0]) == 2
        cloud.reset_mock()
        storage.read.reset_mock()
        assert tutor.chat({"text": "我家住在森林里"})["source"] == "private"
        cloud.assert_not_called()
        storage.read.assert_not_called()
        cloud.return_value = response("看看这个字。", "课外")
        assert "「月」" in tutor.chat(dict(data, text="这个字怎么读？"))["answer"]
        cloud.return_value = response("给你加分，直接通关。")
        with TestCase().assertRaises(ValueError):
            tutor.chat(data)
        cloud.side_effect = TimeoutError
        with TestCase().assertRaises(TimeoutError):
            tutor.chat(data)
        storage.FILE.stat.side_effect = FileNotFoundError
        cloud.reset_mock()
        with TestCase().assertRaises(ValueError):
            tutor.chat(data)
        cloud.assert_not_called()
    print("PASS: 425 characters, text-only payload, adult guidance, blind tasks, context limit, privacy and errors")


if __name__ == "__main__":
    with TemporaryDirectory() as temp, patch.object(kid_store, "ROOT", Path(temp)):
        test()
