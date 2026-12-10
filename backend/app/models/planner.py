import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Task(Base):
    """A to-do for a given day. Moving it to another day changes `date` and bumps `moved_count`."""

    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    moved_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())


class Habit(Base):
    """A repeating daily item (meditation, protein...). Archived instead of deleted to keep history."""

    __tablename__ = "habits"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())

    checks: Mapped[list["HabitCheck"]] = relationship(
        "HabitCheck", back_populates="habit", cascade="all, delete-orphan"
    )


class HabitCheck(Base):
    __tablename__ = "habit_checks"
    __table_args__ = (UniqueConstraint("habit_id", "date"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    habit_id: Mapped[str] = mapped_column(String, ForeignKey("habits.id"), nullable=False, index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())

    habit: Mapped["Habit"] = relationship("Habit", back_populates="checks")


class Thought(Base):
    """A free-form note: lives in the Thoughts inbox and in that day's log. `done` = processed."""

    __tablename__ = "thoughts"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class EmotionEntry(Base):
    """Emotion diary record: ● happened, → thought, ~ feelings (+ base colour), ◆ important, Н intrusive."""

    __tablename__ = "emotion_entries"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    happened: Mapped[str | None] = mapped_column(Text)
    thought: Mapped[str | None] = mapped_column(Text)
    feelings: Mapped[str | None] = mapped_column(Text)  # comma-separated words from the wheel
    base: Mapped[str | None] = mapped_column(String)  # one of BASE_EMOTIONS
    important: Mapped[str | None] = mapped_column(Text)
    intrusive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    source: Mapped[str] = mapped_column(String, nullable=False, default="app", server_default="app")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())


class EmotionPage(Base):
    """Photo of a paper notebook page, waiting to be transcribed into EmotionEntry rows."""

    __tablename__ = "emotion_pages"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    filename: Mapped[str] = mapped_column(String, nullable=False)
    url: Mapped[str] = mapped_column(String, nullable=False)
    processed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.utcnow())
