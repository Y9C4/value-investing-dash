"""The statement item allowlist against the views that read the items, and the guard on whole-table price reads."""

import re
from pathlib import Path
from types import SimpleNamespace

import pytest

import dw

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"


def latest(pattern: str) -> str:
    sql = (re.sub(r"--.*", "", f.read_text()) for f in sorted(MIGRATIONS.glob("*.sql")))
    return [m for text in sql for m in re.findall(pattern, text, re.S | re.I)][-1]


def test_every_item_a_statement_view_reads_is_kept_for_its_frequency():
    function = latest(r"function raw\.keeps_statement_item\(.*?\$\$(.*?)\$\$")
    for frequency in ("annual", "quarterly"):
        kept = re.search(rf"when '{frequency}' then array\[(.*?)\]", function, re.S).group(1)
        body = latest(rf"create (?:or replace )?view warehouse\.fundamentals_{frequency}\s+as\b(.*?);")
        named = re.findall(r"\bitem\s*=\s*'([^']+)'", body)
        assert f"frequency = '{frequency}'" in body
        assert named and len(named) == len(re.findall(r"\bitem\b", body)), f"{frequency} view names items some other way"
        assert set(named) <= set(re.findall(r"'([^']+)'", kept)), set(named) - set(re.findall(r"'([^']+)'", kept))
    # the third statement view reads backtest's own copy, so its items need not be kept
    assert "raw." not in latest(r"create (?:or replace )?view backtest\.annual_fundamentals\s+as\b(.*?);")


def test_a_whole_price_read_of_the_live_database_has_to_be_asked_for(monkeypatch):
    for key in ("K_SERVICE", "ALLOW_LIVE_BULK"):
        monkeypatch.delenv(key, raising=False)
    live = [SimpleNamespace(info=SimpleNamespace(host=h))
            for h in ("db.abc.supabase.co", "aws-0-ca-central-1.pooler.supabase.com")]
    for conn in live:
        with pytest.raises(RuntimeError, match="test database"):
            dw.refuse_live(conn)
    dw.refuse_live(SimpleNamespace(info=SimpleNamespace(host="127.0.0.1")))
    for key, value in (("ALLOW_LIVE_BULK", "1"), ("K_SERVICE", "margin-api")):
        with monkeypatch.context() as m:
            m.setenv(key, value)
            dw.refuse_live(live[0])
