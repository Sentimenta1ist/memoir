"""thoughts inbox: done flag and updated_at

Revision ID: 004_thoughts_done
Revises: 003_planner_emotions
Create Date: 2026-12-10 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '004_thoughts_done'
down_revision: Union[str, Sequence[str], None] = '003_planner_emotions'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _columns(table: str) -> set[str]:
    return {c['name'] for c in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    # Additive only: existing thoughts become "open" (done = false)
    cols = _columns('thoughts')
    if 'done' not in cols:
        op.add_column('thoughts', sa.Column('done', sa.Boolean(), nullable=False, server_default=sa.false()))
    if 'updated_at' not in cols:
        op.add_column('thoughts', sa.Column('updated_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    cols = _columns('thoughts')
    if 'updated_at' in cols:
        op.drop_column('thoughts', 'updated_at')
    if 'done' in cols:
        op.drop_column('thoughts', 'done')
