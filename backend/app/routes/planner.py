import datetime as dt

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.planner import EmotionPage
from app.models.user import User
from app.routes.auth import get_current_user
from app.schemas.planner import (
    CarryOver,
    DayResponse,
    EmotionCreate,
    EmotionPageResponse,
    EmotionPageUpdate,
    EmotionResponse,
    EmotionUpdate,
    HabitCheckSet,
    HabitCreate,
    HabitResponse,
    HabitUpdate,
    TaskCreate,
    TaskResponse,
    TaskUpdate,
    ThoughtCreate,
    ThoughtResponse,
    ThoughtUpdate,
)
from app.services import image_service
from app.services import planner_service as svc

router = APIRouter(tags=["planner"])

# Notebook pages keep more pixels than diary photos so handwriting stays readable
PAGE_LONG_SIDE = 2400


def _not_found(what: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{what} not found")


# ── Day summary ────────────────────────────────────────────────────────

@router.get("/day", response_model=DayResponse)
async def get_day(
    date: dt.date = Query(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    uid = current_user.id
    return DayResponse(
        date=date,
        tasks=[TaskResponse.model_validate(t) for t in await svc.list_tasks(db, uid, date)],
        habits=await svc.list_habits(db, uid, date),
        thoughts=[ThoughtResponse.model_validate(t) for t in await svc.list_thoughts(db, uid, date)],
        tomorrow_count=await svc.count_tasks(db, uid, svc.tomorrow_of(date)),
        emotion_bases=await svc.emotion_bases_for_day(db, uid, date),
        open_thoughts=await svc.count_open_thoughts(db, uid),
    )


# ── Tasks ──────────────────────────────────────────────────────────────

@router.get("/tasks", response_model=list[TaskResponse])
async def list_tasks(
    date: dt.date = Query(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await svc.list_tasks(db, current_user.id, date)


@router.post("/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(body: TaskCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    task = await svc.create_task(db, current_user.id, body.date, body.text)
    await db.commit()
    return task


@router.post("/tasks/carry-over")
async def carry_over(body: CarryOver, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    moved = await svc.carry_over(db, current_user.id, body.from_date, body.to_date)
    await db.commit()
    return {"moved": moved}


@router.patch("/tasks/{task_id}", response_model=TaskResponse)
async def update_task(
    task_id: str, body: TaskUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    task = await svc.get_task(db, current_user.id, task_id)
    if task is None:
        raise _not_found("Task")
    task = await svc.update_task(db, task, body.model_dump(exclude_unset=True))
    await db.commit()
    return task


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(task_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    task = await svc.get_task(db, current_user.id, task_id)
    if task is None:
        raise _not_found("Task")
    await svc.delete_task(db, task)
    await db.commit()


# ── Habits ─────────────────────────────────────────────────────────────

@router.get("/habits", response_model=list[HabitResponse])
async def list_habits(
    date: dt.date = Query(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await svc.list_habits(db, current_user.id, date)


@router.post("/habits", response_model=HabitResponse, status_code=status.HTTP_201_CREATED)
async def create_habit(body: HabitCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    habit = await svc.create_habit(db, current_user.id, body.name)
    await db.commit()
    return HabitResponse(id=habit.id, name=habit.name, position=habit.position)


@router.patch("/habits/{habit_id}", response_model=HabitResponse)
async def update_habit(
    habit_id: str, body: HabitUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    habit = await svc.get_habit(db, current_user.id, habit_id)
    if habit is None:
        raise _not_found("Habit")
    if body.name is not None:
        habit.name = body.name.strip()
    if body.position is not None:
        habit.position = body.position
    await db.flush()
    await db.commit()
    return HabitResponse(id=habit.id, name=habit.name, position=habit.position)


@router.delete("/habits/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
async def archive_habit(habit_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    habit = await svc.get_habit(db, current_user.id, habit_id)
    if habit is None:
        raise _not_found("Habit")
    habit.archived = True
    await db.flush()
    await db.commit()


@router.put("/habits/{habit_id}/check", status_code=status.HTTP_204_NO_CONTENT)
async def check_habit(
    habit_id: str, body: HabitCheckSet, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    habit = await svc.get_habit(db, current_user.id, habit_id)
    if habit is None:
        raise _not_found("Habit")
    await svc.set_habit_check(db, habit, body.date, body.done)
    await db.commit()


# ── Thoughts ───────────────────────────────────────────────────────────

@router.get("/thoughts", response_model=list[ThoughtResponse])
async def list_thoughts(
    date: dt.date | None = Query(None),
    done: bool | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """With `date`: that day's thoughts (for the log). Without: the whole inbox, newest first."""
    if date is not None:
        return await svc.list_thoughts(db, current_user.id, date)
    return await svc.list_all_thoughts(db, current_user.id, done)


@router.get("/thoughts/dates", response_model=list[dt.date])
async def thought_dates(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.thought_dates(db, current_user.id)


@router.post("/thoughts", response_model=ThoughtResponse, status_code=status.HTTP_201_CREATED)
async def create_thought(body: ThoughtCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    thought = await svc.create_thought(db, current_user.id, body.date, body.text)
    await db.commit()
    return thought


@router.patch("/thoughts/{thought_id}", response_model=ThoughtResponse)
async def update_thought(
    thought_id: str,
    body: ThoughtUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    thought = await svc.get_thought(db, current_user.id, thought_id)
    if thought is None:
        raise _not_found("Thought")
    thought = await svc.update_thought(db, thought, body.text, body.done)
    await db.commit()
    return thought


@router.delete("/thoughts/{thought_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_thought(thought_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    thought = await svc.get_thought(db, current_user.id, thought_id)
    if thought is None:
        raise _not_found("Thought")
    await db.delete(thought)
    await db.flush()
    await db.commit()


# ── Emotion diary ──────────────────────────────────────────────────────

@router.get("/emotions", response_model=list[EmotionResponse])
async def list_emotions(
    since: dt.date | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return [svc.emotion_to_response(e) for e in await svc.list_emotions(db, current_user.id, since)]


@router.post("/emotions", response_model=EmotionResponse, status_code=status.HTTP_201_CREATED)
async def create_emotion(body: EmotionCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    entry = await svc.create_emotion(db, current_user.id, body)
    await db.commit()
    return svc.emotion_to_response(entry)


@router.patch("/emotions/{emotion_id}", response_model=EmotionResponse)
async def update_emotion(
    emotion_id: str, body: EmotionUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    entry = await svc.get_emotion(db, current_user.id, emotion_id)
    if entry is None:
        raise _not_found("Emotion entry")
    entry = await svc.update_emotion(db, entry, body)
    await db.commit()
    return svc.emotion_to_response(entry)


@router.delete("/emotions/{emotion_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_emotion(emotion_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    entry = await svc.get_emotion(db, current_user.id, emotion_id)
    if entry is None:
        raise _not_found("Emotion entry")
    await db.delete(entry)
    await db.flush()
    await db.commit()


# ── Notebook pages ─────────────────────────────────────────────────────

@router.get("/emotion-pages", response_model=list[EmotionPageResponse])
async def list_pages(
    processed: bool | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await svc.list_pages(db, current_user.id, processed)


@router.post("/emotion-pages", response_model=EmotionPageResponse, status_code=status.HTTP_201_CREATED)
async def upload_page(
    date: dt.date = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    filename = await image_service.store_upload(file, PAGE_LONG_SIDE)
    page = EmotionPage(user_id=current_user.id, date=date, filename=filename, url=f"/static/{filename}")
    db.add(page)
    await db.flush()
    await db.commit()
    return page


@router.patch("/emotion-pages/{page_id}", response_model=EmotionPageResponse)
async def update_page(
    page_id: str, body: EmotionPageUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    page = await svc.get_page(db, current_user.id, page_id)
    if page is None:
        raise _not_found("Page")
    page.processed = body.processed
    await db.flush()
    await db.commit()
    return page


@router.delete("/emotion-pages/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_page(page_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    page = await svc.get_page(db, current_user.id, page_id)
    if page is None:
        raise _not_found("Page")
    image_service.remove_file(page.filename)
    await db.delete(page)
    await db.flush()
    await db.commit()
