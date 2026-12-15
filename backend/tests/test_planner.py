import pytest

D = "2026-12-09"
TOMORROW = "2026-12-10"


@pytest.mark.asyncio
async def test_tasks_crud_and_carry_over(client, auth_headers):
    h = auth_headers
    a = (await client.post("/tasks", headers=h, json={"date": D, "text": "юристы"})).json()
    b = (await client.post("/tasks", headers=h, json={"date": D, "text": "зал"})).json()
    await client.post("/tasks", headers=h, json={"date": D, "text": "мама"})

    r = await client.patch(f"/tasks/{a['id']}", headers=h, json={"done": True})
    assert r.status_code == 200 and r.json()["done"] is True

    r = await client.patch(f"/tasks/{b['id']}", headers=h, json={"date": TOMORROW})
    assert r.json()["moved_count"] == 1

    r = await client.post("/tasks/carry-over", headers=h, json={"from_date": D, "to_date": TOMORROW})
    assert r.json() == {"moved": 1}

    today = (await client.get("/tasks", headers=h, params={"date": D})).json()
    assert [t["text"] for t in today] == ["юристы"]
    tomorrow = (await client.get("/tasks", headers=h, params={"date": TOMORROW})).json()
    assert sorted(t["text"] for t in tomorrow) == ["зал", "мама"]

    assert (await client.delete(f"/tasks/{a['id']}", headers=h)).status_code == 204


@pytest.mark.asyncio
async def test_task_isolation_between_users(client, auth_headers):
    task = (await client.post("/tasks", headers=auth_headers, json={"date": D, "text": "x"})).json()
    other = await client.post("/auth/register", json={"email": "other@memoir.app", "password": "other-password-123"})
    oh = {"Authorization": f"Bearer {other.json()['access_token']}"}
    assert (await client.patch(f"/tasks/{task['id']}", headers=oh, json={"done": True})).status_code == 404
    assert (await client.get("/tasks", headers=oh, params={"date": D})).json() == []


@pytest.mark.asyncio
async def test_habits_and_checks(client, auth_headers):
    h = auth_headers
    habit = (await client.post("/habits", headers=h, json={"name": "Медитация"})).json()
    r = await client.put(f"/habits/{habit['id']}/check", headers=h, json={"date": D, "done": True})
    assert r.status_code == 204
    habits = (await client.get("/habits", headers=h, params={"date": D})).json()
    assert habits[0]["done"] is True
    other_day = (await client.get("/habits", headers=h, params={"date": TOMORROW})).json()
    assert other_day[0]["done"] is False

    await client.put(f"/habits/{habit['id']}/check", headers=h, json={"date": D, "done": False})
    assert (await client.get("/habits", headers=h, params={"date": D})).json()[0]["done"] is False

    assert (await client.delete(f"/habits/{habit['id']}", headers=h)).status_code == 204
    assert (await client.get("/habits", headers=h, params={"date": D})).json() == []


@pytest.mark.asyncio
async def test_day_summary(client, auth_headers):
    h = auth_headers
    await client.post("/tasks", headers=h, json={"date": D, "text": "a"})
    await client.post("/tasks", headers=h, json={"date": TOMORROW, "text": "b"})
    await client.post("/thoughts", headers=h, json={"date": D, "text": "мысль"})
    await client.post("/emotions", headers=h, json={"date": D, "happened": "x", "feelings": ["тревога"], "base": "fear"})
    day = (await client.get("/day", headers=h, params={"date": D})).json()
    assert len(day["tasks"]) == 1
    assert day["tomorrow_count"] == 1
    assert day["thoughts"][0]["text"] == "мысль"
    assert day["emotion_bases"] == ["fear"]


@pytest.mark.asyncio
async def test_emotions_crud(client, auth_headers):
    h = auth_headers
    r = await client.post("/emotions", headers=h, json={
        "date": D, "happened": "созвон перенесли", "thought": "не воспринимают",
        "feelings": ["раздражение", "обесцененность"], "base": "anger", "important": "уважение",
    })
    assert r.status_code == 201
    e = r.json()
    assert e["feelings"] == ["раздражение", "обесцененность"]

    r = await client.patch(f"/emotions/{e['id']}", headers=h, json={"feelings": ["обида"], "intrusive": True})
    assert r.json()["feelings"] == ["обида"] and r.json()["intrusive"] is True

    bad = await client.post("/emotions", headers=h, json={"date": D, "base": "boredom"})
    assert bad.status_code == 422

    assert len((await client.get("/emotions", headers=h)).json()) == 1
    assert (await client.delete(f"/emotions/{e['id']}", headers=h)).status_code == 204


async def test_thoughts_inbox(client, auth_headers):
    h = auth_headers
    a = (await client.post("/thoughts", headers=h, json={"date": "2026-12-09", "text": "старая"})).json()
    b = (await client.post("/thoughts", headers=h, json={"date": "2026-12-10", "text": "новая"})).json()
    assert a["done"] is False

    inbox = (await client.get("/thoughts", headers=h)).json()
    assert [t["text"] for t in inbox] == ["новая", "старая"]

    r = await client.patch(f"/thoughts/{a['id']}", headers=h, json={"done": True})
    assert r.status_code == 200 and r.json()["done"] is True
    assert [t["id"] for t in (await client.get("/thoughts?done=false", headers=h)).json()] == [b["id"]]
    assert [t["id"] for t in (await client.get("/thoughts?done=true", headers=h)).json()] == [a["id"]]

    r = await client.patch(f"/thoughts/{b['id']}", headers=h, json={"text": "  правка "})
    assert r.json()["text"] == "правка"

    day = (await client.get("/day?date=2026-12-10", headers=h)).json()
    assert day["open_thoughts"] == 1

    # by-date listing for the log still works
    assert [t["text"] for t in (await client.get("/thoughts?date=2026-12-09", headers=h)).json()] == ["старая"]


@pytest.mark.asyncio
async def test_emotion_bad_base_and_date_change(client, auth_headers):
    h = auth_headers
    r = await client.post("/emotions", headers=h, json={"date": D, "feelings": ["усталость"], "base": "bad"})
    assert r.status_code == 201
    eid = r.json()["id"]
    r = await client.patch(f"/emotions/{eid}", headers=h, json={"date": TOMORROW})
    assert r.status_code == 200 and r.json()["date"] == TOMORROW
    assert (await client.post("/emotions", headers=h, json={"date": D, "base": "meh"})).status_code == 422
