from __future__ import annotations

import asyncio
import httpx
import pytest

from el_ai.integrations import local_agent


TOKEN = "a" * 43
TASK_ID = "12345678-1234-4234-8234-123456789abc"
DEVICE = {
    "platform": "windows",
    "mode": "local",
    "remote_access": False,
    "supported_apps": ["notepad", "calculator", "explorer", "browser", "chatgpt"],
    "capabilities": ["device.heartbeat", "app.launch.allowlisted"],
}


def _client(handler):
    return local_agent.LocalAgentClient(
        "http://127.0.0.1:8765",
        token=TOKEN,
        transport=httpx.MockTransport(handler),
    )


def test_local_agent_url_rejects_non_loopback_and_unsafe_urls():
    assert local_agent.validate_local_agent_url("http://127.0.0.1:8765") == "http://127.0.0.1:8765"
    for value in (
        "https://127.0.0.1:8765",
        "http://example.test:8765",
        "http://127.0.0.1:8765/v1",
        "http://user:pass@127.0.0.1:8765",
        "http://127.0.0.1:8765?token=x",
        "http://127.0.0.1:0",
        "http://127.0.0.1:65536",
    ):
        with pytest.raises(ValueError):
            local_agent.validate_local_agent_url(value)


def test_token_is_stored_in_os_vault_and_readback_verified(monkeypatch):
    state = {}

    class FakeStore:
        def save(self, username, record):
            state[username] = record

        def load(self, username):
            return state.get(username)

        def delete(self, username):
            state.pop(username, None)

    monkeypatch.setattr(local_agent, "KeyringCredentialStore", FakeStore)
    local_agent.store_local_agent_token(TOKEN)
    assert local_agent.load_local_agent_token() == TOKEN
    assert local_agent.local_agent_token_is_configured() is True
    assert local_agent.delete_local_agent_token() is True
    assert local_agent.load_local_agent_token() is None


def test_token_store_rejects_short_or_malformed_token():
    with pytest.raises(local_agent.LocalAgentError):
        local_agent.store_local_agent_token("short")
    with pytest.raises(local_agent.LocalAgentError):
        local_agent.store_local_agent_token("x" * 43 + "!")


def test_device_status_requires_authenticated_local_contract():
    def handler(request):
        assert request.method == "GET"
        assert request.url.path == "/v1/device"
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        return httpx.Response(200, json=DEVICE)

    client = _client(handler)
    result = asyncio.run(client.status())
    assert result["platform"] == "windows"
    assert result["remote_access"] is False
    asyncio.run(client.close())


def test_device_status_rejects_any_remote_access_contract():
    client = _client(lambda _request: httpx.Response(200, json={**DEVICE, "remote_access": True}))
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.status())
    asyncio.run(client.close())


def test_device_status_drops_unexpected_response_fields():
    payload = {**DEVICE, "username": "must not pass through", "private_path": "C:\\Users\\owner"}
    client = _client(lambda _request: httpx.Response(200, json=payload))
    result = asyncio.run(client.status())
    assert "username" not in result
    assert "private_path" not in result
    asyncio.run(client.close())


def test_tasks_validate_and_sanitize_records():
    def handler(request):
        assert request.method == "GET"
        assert request.url.path == "/v1/tasks"
        return httpx.Response(200, json={"tasks": [{
            "task_id": TASK_ID,
            "app_alias": "notepad",
            "status": "pending",
            "run_at": "2026-12-01T10:00:00+00:00",
            "error": "must not be forwarded",
        }]})

    client = _client(handler)
    result = asyncio.run(client.tasks())
    assert result == [{
        "task_id": TASK_ID,
        "app_alias": "notepad",
        "status": "pending",
        "run_at": "2026-12-01T10:00:00+00:00",
    }]
    asyncio.run(client.close())


def test_tasks_reject_unsafe_aliases_and_invalid_ids():
    client = _client(lambda _request: httpx.Response(200, json={"tasks": [{
        "task_id": TASK_ID,
        "app_alias": "powershell",
        "status": "pending",
        "run_at": "2026-12-01T10:00:00+00:00",
    }]}))
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.tasks())
    asyncio.run(client.close())


