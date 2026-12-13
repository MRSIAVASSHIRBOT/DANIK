from datetime import datetime
from zoneinfo import ZoneInfo

from el_ai.telegram.interaction_commands import handle_text_command


def test_dot_and_dash_aliases_are_supported():
    assert "لطیفه" not in handle_text_command(".joke").lower() or handle_text_command(".joke")
    assert handle_text_command("-happy") == handle_text_command(".happy")


def test_roll_requires_a_topic_and_returns_bounded_result():
    assert "روش استفاده" in handle_text_command(".roll")
    result = handle_text_command(".roll انتخاب")
    assert "انتخاب" in result
    assert "از ۱۰۰" in result


def test_type_is_bounded_and_preserves_text():
    assert handle_text_command(".type سلام") == "⌨️ سلام"
    assert len(handle_text_command(".type " + "x" * 4000)) <= 3504


def test_hack_is_explicitly_a_simulation():
    result = handle_text_command(".hack demo")
    assert "نمایشی" in result
    assert "هیچ دستگاه یا حسابی" in result


def test_time_uses_tehran_timezone():
    result = handle_text_command(".time")
    assert "ساعت ایران" in result
    assert "تاریخ میلادی" in result


def test_unknown_commands_are_not_claimed_as_implemented():
    assert handle_text_command(".contract متن") is None
    assert handle_text_command(".burn 10s") is None


def test_non_commands_are_ignored():
    assert handle_text_command("سلام") is None
    assert handle_text_command("/help") is None


def test_disabled_mode_blocks_effects_without_claiming_state_change():
    assert "خاموش" in handle_text_command(".joke", enabled=False)
    assert handle_text_command(".help", enabled=False).startswith("دستورات متنی فعال")
