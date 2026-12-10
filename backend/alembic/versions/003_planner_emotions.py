"""planner, habits, thoughts, emotion diary

Revision ID: 003_planner_emotions
Revises: 002_entries_images
Create Date: 2026-12-10 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '003_planner_emotions'
down_revision: Union[str, Sequence[str], None] = '002_entries_images'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(name: str) -> bool:
    return name in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # init_db() runs create_all on startup too, so a table may already exist
    if not _has_table('tasks'):
        op.create_table(
            'tasks',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('user_id', sa.String(), sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('date', sa.Date(), nullable=False, index=True),
            sa.Column('text', sa.Text(), nullable=False),
            sa.Column('done', sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column('moved_count', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('position', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
        )
    if not _has_table('habits'):
        op.create_table(
            'habits',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('user_id', sa.String(), sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('position', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('archived', sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column('created_at', sa.DateTime(), nullable=True),
        )
    if not _has_table('habit_checks'):
        op.create_table(
            'habit_checks',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('habit_id', sa.String(), sa.ForeignKey('habits.id'), nullable=False, index=True),
            sa.Column('date', sa.Date(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.UniqueConstraint('habit_id', 'date'),
        )
    if not _has_table('thoughts'):
        op.create_table(
            'thoughts',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('user_id', sa.String(), sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('date', sa.Date(), nullable=False, index=True),
            sa.Column('text', sa.Text(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=True),
        )
    if not _has_table('emotion_entries'):
        op.create_table(
            'emotion_entries',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('user_id', sa.String(), sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('date', sa.Date(), nullable=False, index=True),
            sa.Column('happened', sa.Text(), nullable=True),
            sa.Column('thought', sa.Text(), nullable=True),
            sa.Column('feelings', sa.Text(), nullable=True),
            sa.Column('base', sa.String(), nullable=True),
            sa.Column('important', sa.Text(), nullable=True),
            sa.Column('intrusive', sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column('source', sa.String(), nullable=False, server_default='app'),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
        )
    if not _has_table('emotion_pages'):
        op.create_table(
            'emotion_pages',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('user_id', sa.String(), sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('date', sa.Date(), nullable=False),
            sa.Column('filename', sa.String(), nullable=False),
            sa.Column('url', sa.String(), nullable=False),
            sa.Column('processed', sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column('created_at', sa.DateTime(), nullable=True),
        )


def downgrade() -> None:
    for name in ('emotion_pages', 'emotion_entries', 'thoughts', 'habit_checks', 'habits', 'tasks'):
        if _has_table(name):
            op.drop_table(name)
