"""Run via stdin in the isolated demo API container. Never loaded by the app."""

import os
import sys
import time
from uuid import UUID

from sqlalchemy import text

from app.db import Settings, make_engine

if os.environ.get("POSTGRES_DB") != "cp_portfolio":
    sys.exit("Expected the disposable portfolio database.")

engine = make_engine(Settings())
# A third transaction holds the campaign while the two real reviews arrive.
# PostgreSQL caches activity snapshots within a transaction, so use a separate
# autocommit connection for each observation.
with (
    engine.begin() as gate,
    engine.connect().execution_options(isolation_level="AUTOCOMMIT") as monitor,
):
    gate.execute(text("SET LOCAL idle_in_transaction_session_timeout = '22s'"))
    gate.execute(
        text("SELECT id FROM campaigns WHERE id=:id FOR UPDATE"),
        {"id": UUID(sys.argv[1])},
    ).scalar_one()
    print("locked", flush=True)
    until = time.monotonic() + 15
    while time.monotonic() < until:
        count = monitor.scalar(
            text("""
            SELECT count(DISTINCT pid) FROM pg_stat_activity
            WHERE datname=current_database() AND state='active'
              AND wait_event_type='Lock' AND query ILIKE '%FOR UPDATE%'
              AND query ILIKE '%submissions%'
        """)
        )
        if count == 2:
            print("two-waiters", flush=True)
            break
        time.sleep(0.04)
    else:
        sys.exit("Both reviews did not reach the lock in time.")
