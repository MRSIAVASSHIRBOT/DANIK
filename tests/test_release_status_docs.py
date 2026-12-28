from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_readme_marks_previous_production_readback_as_historical():
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    assert "previous README recorded a Cloudflare production read-back dated **2026-12-12**" in readme
    assert "Worker version 82 was receiving 100% of traffic" in readme
    assert "The repository has changed since that checkpoint." in readme
    assert "historical release evidence, not proof that the current main commit is deployed" in readme
    assert "Do not assume the current webhook, Mini App menu button, Business account, KHERADVAR pairing or bridge consumer is live without a fresh read-back." in readme
    assert "A green GitHub Actions run does not prove an end-to-end Telegram round trip." in readme


def test_phase_audit_records_worker_v82_deployment_and_owner_acceptance_gates():
    audit = (ROOT / "docs" / "roadmap" / "EL_AI_E0_E21_PHASE_AUDIT_2026-12-09.md").read_text(encoding="utf-8")
    assert "7837ffda89dfd0f0d8961817cabd45129264318c" in audit
    assert "Worker v82" in audit
    assert "4a7ea621-7d1d-4185-9c81-c3bc3b62620f" in audit
    assert "serving 100% of traffic" in audit
    assert "physical-device acceptance remain" in audit
