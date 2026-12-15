import datetime as dt
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, Field

MAX_TEXT = 5_000

BASE_EMOTIONS = ("joy", "surprise", "anger", "disgust", "sadness", "fear", "bad")
BaseEmotion = Literal["joy", "surprise", "anger", "disgust", "sadness", "fear", "bad"]

Text = Annotated[str, Field(min_length=1, max_length=MAX_TEXT)]
OptionalText = Annotated[
    Annotated[str, Field(max_length=MAX_TEXT)] | None,
    BeforeValidator(lambda v: None if isinstance(v, str) and not v.strip() else v),
]


# ── Tasks ──────────────────────────────────────────────────────────────

class TaskCreate(BaseModel):
    date: dt.date
    text: Text


class TaskUpdate(BaseModel):
    text: Text | None = None
    done: bool | None = None
    date: dt.date | None = None


class TaskResponse(BaseModel):
    id: str
    date: dt.date
    text: str
    done: bool
    moved_count: int
    position: int

    model_config = {"from_attributes": True}


class CarryOver(BaseModel):
    from_date: dt.date
    to_date: dt.date


# ── Habits ─────────────────────────────────────────────────────────────

class HabitCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=60)]


class HabitUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=60)] | None = None
    position: int | None = None


class HabitCheckSet(BaseModel):
    date: dt.date
    done: bool


class HabitResponse(BaseModel):
    id: str
    name: str
    position: int
    done: bool = False


# ── Thoughts ───────────────────────────────────────────────────────────

class ThoughtCreate(BaseModel):
    date: dt.date
    text: Text


class ThoughtUpdate(BaseModel):
    text: Text | None = None
    done: bool | None = None


class ThoughtResponse(BaseModel):
    id: str
    date: dt.date
    text: str
    done: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Day summary ────────────────────────────────────────────────────────

class DayResponse(BaseModel):
    date: dt.date
    tasks: list[TaskResponse]
    habits: list[HabitResponse]
    thoughts: list[ThoughtResponse]
    tomorrow_count: int
    emotion_bases: list[str]
    open_thoughts: int = 0


# ── Emotions ───────────────────────────────────────────────────────────

class EmotionCreate(BaseModel):
    date: dt.date
    happened: OptionalText = None
    thought: OptionalText = None
    feelings: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(default_factory=list, max_length=12)
    base: BaseEmotion | None = None
    important: OptionalText = None
    intrusive: bool = False
    source: Literal["app", "notebook"] = "app"


class EmotionUpdate(BaseModel):
    date: dt.date | None = None
    happened: OptionalText = None
    thought: OptionalText = None
    feelings: list[Annotated[str, Field(min_length=1, max_length=40)]] | None = Field(default=None, max_length=12)
    base: BaseEmotion | None = None
    important: OptionalText = None
    intrusive: bool | None = None


class EmotionResponse(BaseModel):
    id: str
    date: dt.date
    happened: str | None
    thought: str | None
    feelings: list[str]
    base: str | None
    important: str | None
    intrusive: bool
    source: str
    created_at: datetime


class EmotionPageResponse(BaseModel):
    id: str
    date: dt.date
    url: str
    processed: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class EmotionPageUpdate(BaseModel):
    processed: bool