def test_process_inventory_calls_only_authenticated_bounded_read_endpoint():
    def handler(request):
        assert request.method == "GET"
        assert request.url.path == "/v1/processes"
        assert request.url.params["limit"] == "2"
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        return httpx.Response(200, json={"processes": [
            {"pid": 42, "name": "notepad.exe", "memory_rss_bytes": 1_048_576, "username": "private"},
            {"pid": 43, "name": "python.exe", "memory_rss_bytes": 2_097_152, "command_line": "private"},
        ]})

    client = _client(handler)
    result = asyncio.run(client.processes(limit=2))
    assert result == [
        {"pid": 42, "name": "notepad.exe", "memory_rss_bytes": 1_048_576},
        {"pid": 43, "name": "python.exe", "memory_rss_bytes": 2_097_152},
    ]
    asyncio.run(client.close())


@pytest.mark.parametrize("record", [
    {"pid": True, "name": "notepad.exe", "memory_rss_bytes": 1},
    {"pid": 0, "name": "notepad.exe", "memory_rss_bytes": 1},
    {"pid": 42, "name": "bad\nname", "memory_rss_bytes": 1},
    {"pid": 42, "name": "notepad.exe", "memory_rss_bytes": True},
    {"pid": 42, "name": "notepad.exe", "memory_rss_bytes": -1},
])
def test_process_inventory_rejects_malformed_records(record):
    client = _client(lambda _request: httpx.Response(200, json={"processes": [record]}))
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.processes(limit=1))
    asyncio.run(client.close())


def test_process_inventory_rejects_more_records_than_requested():
    client = _client(lambda _request: httpx.Response(200, json={"processes": [
        {"pid": 1, "name": "one.exe", "memory_rss_bytes": 0},
        {"pid": 2, "name": "two.exe", "memory_rss_bytes": 0},
    ]}))
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.processes(limit=1))
    asyncio.run(client.close())


def test_process_inventory_rejects_invalid_limits():
    client = _client(lambda _request: httpx.Response(200, json={"processes": []}))
    for value in (True, 0, 51, 1.5):
        with pytest.raises(local_agent.LocalAgentError):
            asyncio.run(client.processes(limit=value))
    asyncio.run(client.close())


def test_client_rejects_redirects_without_following_them():
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(302, headers={"Location": "https://example.test"})

    client = _client(handler)
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.status())
    assert len(calls) == 1
    asyncio.run(client.close())


def test_telegram_winstatus_reports_only_device_contract():
    class FakeClient:
        async def status(self):
            return {
                "supported_apps": ["notepad", "calculator"],
                "platform": "windows",
                "mode": "local",
                "remote_access": False,
            }

    result = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/winstatus"))
    assert "متصل و پاسخ‌گو" in result
    assert "دسترسی ورودی شبکه: غیرفعال" in result
    assert "notepad" in result


def test_telegram_winstatus_rejects_arguments():
    class FakeClient:
        async def status(self):
            raise AssertionError("invalid input must not call local API")

    result = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/winstatus extra"))
    assert "روش استفاده" in result


def test_telegram_wintasks_is_bounded_and_read_only():
    class FakeClient:
        async def tasks(self):
            return [{
                "task_id": TASK_ID,
                "app_alias": "notepad",
                "status": "pending",
                "run_at": "2026-12-01T10:00:00+00:00",
            }]

    result = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/wintasks 1"))
    assert "notepad" in result
    assert "در انتظار" in result
    assert TASK_ID in result

    invalid = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/wintasks 16"))
    assert "۱ تا ۱۵" in invalid


