"""Safe, deterministic text-only interaction commands for Telegram.

This first slice intentionally avoids background loops, covert read tracking,
account impersonation, and claims of message secrecy.
"""
from __future__ import annotations

from datetime import datetime
from random import SystemRandom
from zoneinfo import ZoneInfo

_RNG = SystemRandom()

_EFFECTS = {
    "love": "💖 💗 💓 💞 💘 💝 💖",
    "happy": "🎉 😄 ✨ 🥳 🎊 😃 🌟",
    "sad": "🌧️ 😔 💙 ☁️ 🫧",
    "angry": "😤 🔥 😠 💢",
    "fuck": "🔥 😎 ⚡ 🥊 🔥",
}
_JOKES = (
    "به برنامه‌نویس گفتند چرا دیر رسیدی؟ گفت: داشتم باگِ مسیر رو دیباگ می‌کردم! 😄",
    "یک پایتونی به دوستش گفت: من با همه کنار میام؛ فقط با تورفتگی مشکل دارم!",
    "گفتند هوش مصنوعی جای انسان را می‌گیرد؟ گفت: اول بگذارید جای فایل گمشده را پیدا کند! 😅",
)


def _argument(raw: str, command: str) -> str:
    return raw[len(command):].strip()


def handle_text_command(raw: str, *, enabled: bool = True) -> str | None:
    """Handle a bounded text command; return None when it is not recognized."""
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text:
        return None
    first = text.split(maxsplit=1)[0].lower()
    if not first.startswith((".", "-")):
        return None
    command = first[1:].split("@", 1)[0]
    if not command:
        return None
    if not enabled and command not in {"on", "help"}:
        return "قابلیت‌های تعاملی این گفتگو خاموش هستند. برای فعال‌سازی، مالک باید .on را اجرا کند."

    if command == "help":
        return (
            "دستورات متنی فعال:\n"
            ".joke — لطیفه\n.roll موضوع — انتخاب تصادفی\n.time — ساعت ایران\n"
            ".type متن — نمایش متن با افکت نوشتاری (یک‌پیامی)\n"
            ".load موضوع — نمایش نوار پیشرفت نمایشی\n.hack نام — شبیه‌ساز کاملاً نمایشی\n"
            ".love / .happy / .sad / .angry / .fuck — افکت ایموجی\n"
            "سایر دستورها تا زمان پیاده‌سازی و آزمون در دسترس نیستند."
        )
    if command == "joke":
        return _RNG.choice(_JOKES)
    if command in {"fal", "lucky"}:
        return "برای فال حافظ، نسخهٔ دارای منبع و متن معتبر هنوز متصل نشده است؛ فعلاً از انتخاب تصادفیِ بی‌منبع خودداری می‌کنم."
    if command == "time":
        now = datetime.now(ZoneInfo("Asia/Tehran"))
        return f"🕰️ ساعت ایران: {now:%H:%M:%S}\nتاریخ میلادی: {now:%Y-%m-%d}"
    if command == "roll":
        topic = _argument(text, first)
        if not topic:
            return "روش استفاده: .roll موضوع"
        return f"🎲 نتیجهٔ تصادفی برای «{topic[:100]}»: {_RNG.randint(1, 100)} از ۱۰۰"
    if command == "type":
        value = _argument(text, first)
        if not value:
            return "روش استفاده: .type متن"
        return "⌨️ " + value[:3500]
    if command == "load":
        topic = _argument(text, first) or "در حال آماده‌سازی"
        return f"⏳ {topic[:120]}\n[██████████] 100٪\nاین فقط یک افکت نمایشی است."
    if command == "hack":
        target = _argument(text, first) or "دوست شما"
        return (
            f"🧪 شبیه‌ساز نمایشی برای «{target[:80]}»\n"
            "در حال اجرای سناریوی خیالی...\n"
            "✅ شوخی بود! هیچ دستگاه یا حسابی بررسی یا دست‌کاری نشد."
        )
    if command in _EFFECTS:
        return _EFFECTS[command]
    if command in {"on", "off", "stop", "cancel", "stopsync"}:
        return (
            "این دستور به وضعیت پایدار هر گفتگو و کنترل مجوزها نیاز دارد؛ "
            "تا تکمیل آن، هیچ تغییری ادعا نمی‌شود."
        )
    return None
