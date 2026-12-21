from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from sqlalchemy import event

PAYOUTS = "/api/v1/payouts"
SUBS = "/api/v1/submissions"
APPROVE = {"status": "approved"}


def submit(client, creator, path, video):
    upload = client.post(
        path + "/submissions",
        headers=creator,
        json={
            "platform": "youtube",
            "video_url": f"https://youtu.be/{video}",
            "reported_views": 2500,
        },
    )
    assert upload.status_code == 201
    return SUBS + "/" + upload.json()["id"] + "/review"


def concurrent(engine, operation, paths):
    # Hold the first transaction just before its first row lock until the other
    # request reaches the same point on another physical database connection.
    gate = Barrier(2, timeout=8)
    pids = set()

    def rendezvous(conn, cursor, statement, parameters, context, executemany):
        if "FOR UPDATE" in statement:
            pid = conn.connection.driver_connection.info.backend_pid
            if pid not in pids:
                pids.add(pid)
                gate.wait()

    event.listen(engine, "before_cursor_execute", rendezvous)
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(operation, paths))
        assert len(pids) == 2
        return responses
    finally:
        event.remove(engine, "before_cursor_execute", rendezvous)


def test_competing_for_final_budget(parallel_workflow):
    client, engine, (brand, creator, path) = parallel_workflow
    paths = [submit(client, creator, path, video) for video in ("example1234", "example5678")]
    results = concurrent(engine, lambda url: client.patch(url, json=APPROVE, headers=brand), paths)
    assert sorted(r.status_code for r in results) == [200, 409]
    assert next(r for r in results if r.status_code == 409).json()["code"] == "insufficient_budget"
    assert client.get(path, headers=brand).json()["spent_amount"] == "16.25"
    [record] = client.get(PAYOUTS, headers=creator).json()
    assert record["calculated_amount"] == "16.25"
    states = {s["status"]: s["id"] for s in client.get(SUBS, headers=brand).json()}
    assert set(states) == {"approved", "submitted"}
    assert record["submission_id"] == states["approved"]


def test_parallel_retries_are_idempotent(parallel_workflow):
    client, engine, (brand, creator, path) = parallel_workflow
    review = submit(client, creator, path, "example1234")
    first, retry = concurrent(
        engine, lambda url: client.patch(url, json=APPROVE, headers=brand), [review, review]
    )
    assert first.status_code == retry.status_code == 200
    assert first.json() == retry.json()
    [record] = client.get(PAYOUTS, headers=creator).json()
    mark = f"{PAYOUTS}/{record['id']}/mark-paid"
    paid, again = concurrent(engine, lambda url: client.patch(url, headers=brand), [mark, mark])
    assert paid.status_code == again.status_code == 200
    assert paid.json() == again.json() and paid.json()["paid_at"]
    assert client.get(PAYOUTS, headers=creator).json() == [paid.json()]
    assert client.get(path, headers=brand).json()["spent_amount"] == "16.25"
