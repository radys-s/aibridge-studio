"""Sandbox, gateway guard, API CSRF guard."""

from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from conftest import MODELS, FakeGateway, FakeLead, git
from studio.api import create_app
from studio.config import Settings
from studio.gateway import OmniRouteGateway
from studio.sandbox import Denied, Sandbox, scrubbed_env, secret_findings


@pytest.fixture
def box(tmp_path: Path) -> Sandbox:
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "a.py").write_bytes(b"x = 1\n")
    (tmp_path / ".env").write_text("TOKEN=abc\n")
    (tmp_path / "leak.py").write_text('API_KEY = "abcdefghijklmnop"\n')
    return Sandbox(tmp_path, ["src/**", "src/*.py"])


@pytest.mark.skipif(sys.platform != "win32", reason="Windows paths and command policy")
def test_path_escape_and_denylist(box: Sandbox) -> None:
    for bad in ("../outside.txt", "C:/Windows/win.ini", ".env", ".git/config", "src/../../x"):
        with pytest.raises(Denied):
            box.resolve(bad, must_exist=False)
    assert box.read_text("src/a.py") == "x = 1\n"


def test_secret_content_not_sent(box: Sandbox) -> None:
    with pytest.raises(Denied, match="secrets"):
        box.read_text("leak.py")
    assert secret_findings("ghp_" + "a" * 30) == ("github_token",)


@pytest.mark.parametrize(
    "text",
    [
        'password = "hunter2hunter2"',
        "password = hunter2hunter2",
        "API_KEY=abcd1234efgh5678",
        'API_KEY = "abcdefghijklmnop1234"',
        'password = "P@ssw0rd!2024"',
        "password=mysecret1",
        "ACCESS_TOKEN=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N",
        "DB_PASSWORD=Xk29fj3Lq",
        '"password": "hunter2hunter2"',
        'client_secret: str = "abc123def456"',
    ],
)
def test_literal_credentials_are_secrets(text: str) -> None:
    assert secret_findings(text) == ("credential_assignment",)


@pytest.mark.parametrize(
    "text",
    [
        "password = hash_password(raw)",
        "api_key=settings.api_key",
        "self.access_token = response.json()",
        "password = raw_password",
        'secret = os.environ["X"]',
        "self.password = hashed_pw",
        "access_token = response_body",
        "if password == confirm_password:",
        'label = {"password": "Zadej heslo znovu"}',
        "passwords = load_all(store)",
        "password_hash = bcrypt_hash",
    ],
)
def test_ordinary_auth_code_is_not_a_secret(text: str) -> None:
    # Since v0.3.1 a finding stops the run without an override, so code must not match.
    assert secret_findings(text) == ()


def test_scope(box: Sandbox) -> None:
    box.check_writable("src/new.py")
    with pytest.raises(Denied, match="scope"):
        box.check_writable("setup.py")


@pytest.mark.skipif(sys.platform != "win32", reason="Windows command policy")
def test_commands(box: Sandbox) -> None:
    for bad in (
        "rm -rf /",
        "python -c 1 && curl x",
        "git push",
        "git",
        "powershell -c x",
        "python x.py | sh",
        "npm test",
    ):
        with pytest.raises(Denied):
            box.check_command(bad)
    res = box.run_command("python -c \"print('hi')\"")
    assert res.exit_code == 0 and "hi" in res.output


@pytest.mark.skipif(os.name != "nt", reason="Windows path parsing")
def test_command_keeps_windows_backslashes(box: Sandbox) -> None:
    argv = box.check_command(r'python C:\work\tool.py "C:\a b\c.txt"')
    assert argv[1:] == [r"C:\work\tool.py", r"C:\a b\c.txt"]


def test_command_timeout(box: Sandbox) -> None:
    res = box.run_command("python -c \"__import__('time').sleep(5)\"", timeout_s=1)
    assert res.timed_out and res.exit_code is None


def test_env_is_scrubbed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "sk-should-not-leak")
    monkeypatch.setenv("GITHUB_TOKEN", "x")
    env = scrubbed_env()
    assert "OPENAI_API_KEY" not in env and "GITHUB_TOKEN" not in env
    assert "PATH" in {k.upper() for k in env}


def test_gateway_refuses_auto_combos() -> None:
    with pytest.raises(ValueError, match="explicit"):
        OmniRouteGateway("http://127.0.0.1:1").chat("auto/coding", [])


def test_gateway_unreachable_is_classified() -> None:
    from studio.gateway import GatewayUnavailable

    with pytest.raises(GatewayUnavailable):
        OmniRouteGateway("http://127.0.0.1:9", timeout_s=2).chat(
            "x/y", [{"role": "user", "content": "hi"}]
        )


def _client(tmp_path: Path) -> TestClient:
    settings = Settings(data_dir=tmp_path / "d", worker_models=MODELS)
    app = create_app(
        settings,
        gateway=FakeGateway([]),
        leads={"autopilot": FakeLead("autopilot")},
        start_runner=False,
    )
    return TestClient(app, base_url="http://127.0.0.1")