def test_telegram_winprocesses_is_bounded_and_read_only():
    class FakeClient:
        async def processes(self, *, limit):
            assert limit == 2
            return [
                {"pid": 42, "name": "notepad.exe", "memory_rss_bytes": 1_572_864},
                {"pid": 43, "name": "python.exe", "memory_rss_bytes": 2_097_152},
            ]

    rendered = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/winprocesses 2"))
    assert "پردازش‌های حساب ویندوز فعلی" in rendered
    assert "notepad.exe" in rendered and "PID: 42" in rendered
    assert "1.5 MB" in rendered

    invalid = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/winprocesses 16"))
    assert "۱ تا ۱۵" in invalid

    malformed = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/winprocesses nope"))
    assert "روش استفاده" in malformed


def test_local_agent_command_is_inert_when_not_configured():
    result = asyncio.run(local_agent.handle_owner_local_agent_command(None, "/winstatus"))
    assert "آماده نیست" in result


def test_local_agent_errors_are_sanitized_for_telegram():
    class FakeClient:
        async def status(self):
            raise local_agent.LocalAgentError("secret details must not leave the process")

    result = asyncio.run(local_agent.handle_owner_local_agent_command(FakeClient(), "/winstatus"))
    assert "secret details" not in result
    assert "ربات تلگرام همچنان فعال است" in result



def test_telegram_account_status_client_validates_masked_contract():
    def handler(request):
        assert request.url.path == "/v1/telegram-account/status"
        return httpx.Response(200, json={
            "configured": True,
            "mode": "local_only",
            "messaging_enabled": False,
        })

    client = _client(handler)
    result = asyncio.run(client.telegram_account_status())
    assert result == {
        "configured": True,
        "mode": "local_only",
        "messaging_enabled": False,
    }
    asyncio.run(client.close())


def test_telegram_account_status_rejects_secret_fields():
    def handler(_request):
        return httpx.Response(200, json={
            "configured": True,
            "mode": "local_only",
            "messaging_enabled": False,
            "session_string": "must-not-be-returned",
        })

    client = _client(handler)
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.telegram_account_status())
    asyncio.run(client.close())


def test_telegram_account_check_validates_read_only_authorization():
    def handler(request):
        assert request.url.path == "/v1/telegram-account/check"
        return httpx.Response(200, json={"configured": True, "authorized": True})

    client = _client(handler)
    result = asyncio.run(client.telegram_account_check())
    assert result == {"configured": True, "authorized": True}
    asyncio.run(client.close())


def test_telegram_account_check_rejects_impossible_authorized_state():
    def handler(_request):
        return httpx.Response(200, json={"configured": False, "authorized": True})

    client = _client(handler)
    with pytest.raises(local_agent.LocalAgentError):
        asyncio.run(client.telegram_account_check())
    asyncio.run(client.close())


def test_telegram_status_commands_are_read_only_and_owner_scoped_by_router():
    class FakeClient:
        async def telegram_account_status(self):
            return {
                "configured": True,
                "mode": "local_only",
                "messaging_enabled": False,
            }

        async def telegram_account_check(self):
            return {"configured": True, "authorized": True}

    status = asyncio.run(
        local_agent.handle_owner_local_agent_command(FakeClient(), "/telegramstatus")
    )
    assert "فقط‌خواندنی" in status
    assert "ارسال پیام و پاسخ‌گویی خودکار: غیرفعال" in status

    checked = asyncio.run(
        local_agent.handle_owner_local_agent_command(FakeClient(), "/telegramcheck")
    )
    assert "هیچ گفت‌وگو یا پیامی را نخواند و ارسال نکرد" in checked


def test_telegram_status_commands_reject_arguments_without_api_calls():
    class FakeClient:
        async def telegram_account_status(self):
            raise AssertionError("invalid input must not call local API")

        async def telegram_account_check(self):
            raise AssertionError("invalid input must not call local API")

    status = asyncio.run(
        local_agent.handle_owner_local_agent_command(FakeClient(), "/telegramstatus extra")
    )
    checked = asyncio.run(
        local_agent.handle_owner_local_agent_command(FakeClient(), "/telegramcheck extra")
    )
    assert "روش استفاده" in status
    assert "روش استفاده" in checked
