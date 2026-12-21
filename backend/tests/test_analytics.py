URL = "/api/v1/analytics/overview"


def test_empty(client, signup):
    assert client.get(URL).status_code == 401
    signup("emptybrand")
    assert client.get(URL).json() == dict(
        role="brand_admin",
        budget_cap="0.00",
        spent_amount="0.00",
        remaining="0.00",
        approved_views=0,
        effective_cpm=None,
    )
    signup("emptycreator", "creator")
    assert client.get(URL).json() == dict(
        role="creator", pending="0.00", paid="0.00", approval_rate=None
    )


def test_reports(client, workflow, signup):
    brand, creator, path = workflow
    for i, status in enumerate(["approved", "rejected", None]):
        video = client.post(
            path + "/submissions",
            headers=creator,
            json={
                "platform": "youtube",
                "video_url": f"https://youtu.be/example123{i}",
                "reported_views": 2500,
            },
        )
        assert video.status_code == 201, video.text
        if status:
            result = client.patch(
                "/api/v1/submissions/" + video.json()["id"] + "/review",
                headers=brand,
                json={"status": status, **({"review_feedback": "Wrong product"} if i else {})},
            )
            assert result.status_code == 200, result.text
    report = dict(
        role="brand_admin",
        budget_cap="100.00",
        spent_amount="16.25",
        remaining="83.75",
        approved_views=2500,
        effective_cpm="6.50",
    )
    assert client.get(URL, headers=brand).json() == report
    assert client.get(URL, headers=creator).json() == dict(
        role="creator", pending="16.25", paid="0.00", approval_rate=0.5
    )
    payout = client.get("/api/v1/payouts", headers=brand).json()[0]
    assert client.patch("/api/v1/payouts/" + payout["id"] + "/mark-paid", headers=brand).is_success
    assert client.get(URL, headers=brand).json() == report
    assert client.get(URL, headers=creator).json() == dict(
        role="creator", pending="0.00", paid="16.25", approval_rate=0.5
    )
    signup("otherbrand")
    assert client.get(URL).json()["budget_cap"] == "0.00"
    signup("othercreator", "creator")
    assert client.get(URL).json()["approval_rate"] is None
    assert client.get(URL).json()["paid"] == "0.00"
