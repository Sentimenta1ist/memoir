"""Planner, thoughts and emotion diary. Flush here, commit in routes."""
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.planner import EmotionEntry, EmotionPage, Habit, HabitCheck, Task, Thought
from app.schemas.planner import EmotionCreate, EmotionResponse, EmotionUpdate, HabitResponse


# ── Tasks ──────────────────────────────────────────────────────────────

async def list_tasks(db: AsyncSession, user_id: str, day: date) -> list[Task]:
    result = await db.execute(
        select(Task)
        .where(Task.user_id == user_id, Task.date == day)
        .order_by(Task.done, Task.position, Task.created_at)
    )
    return list(result.scalars().all())


async def get_task(db: AsyncSession, user_id: str, task_id: str) -> Task | None:
    result = await db.execute(select(Task).where(Task.id == task_id, Task.user_id == user_id))
    return result.scalar_one_or_none()


async def create_task(db: AsyncSession, user_id: str, day: date, text: str) -> Task:
    count = await db.execute(
        select(func.count()).select_from(Task).where(Task.user_id == user_id, Task.date == day)
    )
    task = Task(user_id=user_id, date=day, text=text.strip(), position=count.scalar() or 0)
    db.add(task)
    await db.flush()
    return task


async def update_task(db: AsyncSession, task: Task, data: dict) -> Task:
    if "text" in data and data["text"] is not None:
        task.text = data["text"].strip()
    if "done" in data and data["done"] is not None:
        task.done = data["done"]
    if data.get("date") is not None and data["date"] != task.date:
        if data["date"] > task.date and not task.done:
            task.moved_count += 1
        task.date = data["date"]
    task.updated_at = datetime.utcnow()
    await db.flush()
    return task


async def delete_task(db: AsyncSession, task: Task) -> None:
    await db.delete(task)
    await db.flush()


async def carry_over(db: AsyncSession, user_id: str, from_date: date, to_date: date) -> int:
    """Move every unfinished task of `from_date` to `to_date`."""
    tasks = [t for t in await list_tasks(db, user_id, from_date) if not t.done]
    for t in tasks:
        t.date = to_date
        t.moved_count += 1
        t.updated_at = datetime.utcnow()
    await db.flush()
    return len(tasks)


async def count_tasks(db: AsyncSession, user_id: str, day: date) -> int:
    result = await db.execute(
        select(func.count()).select_from(Task).where(Task.user_id == user_id, Task.date == day)
    )
    return result.scalar() or 0


# ── Habits ─────────────────────────────────────────────────────────────

async def list_habits(db: AsyncSession, user_id: str, day: date) -> list[HabitResponse]:
    habits = (
        await db.execute(
            select(Habit)
            .where(Habit.user_id == user_id, Habit.archived.is_(False))
            .order_by(Habit.position, Habit.created_at)
        )
    ).scalars().all()
    if not habits:
        return []
    checked = set(
        (
            await db.execute(
                select(HabitCheck.habit_id).where(
                    HabitCheck.habit_id.in_([h.id for h in habits]), HabitCheck.date == day
                )
            )
        ).scalars().all()
    )
    return [HabitResponse(id=h.id, name=h.name, position=h.position, done=h.id in checked) for h in habits]


async def get_habit(db: AsyncSession, user_id: str, habit_id: str) -> Habit | None:
    result = await db.execute(
        select(Habit).where(Habit.id == habit_id, Habit.user_id == user_id, Habit.archived.is_(False))
    )
    return result.scalar_one_or_none()


async def create_habit(db: AsyncSession, user_id: str, name: str) -> Habit:
    count = await db.execute(
        select(func.count()).select_from(Habit).where(Habit.user_id == user_id, Habit.archived.is_(False))
    )
    habit = Habit(user_id=user_id, name=name.strip(), position=count.scalar() or 0)
    db.add(habit)
    await db.flush()
    return habit


async def set_habit_check(db: AsyncSession, habit: Habit, day: date, done: bool) -> None:
    existing = (
        await db.execute(select(HabitCheck).where(HabitCheck.habit_id == habit.id, HabitCheck.date == day))
    ).scalar_one_or_none()
    if done and existing is None:
        db.add(HabitCheck(habit_id=habit.id, date=day))
    elif not done and existing is not None:
        await db.delete(existing)
    await db.flush()


# ── Thoughts ───────────────────────────────────────────────────────────

async def list_thoughts(db: AsyncSession, user_id: str, day: date) -> list[Thought]:
    result = await db.execute(
        select(Thought).where(Thought.user_id == user_id, Thought.date == day).order_by(Thought.created_at)
    )
    return list(result.scalars().all())


