"""Let owners disclose one versioned funding need on an invention card.

Revision ID: 0029
Revises: 0028
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0029"
down_revision: str | None = "0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("invention_public_pages", sa.Column("funding_budget_id", sa.Uuid(), nullable=True))


def downgrade() -> None:
    op.drop_column("invention_public_pages", "funding_budget_id")