def test_api_csrf_guard_and_validation(tmp_path: Path, repo: Path) -> None:
    c = _client(tmp_path)
    body = {
        "title": "t1t",
        "goal": "a goal long enough",
        "repo_path": str(repo),
        "allowed_paths": ["calc/*.py"],
        "acceptance_criteria": ["x"],
        "acceptance_commands": ["python -m unittest"],
    }
    assert c.post("/api/tasks", json=body).status_code == 403
    assert (
        c.post(
            "/api/tasks", json=body, headers={"X-Studio": "1", "Origin": "https://evil.example"}
        ).status_code
        == 403
    )
    ok = c.post("/api/tasks", json=body, headers={"X-Studio": "1"})
    assert ok.status_code == 201
    run_id = ok.json()["run_id"]
    detail = c.get(f"/api/runs/{run_id}").json()
    assert detail["run"]["state"] == "queued" and detail["run"]["spec"]["title"] == "t1t"
    assert c.post(f"/api/runs/{run_id}/resume", headers={"X-Studio": "1"}).status_code == 409
    assert c.post(f"/api/runs/{run_id}/cancel", headers={"X-Studio": "1"}).status_code == 200
    assert c.get(f"/api/runs/{run_id}").json()["run"]["state"] == "interrupted"
    bad = dict(body, repo_path=str(tmp_path))
    assert c.post("/api/tasks", json=bad, headers={"X-Studio": "1"}).status_code == 422
    assert (
        c.post("/api/tasks", json=dict(body, goal=" "), headers={"X-Studio": "1"}).status_code
        == 422
    )
    # Old Claude/Codex orchestration is accepted but always runs as Autopilot (ADR 0004).
    legacy = dict(body, orchestration={"mode": "cross", "second_opinion": ["codex"]})
    legacy_run = c.post("/api/tasks", json=legacy, headers={"X-Studio": "1"}).json()["run_id"]
    orch = c.get(f"/api/runs/{legacy_run}").json()["run"]["spec"]["orchestration"]
    assert orch == {"mode": "autopilot", "primary": "autopilot", "plan": True}
    takeover = c.post(
        f"/api/runs/{legacy_run}/takeover", json={"lead": "claude"}, headers={"X-Studio": "1"}
    )
    assert takeover.status_code == 422
    assert c.post("/api/probe", json={"lead": "claude"}, headers={"X-Studio": "1"}).status_code in (
        404,
        405,
    )
    # A prompt alone is a valid task: the lead drafts scope and criteria.
    prompt_only = {"goal": "Přidej funkci median", "repo_path": str(repo)}
    created = c.post("/api/tasks", json=prompt_only, headers={"X-Studio": "1"})
    assert created.status_code == 201
    detail = c.get(f"/api/runs/{created.json()['run_id']}").json()
    assert detail["messages"][0]["text"] == "Přidej funkci median"


@pytest.mark.skipif(os.environ.get("STUDIO_LIVE") != "1", reason="live OmniRoute test is opt-in")
def test_live_omniroute_reports_actual_model() -> None:
    gw = OmniRouteGateway("http://127.0.0.1:20128", timeout_s=120)
    res = gw.chat(
        "openrouter/poolside/laguna-s-2.1:free",
        [{"role": "user", "content": "Reply with exactly: PONG"}],
    )
    assert res.provider and res.actual_model


def test_api_refuses_vault_as_repo(tmp_path: Path, repo: Path) -> None:
    def post(root: Path, repo_path: Path) -> dict[str, str]:
        settings = Settings(data_dir=tmp_path / "d", worker_models=MODELS, vault_path=root)
        app = create_app(
            settings,
            gateway=FakeGateway([]),
            leads={"autopilot": FakeLead("autopilot")},
            start_runner=False,
        )
        body = {
            "title": "t1t",
            "goal": "a goal long enough",
            "repo_path": str(repo_path),
            "allowed_paths": ["calc/*.py"],
            "acceptance_criteria": ["x"],
            "acceptance_commands": ["python -m unittest"],
        }
        return (
            TestClient(app, base_url="http://127.0.0.1")
            .post("/api/tasks", json=body, headers={"X-Studio": "1"})
            .json()
        )

    refused = "repo_path must not be the Obsidian vault or contain it"
    outer = tmp_path / "outer"
    vault = outer / "vault"
    vault.mkdir(parents=True)
    (vault / "note.md").write_text("# Calc\n")
    # (a) the vault itself is a git repo: only the vault rule refuses it
    git(vault, "init", "-q", "-b", "main")
    assert post(vault, vault) == {"detail": refused}

    # (b) a git repo inside the vault
    inner = vault / "inner"
    inner.mkdir()
    git(inner, "init", "-q", "-b", "main")
    assert post(vault, inner) == {"detail": refused}

    # (c) a git repo that contains the vault
    git(outer, "init", "-q", "-b", "main")
    assert post(vault, outer) == {"detail": refused}

    # (d) a sibling path sharing the vault's name prefix is not refused
    sibling = tmp_path / "vault-other"
    shutil.copytree(repo, sibling)
    assert "run_id" in post(vault, sibling)


def test_api_refuses_rebound_host(tmp_path: Path) -> None:
    c = _client(tmp_path)
    assert c.get("/api/health").status_code == 200
    assert c.get("/api/health", headers={"host": "localhost:8765"}).status_code == 200
    for host in ("attacker.example:8765", "127.0.0.1.attacker.example"):
        assert c.get("/api/health", headers={"host": host}).status_code == 403
        assert c.get("/api/tasks", headers={"host": host}).status_code == 403
