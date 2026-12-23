"""instruments carry an optional target weight

Revision ID: 9b1f0c2d7a43
Revises: 365c5c7caee4
Create Date: 2026-12-23 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9b1f0c2d7a43'
down_revision: Union[str, Sequence[str], None] = '365c5c7caee4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('instrument', sa.Column('target_weight', sa.Float(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('instrument', 'target_weight')