async def list_all_thoughts(db: AsyncSession, user_id: str, done: bool | None = None) -> list[Thought]:
    query = select(Thought).where(Thought.user_id == user_id)
    if done is not None:
        query = query.where(Thought.done == done)
    result = await db.execute(query.order_by(Thought.date.desc(), Thought.created_at.desc()))
    return list(result.scalars().all())


async def count_open_thoughts(db: AsyncSession, user_id: str) -> int:
    result = await db.execute(
        select(func.count()).select_from(Thought).where(Thought.user_id == user_id, Thought.done.is_(False))
    )
    return int(result.scalar_one())


async def update_thought(db: AsyncSession, thought: Thought, text: str | None, done: bool | None) -> Thought:
    if text is not None and text.strip():
        thought.text = text.strip()
    if done is not None:
        thought.done = done
    thought.updated_at = datetime.utcnow()
    await db.flush()
    return thought


async def get_thought(db: AsyncSession, user_id: str, thought_id: str) -> Thought | None:
    result = await db.execute(select(Thought).where(Thought.id == thought_id, Thought.user_id == user_id))
    return result.scalar_one_or_none()


async def create_thought(db: AsyncSession, user_id: str, day: date, text: str) -> Thought:
    thought = Thought(user_id=user_id, date=day, text=text.strip())
    db.add(thought)
    await db.flush()
    return thought


async def thought_dates(db: AsyncSession, user_id: str) -> list[date]:
    result = await db.execute(select(Thought.date).where(Thought.user_id == user_id).distinct())
    return list(result.scalars().all())


# ── Emotions ───────────────────────────────────────────────────────────

def emotion_to_response(e: EmotionEntry) -> EmotionResponse:
    return EmotionResponse(
        id=e.id,
        date=e.date,
        happened=e.happened,
        thought=e.thought,
        feelings=[f for f in (e.feelings or "").split(",") if f],
        base=e.base,
        important=e.important,
        intrusive=e.intrusive,
        source=e.source,
        created_at=e.created_at,
    )


def _join_feelings(feelings: list[str]) -> str | None:
    words = [f.strip().replace(",", " ") for f in feelings if f.strip()]
    return ",".join(words) or None


async def list_emotions(db: AsyncSession, user_id: str, since: date | None = None) -> list[EmotionEntry]:
    query = select(EmotionEntry).where(EmotionEntry.user_id == user_id)
    if since is not None:
        query = query.where(EmotionEntry.date >= since)
    result = await db.execute(query.order_by(EmotionEntry.date.desc(), EmotionEntry.created_at.desc()))
    return list(result.scalars().all())


async def get_emotion(db: AsyncSession, user_id: str, emotion_id: str) -> EmotionEntry | None:
    result = await db.execute(
        select(EmotionEntry).where(EmotionEntry.id == emotion_id, EmotionEntry.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def create_emotion(db: AsyncSession, user_id: str, data: EmotionCreate) -> EmotionEntry:
    entry = EmotionEntry(
        user_id=user_id,
        date=data.date,
        happened=data.happened,
        thought=data.thought,
        feelings=_join_feelings(data.feelings),
        base=data.base,
        important=data.important,
        intrusive=data.intrusive,
        source=data.source,
    )
    db.add(entry)
    await db.flush()
    return entry


async def update_emotion(db: AsyncSession, entry: EmotionEntry, data: EmotionUpdate) -> EmotionEntry:
    for key, value in data.model_dump(exclude_unset=True).items():
        if key == "feelings":
            entry.feelings = _join_feelings(value or [])
        elif key in ("date", "intrusive") and value is None:
            continue
        else:
            setattr(entry, key, value)
    entry.updated_at = datetime.utcnow()
    await db.flush()
    return entry


async def emotion_bases_for_day(db: AsyncSession, user_id: str, day: date) -> list[str]:
    result = await db.execute(
        select(EmotionEntry.base)
        .where(EmotionEntry.user_id == user_id, EmotionEntry.date == day)
        .order_by(EmotionEntry.created_at)
    )
    return [b or "" for b in result.scalars().all()]


# ── Notebook pages ─────────────────────────────────────────────────────

async def list_pages(db: AsyncSession, user_id: str, processed: bool | None = None) -> list[EmotionPage]:
    query = select(EmotionPage).where(EmotionPage.user_id == user_id)
    if processed is not None:
        query = query.where(EmotionPage.processed.is_(processed))
    result = await db.execute(query.order_by(EmotionPage.date.desc(), EmotionPage.created_at.desc()))
    return list(result.scalars().all())


async def get_page(db: AsyncSession, user_id: str, page_id: str) -> EmotionPage | None:
    result = await db.execute(select(EmotionPage).where(EmotionPage.id == page_id, EmotionPage.user_id == user_id))
    return result.scalar_one_or_none()


def tomorrow_of(day: date) -> date:
    return day + timedelta(days=1)
